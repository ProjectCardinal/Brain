'use strict';

/**
 * index.js: Cardinal boot file (Express + node:sqlite bridge).
 *
 * SECURITY BOUNDARY:
 *   Binds ONLY to 127.0.0.1:4928 by default (never expose publicly).
 *   Each node holds one key. Only Brain knows the full registry.
 *
 * Setup: npm install   Run: npm start   Test: npm test   Backup: npm run backup
 * All routes live in Cardinal/app.js (a factory, so tests can run them against an in-memory database).
 */

const { networkKey, networkIdentity } = require('./Cardinal/neuron-identity');
const { openDatabase, DEFAULT_DB_PATH } = require('./Cardinal/db');
const { createCardinal } = require('./Cardinal/app');
const { playIntro } = require('./Cardinal/intro');
const { parseBool, log } = require('./Cardinal/util');
const { configureLogs } = require('./Cardinal/logger');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const HOST = process.env.CARDINAL_HOST || '127.0.0.1';
const PORT = Number(process.env.CARDINAL_PORT) || 4928;
const SHARED_SECRET = process.env.CARDINAL_SHARED_SECRET || '';
const AUTOSAVE_SEC = Number(process.env.CARDINAL_AUTOSAVE_SEC) || 60;
const BACKUP_EVERY_HOURS = Number(process.env.CARDINAL_BACKUP_INTERVAL_HOURS ?? 24);
const BACKUP_KEEP = Number(process.env.CARDINAL_BACKUP_KEEP) || 14;
// process.env values are strings: parse them, never test truthiness (the string "false" is truthy).
const DEV = parseBool(process.env.DEV, false) || parseBool(process.env.DEVENV, false);

// Independent work only. Catch errors at the unit of work, never mid-transaction.
function localTask(label, work) {
  return async () => {
    try { await work(); }
    catch (err) { log.failure(label + ' failed', err); }
  };
}

function probeLatency() {
  const file = path.join(__dirname, 'lat.js');
  if (!fs.existsSync(file)) return;
  execFile(process.execPath, [file], {timeout: 5000, maxBuffer: 4096, windowsHide: true}, (err, stdout) => {
    if (err) return log.failure('Optional latency probe failed', err);
    const latency = Number(stdout.trim());
    if (stdout.trim() && Number.isFinite(latency)) log(`Local latency probe: ${latency}`);
    else log('Optional latency probe returned no numeric value.', 'warn');
  });
}

