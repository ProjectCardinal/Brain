'use strict';

// Prints a fresh random shared secret. Put it in .env as CARDINAL_SHARED_SECRET (and in the plugins' config).
// Usage: npm run gen-secret
console.log(require('node:crypto').randomBytes(32).toString('hex'));
