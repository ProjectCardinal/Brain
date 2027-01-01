'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {spawn} = require('node:child_process');
const {createLogger, configureLogs, log} = require('../logger');
const {localTask} = require('../../index');
const {createCardinal} = require('../app');
const {openDatabase} = require('../db');

async function temporary(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'brain-logs-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  return dir;
}

async function read(file) {
  return (await fs.readFile(file, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
}

test('JSON lines survive a failed console, mask credentials and never serialize error text or objects', async t => {
  const file = path.join(await temporary(t), 'logs', 'brain.log');
  const logger = createLogger({file, output() { throw new Error('broken pipe'); }});
  logger('first\nsecond\x1b[41m', 'warn');
  logger('Authorization: Bearer sensitive-value');
  logger('token="sensitive-value"');
  logger({body:'sensitive-value'});
  logger.failure('Write failed', Object.assign(new Error('sensitive-value'), {code:'ENOSPC'}));
  await logger.flush();
  const entries = await read(file);
  assert.equal(entries.length, 5);
  assert.equal(entries[0].level, 'WARN');
  assert.equal(entries[0].message, 'first second [41m');
  assert.equal(entries[4].code, 'ENOSPC');
  assert.doesNotMatch(JSON.stringify(entries), /sensitive-value|broken pipe/);
  if (process.platform !== 'win32') assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
});

test('single writer rotates complete records within disk and backlog limits', async t => {
  const dir = await temporary(t);
  const file = path.join(dir, 'brain.log');
  const logger = createLogger({file, maxBytes:4096, keep:2, output() {}});
  for (let i = 0; i < 2000; i++) logger('x'.repeat(400) + i);
  assert.ok(logger.status().dropped > 0);
  assert.ok(logger.status().queuedBytes <= 256 * 1024);
  await logger.flush();
  logger('after burst');
  await logger.flush();
  assert.equal(logger.status().queuedBytes, 0);
  assert.equal(logger.status().failures, 0);
  assert.equal((await read(file)).at(-1).message, 'after burst');
  assert.deepEqual((await fs.readdir(dir)).sort(), ['brain.log','brain.log.1','brain.log.2']);
  for (const name of await fs.readdir(dir)) {
    const f = path.join(dir, name);
    assert.ok((await fs.stat(f)).size <= 4096);
    assert.ok((await read(f)).length);
  }
});

test('file unavailable degrades to console, backs off and recovers on a later record', async t => {
  let time = Date.now();
  const dir = path.join(await temporary(t), 'unavailable');
  const file = path.join(dir, 'brain.log');
  const messages = [];
  await fs.writeFile(dir, 'unrelated data');
  const logger = createLogger({file, clock:() => time, output:line => messages.push(line)});
  logger('first');
  await logger.flush();
  logger('second');
  assert.equal(logger.status().state, 'degraded');
  assert.equal(logger.status().dropped, 2);
  assert.equal(logger.status().failures, 1);
  assert.ok(messages.some(line => line.includes('unavailable')));
  assert.ok(messages.some(line => line.includes('second')));
  assert.equal(await fs.readFile(dir, 'utf8'), 'unrelated data');
  await fs.unlink(dir);
  time += 30001;
  logger('recovered');
  await logger.flush();
  assert.equal(logger.status().state, 'enabled');
  assert.equal((await read(file))[0].message, 'recovered');
});

test('local task errors, async rejection and a failed HTTP operation leave the next health check usable', async t => {
  const file = path.join(await temporary(t), 'brain.log');
  configureLogs({CARDINAL_LOG_FILE:file});
  t.after(() => configureLogs({CARDINAL_LOG_FILE:'off'}));
  await localTask('Snapshot', () => { throw new Error('private-context'); })();
  await localTask('Probe', async () => { throw new Error('private-context'); })();
  const db = openDatabase(':memory:');
  const brain = createCardinal({db, dev:true});
  brain.hydrate();
  db.backup = () => { throw Object.assign(new Error('private-context'), {code:'EIO',status:'invalid'}); };
  const server = brain.app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); db.close(); });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const failure = await fetch(base + '/internal/backup?secret=private-context', {method:'POST'});
  assert.equal(failure.status, 500);
  const id = failure.headers.get('X-Cardinal-Incident');
  assert.match(id, /^[\da-f-]{36}$/);
  assert.deepEqual(await failure.json(), {error:'Internal Cardinal error'});
  const response = await fetch(base + '/health');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).logging.state, 'enabled');
  await log.flush();
  const entries = await read(file);
  assert.ok(entries.some(row => row.code === 'EIO' && row.message.includes(id)));
  assert.ok(entries.some(row => row.message === 'Snapshot failed'));
  assert.ok(entries.some(row => row.message === 'Probe failed'));
  assert.doesNotMatch(JSON.stringify(entries), /private-context/);
});

test('a failed listener exits nonzero after writing diagnostics to the configured file', async t => {
  const dir = await temporary(t);
  const occupied = require('node:net').createServer().listen(0,'127.0.0.1');
  t.after(() => occupied.close());
  await once(occupied,'listening');
  const file = path.join(dir, 'custom.log');
  const child = spawn(process.execPath,[require.resolve('../../index')],{
    cwd:dir, windowsHide:true, timeout:10000, stdio:'ignore',
    env:{SystemRoot:process.env.SystemRoot, DEV:'true', CARDINAL_PORT:String(occupied.address().port),
         CARDINAL_LOG_FILE:file, CARDINAL_DB_PATH:':memory:'},
  });
  const [code] = await once(child,'exit');
  assert.equal(code, 1);
  const entries = await read(file);
  assert.ok(entries.some(row => row.code === 'EADDRINUSE'));
  assert.equal(entries.at(-1).message, 'Cardinal has gone offline.');
});
