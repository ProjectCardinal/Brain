'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// One persistent identity per installation. A configured key must already exist.
// Never silently replace a malformed file or an explicitly configured missing key.
function networkKey({ dbPath, file, enabled = true, dev, secret }) {
  if (!enabled || dev || !secret) return null;
  const target = file || path.join(path.dirname(path.resolve(dbPath)), 'cardinal.neuron.pem');
  if (!file) {
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    if (!fs.existsSync(target)) {
      const pair = crypto.generateKeyPairSync('ed25519');
      try {
        fs.writeFileSync(target, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }),
          { flag: 'wx', mode: 0o600 });
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
  }
  const key = crypto.createPrivateKey(fs.readFileSync(target));
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Expected an Ed25519 network identity');
  return key;
}

function networkIdentity(key) {
  const der = crypto.createPublicKey(key).export({ type: 'spki', format: 'der' });
  const fingerprint = crypto.createHash('sha256').update(der).digest('hex');
  return {
    protocol: 2, version: '26.4', features: 7, publicKey: der.toString('base64'),
    fingerprint, statusVersion: 'ProjectCardinal/2/' + fingerprint,
  };
}

module.exports = { networkKey, networkIdentity };
