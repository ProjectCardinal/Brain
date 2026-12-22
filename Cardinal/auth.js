'use strict';

/**
 * Cardinal/auth.js
 * HMAC-SHA256 request signing shared by Cardinal (verifier) and its callers (signer).
 *
 * Wire format:
 *   x-cardinal-timestamp : milliseconds since epoch, exactly as signed
 *   x-cardinal-signature : hex HMAC-SHA256(secret, `${timestamp}.${node}.${rawBody}`)
 *   x-cardinal-node is validated and included in the HMAC; rawBody is the exact request body text ('' for GET/DELETE without a body).
 *
 * Protections: constant-time compare, +/-30 s clock window, replay cache
 * (a captured request cannot be sent twice inside the window).
 */

const crypto = require('node:crypto');

const MAX_CLOCK_SKEW_MS = 30_000;

function sign(secret, timestamp, rawBody = '', node = 'unknown') {
  const nodeId = String(node);
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${nodeId}.${rawBody}`).digest('hex');
}

function isLoopback(addr) {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

/** Remembers signatures for `ttlMs`; seen() returns true if the signature was already used. */
class ReplayCache {
  constructor(ttlMs, maxEntries = 20_000) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.entries = new Map(); // signature -> expiresAt (insertion order == expiry order)
  }

  seen(signature, now = Date.now()) {
    for (const [sig, expiresAt] of this.entries) {
      if (expiresAt > now && this.entries.size <= this.maxEntries) break;
      this.entries.delete(sig);
    }
    if (this.entries.has(signature)) return true;
    this.entries.set(signature, now + this.ttlMs);
    return false;
  }
}

/**
 * @param {object} opts
 * @param {string} [opts.secret] Shared secret. Empty => only loopback callers are accepted, unsigned.
 * @param {boolean} [opts.dev] Skip signature checks for LOOPBACK callers only (local debugging).
 * @param {() => number} [opts.now]
 * @param {(reason: string, req: object) => void} [opts.onReject] Debug hook; receives a reason, never a signature.
 * @returns {(req: import('http').IncomingMessage, rawBody?: string) => boolean}
 */
function createVerifier({ secret = '', dev = false, now = Date.now, onReject = null } = {}) {
  const replay = new ReplayCache(MAX_CLOCK_SKEW_MS * 2);

  return function verify(req, rawBody = '') {
    const reject = (reason) => {
      if (onReject) onReject(reason, req);
      return false;
    };
    const loopback = isLoopback(req.socket?.remoteAddress);
    if (!secret) return loopback || reject('no-secret-configured-and-caller-is-not-loopback');
    if (dev && loopback) return true;

    const sig = req.headers['x-cardinal-signature'];
    const ts = req.headers['x-cardinal-timestamp'];
    const node = req.headers['x-cardinal-node'];
    if (typeof sig !== 'string' || typeof ts !== 'string' || typeof node !== 'string') return reject('missing-signature-headers');
    if (!/^[A-Za-z0-9_.:-]{1,32}$/.test(node)) return reject('invalid-node-identity');

    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || Math.abs(now() - tsNum) > MAX_CLOCK_SKEW_MS) return reject('timestamp-outside-window');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(sign(secret, ts, rawBody, node));
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return reject('signature-mismatch');

    // Only a correctly signed request may enter the replay cache (unsigned junk can't fill it).
    return replay.seen(sig, now()) ? reject('replayed-request') : true;
  };
}

module.exports = { sign, createVerifier, isLoopback, ReplayCache, MAX_CLOCK_SKEW_MS };
