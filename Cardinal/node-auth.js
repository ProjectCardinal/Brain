'use strict';

const crypto = require('node:crypto');
const { MAX_CLOCK_SKEW_MS } = require('./auth');
const nodes = new Set(['main', 'dungeon', 'admin']);

function nodeKeys(value) {
  let keys;
  try { keys = typeof value === 'string' ? JSON.parse(value) : value; }
  catch { throw new TypeError('Invalid node registry JSON'); }
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) throw new TypeError('Invalid node registry');
  const entries = Object.entries(keys);
  if (!entries.length || entries.some(([id, key]) => !nodes.has(id) ||
      typeof key !== 'string' || Buffer.byteLength(key.trim()) < 32) ||
      new Set(Object.values(keys)).size !== entries.length) {
    throw new TypeError('Use distinct node credentials of at least 32 bytes');
  }
  return new Map(entries);
}

function signV2(key, timestamp, node, nonce, method, target, body, lease = '') {
  const prefix = ['cardinal-http-v2', timestamp, node, nonce, method, target, lease, ''].join('\n');
  return crypto.createHmac('sha256', key).update(prefix, 'utf8').update(body).digest('hex');
}

function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function verifier(keys, db, clock) {
  return (req, body) => {
    const h = name => req.headers['x-cardinal-' + name];
    const node = h('node'), key = keys.get(node);
    const stamp = h('timestamp'), nonce = h('nonce'), now = clock();
    if (!key || h('version') !== '2' || !/^[0-9]{13}$/.test(stamp) ||
        Math.abs(now - Number(stamp)) > MAX_CLOCK_SKEW_MS || !/^[0-9a-f]{32}$/.test(nonce)) return false;
    const expected = signV2(key, stamp, node, nonce, req.method, req.originalUrl, body, h('lease'));
    return equal(h('signature'), expected) && db.claimNonce(node, nonce, Number(stamp) + MAX_CLOCK_SKEW_MS, now);
  };
}

// Deliberately match the exact request path. Express also accepts case and slash variants.
function allowed(node, method, path) {
  if (path === '/health' && method === 'GET') return true;
  if (path === '/internal/realm/player') return method==='POST' && (node==='main'||node==='dungeon');
  if (path === '/internal/dungeon/complete') return method==='POST' && node==='dungeon';
  if (node === 'admin') return !/^\/internal\/neuron\//i.test(path) || path === '/internal/neuron/scenes/register';
  if (method === 'GET') return path === '/internal/neuron/identity' ||
    /^\/internal\/worldgen\/floor\/\d+\/anchors$/.test(path);
  if (method !== 'POST') return false;
  return /^\/internal\/neuron\/(admit|link|mods|scene|stage|cinematic-end|action|vitals|mastery|cartography|floor-policy|studio|prepare|release|heartbeat|cancel|panel|panel-action)$/.test(path);
}

module.exports = { nodeKeys, signV2, equal, verifier, allowed };
