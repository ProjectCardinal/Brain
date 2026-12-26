'use strict';

// Generate once on the private Brain host. Only the public pin goes into the mod directory.
const { generateKeyPairSync } = require('node:crypto');
const { writeFileSync } = require('node:fs');

const file = process.argv[2];
if (!file || !file.endsWith('.neuron.pem')) {
  throw new Error('Usage: node scripts/neuron-key.js <private-path>.neuron.pem');
}
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(file, privateKey.export({ format: 'pem', type: 'pkcs8' }), { flag: 'wx', mode: 0o600 });
console.log(publicKey.export({ format: 'der', type: 'spki' }).toString('base64'));
