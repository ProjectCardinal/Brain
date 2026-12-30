'use strict';

/**
 * index.js: Cardinal boot file (Express + node:sqlite bridge).
 *
 * SECURITY BOUNDARY:
 *   Binds ONLY to 127.0.0.1:4928 by default (never expose publicly).
 *   Only SAOMainServer and SAODungeonServer hold CARDINAL_SHARED_SECRET.
 *
 * Setup: npm install   Run: npm start   Test: npm test   Backup: npm run backup
 * All routes live in Cardinal/app.js (a factory, so tests can run them against an in-memory database).
 */

const { networkKey, networkIdentity } = require('./Cardinal/neuron-identity');
const { openDatabase, DEFAULT_DB_PATH } = require('./Cardinal/db');
const { createCardinal } = require('./Cardinal/app');
const { playIntro } = require('./Cardinal/intro');
const { parseBool, log } = require('./Cardinal/util');
const { exec } = require('node:child_process');

const HOST = process.env.CARDINAL_HOST || '127.0.0.1';
const PORT = Number(process.env.CARDINAL_PORT) || 4928;
const SHARED_SECRET = process.env.CARDINAL_SHARED_SECRET || '';
const AUTOSAVE_SEC = Number(process.env.CARDINAL_AUTOSAVE_SEC) || 60;
const BACKUP_EVERY_HOURS = Number(process.env.CARDINAL_BACKUP_INTERVAL_HOURS ?? 24);
const BACKUP_KEEP = Number(process.env.CARDINAL_BACKUP_KEEP) || 14;
// process.env values are strings: parse them, never test truthiness (the string "false" is truthy).
const DEV = parseBool(process.env.DEV, false) || parseBool(process.env.DEVENV, false);

function main() {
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
    if (parseBool(process.env.CARDINAL_INTRO, false)) playIntro();
    log(`Seeing local latency:`)
    exec('node lat.js',(error, stdout, stderr) => {
      log(`${stdout.replace('\n','')}`)
      log(`if the above value is anything more then 1.5, please make a issue!`,'warn')
    })
  });
  listener.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[Cardinal] Port ${PORT} is already in use. Set CARDINAL_PORT in .env to change it.`);
      db.close();
      process.exit(1);
    }
    throw err;
  });

  // ---- background jobs (unref'd: they never keep the process alive) ----
  const timers = [];
  // Historical profiling is permanent and independent of any future balancing toggle.
  const runHistoricalSnapshot = () => {
    try {
      const result = db.profiling.backfillCompletedHours();
      if (result.created) log(`Historical profiling backfill created ${result.created} hourly snapshots.`);
    } catch (err) {
      log(`Historical profiling snapshot failed: ${err.message}`, 'error');
    }
  };
  runHistoricalSnapshot();
  // Poll each minute; the unique hourly window makes repeated calls idempotent.
  timers.push(setInterval(runHistoricalSnapshot, 60_000));

  timers.push(
    setInterval(() => {
      try {
        cardinal.saveActive();
      } catch (err) {
        log(`Autosave failed: ${err.message}`, 'error');
      }
    }, AUTOSAVE_SEC * 1000),
  );
  timers.push(
    setInterval(() => {
      try {
        db.purgeExpiredTokens();
        db.pruneAudit();
      } catch (err) {
        log(`Maintenance failed: ${err.message}`, 'error');
      }
    }, 3_600_000),
  );
  if (BACKUP_EVERY_HOURS > 0) {
    timers.push(
      setInterval(() => {
        try {
          cardinal.saveAll();
          const r = db.backup(undefined, BACKUP_KEEP);
          log(`Scheduled backup written: ${r.file}`);
        } catch (err) {
          log(`Scheduled backup failed: ${err.message}`, 'error');
        }
      }, BACKUP_EVERY_HOURS * 3_600_000),
    );
  }
  timers.forEach((t) => t.unref());

  // ---- graceful shutdown: flush everything, then exit ----
  let closing = false;
  function shutdown(reason, code = 0) {
    if (closing) return;
    closing = true;
    log(`Shutting down (${reason})...`);
    timers.forEach(clearInterval);
    listener.close();
    try {
      cardinal.saveAll();
    } catch (err) {
      log(`Final save failed: ${err.message}`, 'error');
      code = 1;
    }
    db.close();
    console.log('[Cardinal has gone offline.]');
    process.exit(code);
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (err) => {
    log(`uncaughtException: ${err.stack || err}`, 'error');
    shutdown('uncaughtException', 1);
  });
  process.on('unhandledRejection', (err) => {
    log(`unhandledRejection: ${err?.stack || err}`, 'error');
    shutdown('unhandledRejection', 1);
  });

  return cardinal;
}

if (require.main === module) main();

module.exports = { main };
