'use strict';

/**
 * Cardinal/client.js
 * Reference signed client for Cardinal's HTTP bridge. This is what SAOMainServer / SAODungeonServer
 * (a Paper plugin, Skript bridge, etc.) must do on every request. Uses Node's built-in fetch.
 *
 *   const { createClient } = require('./Cardinal/client');
 *   const cardinal = createClient({node:'admin'});         // reads CARDINAL_NODE_SECRET
 *   await cardinal.post('/players', { uuid, username });   // sent on the wire as {"data": {...}}
 *
 * NEVER give this secret to the Fabric client mod.
 */

const { randomBytes } = require('node:crypto');
const { signV2 } = require('./node-auth');
const { sign } = require('./auth');
const { CHANNEL } = require('./scenes');

class CardinalError extends Error {
  constructor(status, message, body) {
    super(message);
    this.name = 'CardinalError';
    this.status = status;
    this.body = body;
  }
}

function createClient({
  baseUrl = process.env.CARDINAL_URL || 'http://127.0.0.1:4928',
  secret = process.env.CARDINAL_SHARED_SECRET || '',
  node = 'main',
  nodeKey = process.env.CARDINAL_NODE_SECRET || '',
  approval = '',
  envelope = true,
  timeoutMs = 5000,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (nodeKey) {
    const url = new URL(baseUrl);
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
        !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))))
      throw new TypeError('Use a private HTTPS origin or loopback for Brain');
    baseUrl=url.origin;
  }
  const leases = new Map();
  let lastTs = 0;
  // Strictly increasing timestamps, so two identical requests in the same millisecond still sign differently.
  const nextTimestamp = () => {
    lastTs = Math.max(Date.now(), lastTs + 1);
    return String(lastTs);
  };

  async function request(method, path, body) {
    const raw = body === undefined ? '' : JSON.stringify(envelope ? { data: body } : body);
    const headers = { 'x-cardinal-node': node };
    if (approval && nodeKey && node==='admin' && /^\/internal\/(authority|capabilities|realm)\//.test(path)) headers['x-cardinal-approval'] = approval;
    if (nodeKey) {
      if (leases.has(body?.uuid)) headers['x-cardinal-lease'] = leases.get(body.uuid);
      const ts = String(Date.now());
      const nonce = randomBytes(16).toString('hex');
      headers['x-cardinal-timestamp'] = ts;
      headers['x-cardinal-version'] = '2';
      headers['x-cardinal-nonce'] = nonce;
      headers['x-cardinal-signature'] = signV2(nodeKey, ts, node, nonce, method, path, raw, headers['x-cardinal-lease']);
    } else if (secret) {
      const ts = nextTimestamp();
      headers['x-cardinal-timestamp'] = ts;
      headers['x-cardinal-signature'] = sign(secret, ts, raw, node);
    }
    if (raw) headers['content-type'] = 'application/json';

    const res = await fetchImpl(baseUrl + path, {
      method,
      redirect: 'error',
      headers,
      body: raw || undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    if (!res.ok) throw new CardinalError(res.status, data?.error || `HTTP ${res.status}`, data);
    if (path === '/internal/neuron/admit' && data?.lease) leases.set(body.uuid,data.lease);
    if (path === '/internal/neuron/release') leases.delete(body.uuid);
    return data;
  }

  return {
    request,
    // Reference adapter for the server bridge. UUID comes from the authenticated
    // Minecraft connection, never the bytes supplied by the mod.
    async neuronIdentity() {
      const identity = await request('GET', '/internal/neuron/identity');
      const der = Buffer.from(identity.publicKey, 'base64');
      if (identity.protocol !== 2 || identity.version !== '26.4' || identity.features !== 7 || der.length !== 44) {
        throw new TypeError('Incompatible Neuron network identity.');
      }
      return { ...identity, hello: Buffer.concat([Buffer.from([2, 7]), der]) };
    },
    async neuronLink(uuid, frame) {
      if (!Buffer.isBuffer(frame) || frame.length !== 33 || ![1, 2].includes(frame[0])) {
        throw new TypeError('Invalid Neuron challenge frame.');
      }
      const proof = await request('POST', '/internal/neuron/link', {
        uuid, nonce: frame.subarray(1).toString('hex'), protocol: frame[0], version: '26.4',
      });
      const signature = Buffer.from(proof.signature, 'base64');
      if (signature.length !== 64) throw new TypeError('Invalid Neuron link proof.');
      return Buffer.concat([Buffer.from([frame[0]]), signature]);
    },
    neuronMods(uuid, challenge, mods) {
      if (!Buffer.isBuffer(challenge) || challenge.length !== 33 || ![1, 2].includes(challenge[0])) {
        throw new TypeError('Invalid Neuron challenge frame.');
      }
      return request('POST', '/internal/neuron/mods', {
        uuid, nonce: challenge.subarray(1).toString('hex'), mods,
      });
    },
    upgrade(uuid, challenge, upgrade) {
      return request('POST','/internal/neuron/mastery',{uuid,nonce:challenge.subarray(1).toString('hex'),upgrade});
    },
    mastery(uuid, challenge, weapon, sequence, feat) {
      return request('POST','/internal/neuron/mastery',{uuid,nonce:challenge.subarray(1).toString('hex'),weapon,sequence,feat});
    },
    vitals(uuid, challenge, definition) {
      return request('POST','/internal/neuron/vitals',{uuid,nonce:challenge.subarray(1).toString('hex'),definition});
    },
    stage(uuid, challenge, definition) {
      return request('POST','/internal/neuron/stage',{uuid,nonce:challenge.subarray(1).toString('hex'),definition});
    },
    cartography(uuid, challenge, fields) {
      return request('POST','/internal/neuron/cartography',{...fields,uuid,nonce:challenge.subarray(1).toString('hex')});
    },
    cinematicEnd(uuid, challenge, revision) {
      return request('POST','/internal/neuron/cinematic-end',{uuid,nonce:challenge.subarray(1).toString('hex'),revision});
    },
    action(uuid, challenge, action) {
      return request('POST','/internal/neuron/action',{uuid,nonce:challenge.subarray(1).toString('hex'),request:action});
    },
    registerScene(definition) {
      return request('POST', '/internal/neuron/scenes/register', definition);
    },
    // Create once per approved connection. send() must target that same connection.
    sceneSender(uuid, challenge, send) {
      if (!Buffer.isBuffer(challenge) || challenge.length !== 33 || challenge[0] !== 2 ||
          typeof send !== 'function') throw new TypeError('Invalid scene connection.');
      const nonce = challenge.subarray(1).toString('hex');
      let queue = Promise.resolve(), needsSync = true, closed = false;
      const deliver = command => {
        const snapshot = structuredClone(command);
        const delivery = queue.then(async () => {
          if (closed) throw new Error('Closed scene stream.');
          if (needsSync && snapshot.action !== 'SYNC_SCENE') throw new Error('Scene synchronization required.');
          const result = await request('POST', '/internal/neuron/scene', { uuid, nonce, command: snapshot });
          if (result.channel !== CHANNEL || !Array.isArray(result.frames) ||
              !result.frames.length || result.frames.length > 128) throw new Error('Invalid scene response.');
          for (const encoded of result.frames) {
            const frame = Buffer.from(encoded, 'base64');
            if (frame.length > 8192 || frame[0] !== 2) throw new Error('Invalid scene frame.');
            if (closed || await send(CHANNEL, frame) === false) throw new Error('Stale scene stream.');
          }
          needsSync = snapshot.action === 'CLEAR_SCENE';
        });
        queue = delivery.catch(() => { needsSync = true; });
        return delivery;
      };
      deliver.close = () => { closed = true; };
      return deliver;
    },
    get: (path) => request('GET', path),
    post: (path, body = {}) => request('POST', path, body),
    realm: (uuid,nonce,op,args={},requestId=randomBytes(16).toString('hex')) =>
      request('POST','/internal/realm/player',{uuid,nonce,op,args,requestId}),
    operate: (op,args={},requestId=randomBytes(16).toString('hex')) =>
      request('POST','/internal/realm/admin',{op,args,requestId}),
    patch: (path, body = {}) => request('PATCH', path, body),
    put: (path, body = {}) => request('PUT', path, body),
    del: (path, body) => request('DELETE', path, body),
  };
}

module.exports = { createClient, CardinalError };
