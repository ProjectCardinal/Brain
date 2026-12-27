'use strict';

// Optional provisioning for a managed NEURON_KEY_FILE. Normal startup handles generation.
const { generateKeyPairSync } = require('node:crypto');
const { writeFileSync } = require('node:fs');

const file = process.argv[2];
if (!file || !file.endsWith('.neuron.pem')) {
  throw new Error('Usage: node scripts/neuron-key.js <private-path>.neuron.pem');
}
const { privateKey } = generateKeyPairSync('ed25519');
writeFileSync(file, privateKey.export({ format: 'pem', type: 'pkcs8' }), { flag: 'wx', mode: 0o600 });
console.log('Neuron network ID:', require('../Cardinal/neuron-identity').networkIdentity(privateKey).fingerprint);
