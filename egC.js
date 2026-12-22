'use strict';

/**
 * egC.js: an example "Minecraft server" talking to Cardinal.
 *   Start Cardinal first (npm start), then: npm run local
 *
 * This is the shape SAOMainServer / SAODungeonServer must follow. It also shows how dangerous Cardinal
 * access is: whoever holds the shared secret can create items, grant them and move players around.
 * You should NEVER need to expose Cardinal publicly. If you ever do (say, a browser dashboard), the secret
 * must never reach the browser.
 *
 * Notes on the wire format (handled by Cardinal/client.js):
 *   - auth headers go in the real HTTP headers (x-cardinal-timestamp / x-cardinal-signature), NOT in the body.
 *   - the signature covers `${timestamp}.${node}.${rawBodyText}`, including `x-cardinal-node`; the timestamp sent is the timestamp signed. Existing callers must use the updated Cardinal/client.js signer.
 *   - bodies are wrapped as {"data": {...}}; Cardinal also accepts flat bodies.
 */

const { createClient } = require('./Cardinal/client');
const { Item } = require('./Cardinal/game');
const { Player } = require('./Cardinal/player');


function connectToCardinal(cardinalIp, cardinalSecret = process.env.CARDINAL_SHARED_SECRET || '', node = 'main') {
  let baseUrl = cardinalIp || 'http://127.0.0.1:4928';
  if (!/^https?:\/\//.test(baseUrl)) baseUrl = `http://${baseUrl}`;
  const c = createClient({ baseUrl, secret: cardinalSecret, node });
  const enc = encodeURIComponent;

  return {
    raw: c,
    status: () => c.get('/health'),
    createBackup: () => c.post('/internal/backup'),

    // Items
    getItems: () => c.get('/items'),
    createItem: (itemObject) => c.post('/items', itemObject),
    deleteItem: (id, reason) => c.del(`/items/${enc(id)}`, reason ? { reason } : undefined),
    cleanupItems: () => c.post('/items/cleanup'),

    // Players
    getPlayers: () => c.get('/players'),
    createPlayer: (playerObject) => c.post('/players', playerObject),
    playerInfo: (uuid) => c.get(`/players/${enc(uuid)}`),
    updatePlayer: (uuid, changes) => c.patch(`/players/${enc(uuid)}`, changes),
    joinPlayer: (uuid, nodeName = node) => c.post(`/players/${enc(uuid)}/join`, { node: nodeName }),
    playerQuit: (uuid) => c.post(`/players/${enc(uuid)}/quit`),
    deletePlayer: (uuid) => c.del(`/players/${enc(uuid)}`),
    playerAudit: (uuid, limit = 50) => c.get(`/players/${enc(uuid)}/audit?limit=${Number(limit)}`),

    // Inventory
    grantItem: (uuid, itemId, count = 1) => c.post(`/players/${enc(uuid)}/inventory/grant`, { itemId, count }),
    removeItem: (uuid, itemId, count = 1) => c.post(`/players/${enc(uuid)}/inventory/remove`, { itemId, count }),

    // Status and skills
    struggle: (uuid, presses = 1) => c.post(`/players/${enc(uuid)}/status/paralysis-struggle`, { presses }),
    recordReaction: (uuid, reactionMs) => c.post(`/players/${enc(uuid)}/combat/reaction`, { reactionMs }),
    skillTree: () => c.get('/skills/tree'),

    // Server variables
    getServerVariables: () => c.get('/server/vars'),
    setServerVar: (key, value) => c.put(`/server/vars/${enc(key)}`, { value }),
    deleteServerVar: (key) => c.del(`/server/vars/${enc(key)}`),

    // Transfer tokens (Main <-> Dungeon)
    createTransferToken: (uuid, targetServer) => c.post('/internal/transfer-token', { uuid, targetServer }),
    consumeTransferToken: (token) => c.post('/internal/consume-transfer-token', { token }),

    // Bosses and dungeon results
    clearBoss: (clear) => c.post('/bosses/clear', clear),
    bossClears: (floor) => c.get(`/bosses/clears${floor ? `?floor=${Number(floor)}` : ''}`),
    completeDungeon: (result) => c.post('/internal/dungeon/complete', result),
  };
}

async function main(log=console.log) {
  const cardinal = connectToCardinal('http://127.0.0.1:4928');
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`[egC] ${err.message}${err.body ? ` ${JSON.stringify(err.body)}` : ''}`);
    process.exitCode = 1;
  });
}

module.exports = { connectToCardinal };