function main() {
  configureLogs();
  const nodeSecrets = process.env.CARDINAL_NODE_SECRETS;
  if (!DEV && !nodeSecrets && !(SHARED_SECRET && parseBool(process.env.CARDINAL_ALLOW_LEGACY_HTTP, false)))
    throw new Error('Configure CARDINAL_NODE_SECRETS or explicitly enable isolated legacy mode');
  if (DEV && !['localhost','127.0.0.1','::1'].includes(HOST)) throw new Error('Development requires loopback');
  if (nodeSecrets) require('./Cardinal/node-auth').nodeKeys(nodeSecrets);
  const neuronKey = networkKey({
    dbPath: DEFAULT_DB_PATH, file: process.env.NEURON_KEY_FILE,
    enabled: parseBool(process.env.NEURON_ENABLED, true), secret: Boolean(SHARED_SECRET || nodeSecrets), dev: DEV,
  });
  if (neuronKey) log('Neuron network ID: ' + networkIdentity(neuronKey).fingerprint);
  const db = openDatabase();
  const cardinal = createCardinal({
    db,
    secret: SHARED_SECRET,
    nodeSecrets,
    approvalSecret: process.env.CARDINAL_ADMIN_APPROVAL_SECRET,
    studioEnabled: process.env.CARDINAL_STUDIO_ENABLED === 'true',
    neuronKey,
    dev: DEV,
    debugAuth: parseBool(process.env.CARDINAL_DEBUG_AUTH, false),
    dualBladesMinSamples: Number(process.env.DUAL_BLADES_MIN_SAMPLES) || 5,
    backupKeep: BACKUP_KEEP,
    maxDungeonCol: Number(process.env.CARDINAL_MAX_DUNGEON_COL) || 50_000,
  });
  cardinal.hydrate();

  if (DEV) log('DEV mode: signature checks are skipped for loopback callers. Never enable this on a shared machine.', 'warn');
  if (!nodeSecrets && !SHARED_SECRET) log('CARDINAL_SHARED_SECRET is empty: only unsigned loopback callers are accepted.', 'warn');

  const listener = cardinal.app.listen(PORT, HOST, () => {
    log(`Cardinal listening on ${HOST}:${PORT} (${cardinal.registry.getRegisteredCount()} players loaded, schema v${db.schemaVersion}).`);
    if (parseBool(process.env.CARDINAL_INTRO, false)) localTask('Intro', playIntro)();
    localTask('Latency probe', probeLatency)();
  });
  listener.on('error', (err) => {
    log.failure(err.code === 'EADDRINUSE' ? `Port ${PORT} already in use. Check CARDINAL_PORT.` : 'Listener failed', err);
    shutdown('listener failure', 1);
  });

  // ---- background jobs (unref'd: they never keep the process alive) ----
  const timers = [];
  timers.push(setInterval(localTask('Realm settlements',cardinal.realm.tick),5000));
  const build=process.env.CARDINAL_BUILD_ID;
  if (build && /^[0-9a-f]{7,40}$/i.test(build)) log('Deployment '+build);
  timers.push(setInterval(localTask('Heap monitor',require('./Cardinal/operations').pressureWatch(log)),30000));
  // Historical profiling is permanent and independent of any future balancing toggle.
  const runHistoricalSnapshot = localTask('Historical profiling snapshot', () => {
    const result = db.profiling.backfillCompletedHours();
    if (result.created) log(`Historical profiling backfill created ${result.created} hourly snapshots.`);
  });
  runHistoricalSnapshot();
  // Poll each minute; the unique hourly window makes repeated calls idempotent.
  timers.push(setInterval(runHistoricalSnapshot, 60_000));

  timers.push(setInterval(localTask('Autosave', () => cardinal.saveActive()), AUTOSAVE_SEC * 1000));
  timers.push(setInterval(localTask('Expired token purge', () => db.purgeExpiredTokens()), 3_600_000));
  timers.push(setInterval(localTask('Audit maintenance', () => db.pruneAudit()), 3_600_000));
  if (BACKUP_EVERY_HOURS > 0) {
    timers.push(setInterval(localTask('Scheduled backup', () => {
      cardinal.saveAll();
      db.backup(undefined, BACKUP_KEEP);
      log('Scheduled backup written.');
    }), BACKUP_EVERY_HOURS * 3_600_000));
  }
  timers.forEach((t) => t.unref());

  // ---- graceful shutdown: flush everything, then exit ----
  let closing = false;
  async function shutdown(reason, code = 0) {
    if (closing) return;
    closing = true;
    log(`Shutting down (${reason})...`);
    timers.forEach(clearInterval);
    const deadline = setTimeout(() => listener.closeAllConnections(), 3000);
    await new Promise((resolve) => {
      listener.close(() => resolve());
      if (code !== 0) listener.closeAllConnections();
    });
    clearTimeout(deadline);
    try {
      // Unknown process errors may have left mutable state inconsistent.
      if (code === 0) cardinal.saveAll();
    } catch (err) {
      log.failure('Final save failed', err);
      code = 1;
    }
    try { db.close(); }
    catch (err) { log.failure('Database close failed', err); code = 1; }
    log('Cardinal has gone offline.');
    exitAfterLogs(code);
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (err) => {
    log.failure('Fatal uncaught exception', err);
    shutdown('uncaughtException', 1);
  });
  process.on('unhandledRejection', (err) => {
    log.failure('Fatal unhandled rejection', err);
    shutdown('unhandledRejection', 1);
  });

  return cardinal;
}

function exitAfterLogs(code) {
  setTimeout(() => process.exit(1), 2000);
  log.flush().then(() => process.exit(code), () => process.exit(1));
}

if (require.main === module) {
  // A closed log collector pipe must not take the HTTP service down.
  for (const stream of [process.stdout, process.stderr]) {
    stream.on('error', () => stream.destroy());
  }
  try { main(); }
  catch (err) {
    log.failure('Startup failed. Check node configuration, bind address, database and identity files.', err);
    exitAfterLogs(1);
  }
}

module.exports = { main, localTask };
