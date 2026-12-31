'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { networkIdentity, networkKey } = require('../neuron-identity');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-network-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dbPath: path.join(dir, 'data', 'brain.sqlite'), secret: 'test-only' };
}

test('network identity persists per installation and respects managed key paths', t => {
  const options = setup(t);
  const first = networkIdentity(networkKey(options));
  const file = path.join(path.dirname(options.dbPath), 'cardinal.neuron.pem');
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o077, 0);
  assert.equal(networkIdentity(networkKey(options)).fingerprint, first.fingerprint);
  assert.deepEqual(networkIdentity(networkKey({ ...options, file })), first);
  assert.notEqual(networkIdentity(networkKey(setup(t))).fingerprint, first.fingerprint);
  assert.throws(() => networkKey({ ...options, file: file + '.missing' }), /ENOENT/);
  fs.writeFileSync(file, 'invalid');
  assert.throws(() => networkKey(options));
  assert.equal(fs.readFileSync(file, 'utf8'), 'invalid');
});

test('disabled, unsigned and development hosts do not create a signing key', t => {
  const options = setup(t);
  for (const override of [{ dev: true }, { enabled: false }, { secret: '' }]) {
    assert.equal(networkKey({ ...options, ...override }), null);
  }
  assert.equal(fs.existsSync(path.dirname(options.dbPath)), false);
});
