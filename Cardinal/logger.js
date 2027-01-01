'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const LEVELS = new Set(['INFO', 'ERROR', 'WARN', 'ALERT']);
const QUEUE_BYTES = 256 * 1024;
const DEFAULT_BYTES = 5 * 1024 * 1024;

function bounded(value, min, max, fallback) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : fallback;
}

// Only pass server-authored text and counters. Reject objects, filter accidental credentials
// and strip terminal controls. Errors use failure() so query strings and SQL never reach disk.
function clean(text) {
  if (typeof text !== 'string') return '[omitted non-text message]';
  text = text.slice(0, 768);
  if (/-----BEGIN|authorization|bearer\s|password|api[_-]?key|cookie|signature\s*[:=]|(?:secret|token)["'\s]*[:=]/i.test(text))
    return '[redacted credential-bearing message]';
  return text.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, ' ');
}

function diagnostic(error) {
  const details = {};
  try {
    if (typeof error?.code === 'string' && /^(?:E[A-Z]{2,20}|ERR_[A-Z_]{1,48}|SQLITE_[A-Z_]{1,40})$/.test(error.code))
      details.code = error.code;
    if (error instanceof Error && typeof error.stack === 'string') {
      // Record only a Brain source filename and line, never the message, full path or stack.
      const found = error.stack.slice(0, 4096).match(/\n\s+at [^\n]*[\\/]Cardinal[\\/]([a-zA-Z0-9_.-]+\.js:\d+:\d+)\)?(?:\n|$)/);
      if (found) details.location = found[1];
    }
  } catch { /* Error-like objects can have throwing getters. */ }
  return details;
}

function terminal(line, level) {
  const stream = level === 'INFO' ? process.stdout : process.stderr;
  if (!stream.destroyed && !stream.writableNeedDrain) stream.write(line + '\n');
}

function createLogger({file = null, maxBytes, keep, output = terminal, clock = Date.now} = {}) {
  const limit = bounded(maxBytes, 4096, 1024 * 1024 * 1024, DEFAULT_BYTES);
  const copies = bounded(keep, 1, 20, 3);
  let pending = [], bytes = 0, dropped = 0, failures = 0, retryAt = 0, draining;
  let announced = false;
  const stats = () => ({
    state: !file ? 'console' : retryAt ? 'degraded' : 'enabled',
    queuedBytes: bytes, dropped, failures,
  });

  function emit(text, level) {
    try { output('[Cardinal] [' + level + '] ' + text, level); }
    catch { /* A failed terminal must not prevent the file write. */ }
  }

  async function append(batch, length) {
    await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    let size = 0;
    try {
      const stat = await fs.lstat(file);
      if (!stat.isFile()) throw new Error('Log path is not a regular file');
      size = stat.size;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    if (size + length > limit) {
      for (let i = copies; i > 0; i--) {
        try { await fs.rename(i === 1 ? file : file + '.' + (i - 1), file + '.' + i); }
        catch (err) { if (err.code !== 'ENOENT') throw err; }
      }
    }
    await fs.appendFile(file, batch.join(''), {mode: 0o600});
  }

  async function drain() {
    while (pending.length) {
      const chunk = [];
      let length = 0;
      for (const line of pending) {
        const n = Buffer.byteLength(line);
        if (length + n > Math.min(64 * 1024, limit)) break;
        chunk.push(line);
        length += n;
      }
      try {
        await append(chunk, length);
        pending.splice(0, chunk.length);
        bytes -= length;
        if (retryAt) emit('File logging restored. Records dropped so far: ' + dropped, 'WARN');
        retryAt = 0;
      } catch (err) {
        failures++;
        retryAt = clock() + 30_000;
        dropped += pending.length;
        pending = [];
        bytes = 0;
        emit('File logging unavailable (' + (diagnostic(err).code || 'check log directory') +
          '). Console logging continues. Retry on next record after 30 seconds.', 'ERROR');
      }
    }
    announced = false;
    draining = undefined;
  }

  function write(message, type, details) {
    const key = typeof type === 'string' && type.toUpperCase();
    const level = LEVELS.has(key) ? key : 'INFO';
    const text = clean(message);
    emit(text + (details ? ' ' + JSON.stringify(details) : ''), level);
    if (!file) return;
    const now = clock();
    if (now < retryAt) { dropped++; return; }
    const line = JSON.stringify({time: new Date(now).toISOString(), level, message: text, ...details}) + '\n';
    const n = Buffer.byteLength(line);
    if (bytes + n > QUEUE_BYTES || n > limit) {
      dropped++;
      if (!announced) emit('File log queue full. Dropping records. See health counters.', 'WARN');
      announced = true;
      return;
    }
    bytes += n;
    pending.push(line);
    draining ??= Promise.resolve().then(drain);
  }

  const log = (message, type) => write(message, type);
  log.failure = (context, error) => write(context, 'ERROR', diagnostic(error));
  log.status = stats;
  log.flush = () => draining || Promise.resolve();
  return log;
}

// Opt in at process boot. Embedded users and tests never open the production log by importing util.
let current = createLogger();
function configureLogs(env = process.env) {
  const name = env.CARDINAL_LOG_FILE?.trim();
  current = createLogger({
    file: name === 'off' ? null : path.resolve(name || 'data/logs/cardinal.log'),
    maxBytes: env.CARDINAL_LOG_MAX_BYTES,
    keep: env.CARDINAL_LOG_KEEP,
  });
}
const log = (message, type) => current(message, type);
log.failure = (context, error) => current.failure(context, error);
log.status = () => current.status();
log.flush = () => current.flush();

module.exports = {createLogger, configureLogs, log};
