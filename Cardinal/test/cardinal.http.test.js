'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { openDatabase } = require('../db');
const { createCardinal } = require('../app');
const { createClient, CardinalError } = require('../client');
const { sign } = require('../auth');
const { findItem } = require('../game');

const SECRET = 'http-test-secret-http-test-secret';

async function boot({ dbPath = ':memory:', dev = false, secret = SECRET, neuronKey, neuronBlockedMods = [] } = {}) {
  const db = openDatabase(dbPath);
  const cardinal = createCardinal({ db, secret, dev, neuronKey, neuronBlockedMods, maxDungeonCol: 1000 });
  cardinal.hydrate();
  const server = await new Promise((resolve) => {
    const s = cardinal.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    cardinal,
    db,
    baseUrl,
    client: createClient({ baseUrl, secret }),
    close: () => new Promise((resolve) => server.close(() => {
      db.close();
      resolve();
    })),
  };
}

const status = async (promise) => {
  try {
    await promise;
    return 200;
  } catch (err) {
    if (err instanceof CardinalError) return err.status;
    throw err;
  }
};

test('unsigned and replayed requests are rejected; DEV=false does not bypass', async () => {
  const t = await boot({ dev: false });
  try {
    assert.equal((await fetch(`${t.baseUrl}/health`)).status, 403, 'unsigned request');

    const ts = String(Date.now());
    const headers = { 'x-cardinal-node': 'main', 'x-cardinal-timestamp': ts, 'x-cardinal-signature': sign(SECRET, ts, '', 'main') };
    assert.equal((await fetch(`${t.baseUrl}/health`, { headers })).status, 200);
    assert.equal((await fetch(`${t.baseUrl}/health`, { headers })).status, 403, 'replay');

    const wrong = createClient({ baseUrl: t.baseUrl, secret: 'not-the-secret' });
    assert.equal(await status(wrong.get('/health')), 403);
    assert.equal((await t.client.get('/health')).status, 'ok');
  } finally {
    await t.close();
  }
});

test('Neuron proof requires a signed, owning node and only attests a v1 challenge', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const t = await boot({ neuronKey: privateKey });
  const uuid = crypto.randomUUID();
  const nonce = crypto.randomBytes(32).toString('hex');
  const challenge = { uuid, nonce, version: '26.4', protocol: 1 };
  const route = '/internal/neuron/link';
  try {
    const dungeon = createClient({ baseUrl: t.baseUrl, node: 'dungeon', secret: SECRET });
    assert.equal((await fetch(t.baseUrl + route, { method: 'POST' })).status, 403);
    assert.equal(await status(t.client.post(route, challenge)), 404);
    await t.client.post('/players', { uuid, username: 'TestLink' });
    await t.client.post(`/players/${uuid}/join`, { node: 'main' });
    assert.equal(await status(dungeon.post(route, challenge)), 409);
    for (const bad of [{ nonce: 'ff' }, { protocol: 3 }, { version: '26.3' }, { authority: 99 }]) {
      assert.equal(await status(t.client.post(route, { ...challenge, ...bad })), 400);
    }
    const frame = Buffer.from('01' + nonce, 'hex');
    await assert.rejects(t.client.neuronLink(uuid, frame.subarray(1)), /Invalid Neuron/);
    await assert.rejects(t.client.neuronLink(uuid, Buffer.alloc(33)), /Invalid Neuron/);
    const proof = await t.client.neuronLink(uuid, frame);
    assert.equal(proof.length, 65);
    assert.equal(proof[0], 1);
    const message = Buffer.from(`projectcardinal:link/v1/26.4/${uuid}/${nonce}`);
    assert.ok(crypto.verify(null, message, publicKey, proof.subarray(1)));
    const audit = await t.client.get(`/players/${uuid}/audit`);
    assert.equal(audit.filter(row => row.action === 'neuron.link_issued').length, 1);
    assert.ok(!JSON.stringify(audit).includes(nonce));
    await t.client.post(`/players/${uuid}/quit`);
    assert.equal(await status(t.client.post(route, challenge)), 409);
  } finally {
    await t.close();
  }
});

test('independent nodes advertise one v2 identity and verify fresh proofs after transfers', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const t = await boot({ neuronKey: privateKey });
  const uuid = crypto.randomUUID();
  try {
    const dungeon = createClient({ baseUrl: t.baseUrl, node: 'dungeon', secret: SECRET });
    assert.equal((await fetch(t.baseUrl + '/internal/neuron/identity')).status, 403);
    const identity = await t.client.neuronIdentity();
    const der = publicKey.export({ type: 'spki', format: 'der' });
    assert.deepEqual(identity.hello, Buffer.concat([Buffer.from([2, 7]), der]));
    assert.equal(identity.statusVersion, 'ProjectCardinal/2/' + crypto.createHash('sha256').update(der).digest('hex'));
    assert.deepEqual(await dungeon.neuronIdentity(), identity);
    await t.client.post('/players', { uuid, username: 'Traveller' });
    await t.client.post(`/players/${uuid}/join`, { node: 'main' });
    for (const node of [t.client, dungeon]) {
      if (node === dungeon) {
        const { token } = await t.client.post('/internal/transfer-token', { uuid, targetServer: 'dungeon' });
        await dungeon.post('/internal/consume-transfer-token', { token });
      }
      const nonce = crypto.randomBytes(32);
      const frame = Buffer.concat([Buffer.from([2]), nonce]);
      const proof = await node.neuronLink(uuid, frame);
      assert.equal(proof[0], 2);
      const text = Buffer.from(`projectcardinal:link/v2/26.4/07/${uuid}/${nonce.toString('hex')}`);
      assert.ok(crypto.verify(null, text, publicKey, proof.subarray(1)));
      const decision = await node.neuronMods(uuid, frame, [{ id: 'neuron', name: 'Neuron', version: '26.4' }]);
      assert.equal(decision.allowed, true);
    }
  } finally {
    await t.close();
  }
});

test('Neuron inventories require a current link and return a single use policy decision', async () => {
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  const t = await boot({ neuronKey: privateKey, neuronBlockedMods: [' blocked_mod '] });
  const uuid = crypto.randomUUID();
  const neuron = { id: 'neuron', name: 'Neuron', version: '26.4' };
  const blocked = { id: 'blocked_mod', name: 'Example display name', version: '1' };
  const frame = () => Buffer.concat([Buffer.from([1]), crypto.randomBytes(32)]);
  const dungeon = createClient({ baseUrl: t.baseUrl, node: 'dungeon', secret: SECRET });
  try {
    await t.client.post('/players', { uuid, username: 'ModTest' });
    await t.client.post(`/players/${uuid}/join`, { node: 'main' });
    const first = frame();
    const check = (challenge, mods = [neuron]) => t.client.neuronMods(uuid, challenge, mods);
    assert.throws(() => check(Buffer.alloc(32)), /Invalid Neuron challenge/);
    assert.equal(await status(check(first)), 409);
    await t.client.neuronLink(uuid, first);
    assert.equal(await status(dungeon.neuronMods(uuid, first, [neuron])), 409);
    assert.equal(await status(check(frame())), 409);
    assert.deepEqual(await check(first), { allowed: true, blocked: [] });
    assert.equal(await status(check(first)), 409);

    for (const [mods, result] of [
      [[neuron, blocked], { allowed: false, blocked: ['blocked_mod'] }],
      [[{ ...neuron, id: 'other' }], { allowed: false, blocked: [] }],
    ]) {
      const next = frame();
      await t.client.neuronLink(uuid, next);
      assert.deepEqual(await check(next, mods), result);
    }
    const bad = frame();
    await t.client.neuronLink(uuid, bad);
    assert.equal(await status(check(bad, [neuron, neuron])), 400);
    assert.equal(await status(check(bad)), 409);
    const audit = await t.client.get(`/players/${uuid}/audit`);
    assert.equal(audit.filter(row => row.action === 'neuron.mods_checked').length, 3);
    assert.ok(!JSON.stringify(audit).includes(blocked.name));

    const pending = frame();
    await t.client.neuronLink(uuid, pending);
    await t.client.post(`/players/${uuid}/quit`);
    await t.client.post(`/players/${uuid}/join`, { node: 'main' });
    assert.equal(await status(check(pending)), 409);
  } finally {
    await t.close();
  }
});

test('scene registration persists and only the current approved link receives ordered frames', async t => {
  const { privateKey: neuronKey } = crypto.generateKeyPairSync('ed25519');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-scenes-'));
  const dbPath = path.join(folder, 'brain.sqlite');
  const uuid = crypto.randomUUID();
  const demo = require('../../SAODungeonServer/example-scene/floor_99.json');
  const def = { ...demo, holograms: Array.from({ length: 64 }, (_, i) => ({ ...demo.holograms[0], id: 'm' + i })) };
  let host = await boot({ dbPath, neuronKey });
  t.after(async () => { await host.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  assert.deepEqual(await host.client.registerScene(def), { id: def.id, entries: 66 });
  assert.equal(await status(host.client.registerScene({ ...def, holograms: [null] })), 400);
  await host.close();
  host = await boot({ dbPath, neuronKey });
  const node = host.client;
  const dungeon = createClient({ baseUrl: host.baseUrl, node: 'dungeon', secret: SECRET });
  const challenge = Buffer.concat([Buffer.from([2]), crypto.randomBytes(32)]);
  const sync = { action: 'SYNC_SCENE', instanceId: 'run_1', dungeonId: def.id, dimension: 'minecraft:overworld' };
  const delta = { action: 'UPDATE_AMBIENCE', instanceId: sync.instanceId, zone: 'boss_room', shader: 'ice' };
  const frames = [];
  const send = node.sceneSender(uuid, challenge, async (channel, bytes) => {
    assert.equal(channel, 'projectcardinal:scene_v2');
    frames.push([bytes[1], bytes.readInt32BE(2)]);
  });
  await node.post('/players', { uuid, username: 'DungeonTester' });
  await node.post('/players/' + uuid + '/join', { node: 'main' });
  await node.neuronLink(uuid, challenge);
  assert.equal(await status(send(sync)), 409);
  await node.neuronMods(uuid, challenge, [{ id: 'neuron', name: 'Neuron', version: '26.4' }]);
  assert.equal(await status(dungeon.sceneSender(uuid, challenge, () => {})(sync)), 409);
  assert.equal(await status(send({ ...sync, dungeonId: 'missing' })), 404);
  await Promise.all([send(sync), send(delta)]);
  assert.deepEqual(frames, [[0,1],[0,1],[0,1],[4,2]]);
  const fail = node.sceneSender(uuid, challenge, () => { throw new Error('connection lost'); });
  await assert.rejects(fail(sync), /connection lost/);
  await assert.rejects(fail(delta), /synchronization required/);
  await send(sync);
  const stopped = node.sceneSender(uuid, challenge, () => assert.fail('stale delivery'));
  const queued = stopped(sync);
  stopped.close();
  await assert.rejects(queued, /Closed scene stream/);
  const { token } = await node.post('/internal/transfer-token', { uuid, targetServer: 'dungeon' });
  await dungeon.post('/internal/consume-transfer-token', { token });
  assert.equal(await status(send(delta)), 409);
  const next = Buffer.concat([Buffer.from([2]), crypto.randomBytes(32)]);
  await dungeon.neuronLink(uuid, next);
  await dungeon.neuronMods(uuid, next, [{ id: 'neuron', name: 'Neuron', version: '26.4' }]);
  const enter = dungeon.sceneSender(uuid, next, (channel, b) => frames.push([b[1], b.readInt32BE(2)]));
  await enter(sync);
  await enter({ action: 'CLEAR_SCENE', instanceId: sync.instanceId });
  assert.deepEqual(frames.at(-1), [5,2]);
  await dungeon.post('/players/' + uuid + '/quit');
  assert.equal(await status(enter(sync)), 409);
});

test('Neuron signing stays disabled without a key or in unsigned loopback mode', async () => {
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  for (const options of [{}, { dev: true, neuronKey: privateKey }, { secret: '', neuronKey: privateKey }]) {
    const t = await boot(options);
    try {
      assert.equal(await status(t.client.post('/internal/neuron/link', {})), 503);
      assert.equal(await status(t.client.get('/internal/neuron/identity')), 503);
      assert.equal(await status(t.client.post('/internal/neuron/mods', {})), 503);
    } finally {
      await t.close();
    }
  }
});

test('dev mode lets loopback callers skip signatures', async () => {
  const t = await boot({ dev: true });
  try {
    assert.equal((await fetch(`${t.baseUrl}/health`)).status, 200);
  } finally {
    await t.close();
  }
});

test('both {"data": {...}} and flat bodies work', async () => {
  const t = await boot();
  try {
    const wrapped = createClient({ baseUrl: t.baseUrl, secret: SECRET, envelope: true });
    const flat = createClient({ baseUrl: t.baseUrl, secret: SECRET, envelope: false });
    await wrapped.post('/players', { uuid: 'wrap-1', username: 'Wrapped' });
    await flat.post('/players', { uuid: 'flat-1', username: 'Flat' });
    assert.equal((await t.client.get('/players')).length, 2);
  } finally {
    await t.close();
  }
});

test('create item, grant it, destroy and clean it up: players stay saveable', async () => {
  const t = await boot();
  try {
    const item = await t.client.post('/items', { itemname: 'Anneal Blade', maxcount: 1, unique: true, crucibleId: 'sao_anneal_blade', tags: ['sword'] });
    await t.client.post('/players', { uuid: 'u-1', username: 'Kirito' });
    const granted = await t.client.post('/players/u-1/inventory/grant', { itemId: item.internalId, count: 1 });
    assert.equal(granted.inventory['Anneal Blade'].total, 1);
    assert.equal(await status(t.client.post('/players/u-1/inventory/grant', { itemId: item.internalId, count: 1 })), 400, 'unique item cannot stack');

    await t.client.del(`/items/${item.internalId}`, { reason: 'test' });
    assert.equal(await status(t.client.post('/players/u-1/inventory/grant', { itemId: item.internalId, count: 1 })), 410);

    const cleaned = await t.client.post('/items/cleanup');
    assert.deepEqual(cleaned.removed, [item.internalId]);
    assert.equal(findItem(item.internalId), undefined);
    assert.deepEqual((await t.client.get('/players/u-1')).inventory, {});
    t.cardinal.saveAll(); // used to throw a FOREIGN KEY error before the cleanup fix
    assert.equal(t.db.loadPlayers()[0].inventory.length, 0);
  } finally {
    await t.close();
  }
});

test('players, ids and inventories survive a restart (persistence round trip)', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-persist-'));
  const dbPath = path.join(tmp, 'cardinal.sqlite');
  try {
    let t = await boot({ dbPath });
    const potion = (await t.client.get('/items')).find((i) => i.Name === 'Healing Potion');
    await t.client.post('/players', { uuid: 'p-a', username: 'Asuna', currency: 250, floor: 22 });
    await t.client.post('/players', { uuid: 'p-b', username: 'Kirito' });
    await t.client.post('/players/p-b/inventory/grant', { itemId: potion.internalId, count: 12 });
    await t.client.put('/server/vars/activeWorldEvent', { value: 'christmas' });
    await t.close();

    t = await boot({ dbPath });
    const a = await t.client.get('/players/p-a');
    const b = await t.client.get('/players/p-b');
    assert.equal(a.id, 0);
    assert.equal(b.id, 1);
    assert.equal(a.currency, 250);
    assert.equal(a.floor, 22);
    assert.equal(b.inventory['Healing Potion'].total, 12);
    assert.equal((await t.client.get('/server/vars')).activeWorldEvent, 'christmas');
    const fresh = await t.client.post('/players', { uuid: 'p-c', username: 'Klein' });
    assert.equal(fresh.id, 2, 'new ids continue after the restored ones');
    await t.close();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('session lock: a player cannot join a second node until transferred or quit', async () => {
  const t = await boot();
  try {
    await t.client.post('/players', { uuid: 's-1', username: 'Silica' });
    assert.equal(await status(t.client.post('/players/s-1/join', { node: 'dungeon' })), 409);
    const { token } = await t.client.post('/internal/transfer-token', { uuid: 's-1', targetServer: 'dungeon' });
    const moved = await t.client.post('/internal/consume-transfer-token', { token });
    assert.equal(moved.player.ownerNode, 'dungeon');
    assert.equal(await status(t.client.post('/internal/consume-transfer-token', { token })), 410, 'single use');
    await t.client.post('/players/s-1/quit');
    assert.equal((await t.client.post('/players/s-1/join', { node: 'main' })).ownerNode, 'main');
  } finally {
    await t.close();
  }
});

test('dungeon completion is idempotent, validated and all-or-nothing', async () => {
  const t = await boot();
  try {
    const potion = (await t.client.get('/items')).find((i) => i.Name === 'Healing Potion');
    for (const [uuid, name] of [['d-1', 'Kirito'], ['d-2', 'Asuna']]) {
      await t.client.post('/players', { uuid, username: name });
      const { token } = await t.client.post('/internal/transfer-token', { uuid, targetServer: 'dungeon' });
      await t.client.post('/internal/consume-transfer-token', { token });
    }

    const run = {
      idempotencyKey: 'run-0001-floor-1',
      floor: 1,
      dungeonId: 'kobold_sanctum',
      success: true,
      bossId: 'kobold_lord',
      lastAttackUuid: 'd-1',
      participants: [
        { uuid: 'd-1', col: 300, items: [{ itemId: potion.internalId, count: 3 }] },
        { uuid: 'd-2', col: 200 },
      ],
    };
    const first = await t.client.post('/internal/dungeon/complete', run);
    assert.equal(first.duplicate, false);
    assert.equal(first.firstClear, true);
    assert.equal((await t.client.get('/players/d-1')).currency, 300);

    const retry = await t.client.post('/internal/dungeon/complete', run);
    assert.equal(retry.duplicate, true);
    assert.equal((await t.client.get('/players/d-1')).currency, 300, 'a retry never pays twice');

    // Over the cap: rejected, and the OTHER participant must not be paid either.
    const greedy = { ...run, idempotencyKey: 'run-0002-greedy', participants: [{ uuid: 'd-2', col: 100 }, { uuid: 'd-1', col: 999_999 }] };
    assert.equal(await status(t.client.post('/internal/dungeon/complete', greedy)), 400);
    assert.equal((await t.client.get('/players/d-2')).currency, 200);

    // Failed run pays nothing but still consumes its key.
    const failed = { ...run, idempotencyKey: 'run-0003-failed', success: false };
    assert.equal((await t.client.post('/internal/dungeon/complete', failed)).success, false);
    assert.equal((await t.client.get('/players/d-1')).currency, 300);

    // A player still on the main node cannot be paid by the dungeon node.
    await t.client.post('/players', { uuid: 'm-1', username: 'Agil' });
    const sneaky = { ...run, idempotencyKey: 'run-0004-sneaky', participants: [{ uuid: 'm-1', col: 1 }], lastAttackUuid: undefined };
    assert.equal(await status(t.client.post('/internal/dungeon/complete', sneaky)), 409);

    assert.ok(t.db.listAudit().some((a) => a.action === 'dungeon.complete'));
  } finally {
    await t.close();
  }
});

test('first floor-boss clear unlocks the next floor, a second clear does not', async () => {
  const t = await boot();
  try {
    const a = await t.client.post('/bosses/clear', { floor: 1, bossId: 'floor_boss', party: ['x'] });
    assert.equal(a.firstClear, true);
    assert.equal(a.highestUnlockedFloor, 2);
    const b = await t.client.post('/bosses/clear', { floor: 1, bossId: 'floor_boss' });
    assert.equal(b.firstClear, false);
    assert.equal(b.highestUnlockedFloor, 2);
    assert.equal((await t.client.get('/bosses/clears?floor=1')).length, 2);
    assert.equal(await status(t.client.post('/bosses/clear', { floor: 101, bossId: 'floor_boss' })), 400);
  } finally {
    await t.close();
  }
});

test('server variables validate size, presence and protect Cardinal-managed keys', async () => {
  const t = await boot();
  try {
    assert.equal(await status(t.client.put('/server/vars/dualBladesHolderUuid', { value: 'x' })), 403);
    assert.equal(await status(t.client.put('/server/vars/big', { value: 'x'.repeat(20_000) })), 413);
    assert.equal(await status(t.client.put('/server/vars/missing', {})), 400);
    assert.deepEqual(await t.client.put('/server/vars/ok_key', { value: { a: [1, 2] } }), { key: 'ok_key', value: { a: [1, 2] } });
  } finally {
    await t.close();
  }
});

test('patching is all-or-nothing and currency changes are audited', async () => {
  const t = await boot();
  try {
    await t.client.post('/players', { uuid: 'pt-1', username: 'Agil', currency: 100 });
    assert.equal(await status(t.client.patch('/players/pt-1', { displayname: 'Changed', floor: 500 })), 400);
    assert.equal((await t.client.get('/players/pt-1')).displayname, 'Agil', 'nothing applied when one field is invalid');
    assert.equal(await status(t.client.patch('/players/pt-1', { currencyDelta: -101 })), 400);
    const ok = await t.client.patch('/players/pt-1', { currencyDelta: -40, floor: 7 });
    assert.equal(ok.currency, 60);
    assert.equal(ok.floor, 7);
    assert.ok((await t.client.get('/players/pt-1/audit')).some((a) => a.action === 'currency.set'));
  } finally {
    await t.close();
  }
});

test('client-supplied id / restoring flags cannot bypass the player cap', async () => {
  const db = openDatabase(':memory:');
  const cardinal = createCardinal({ db, secret: SECRET });
  cardinal.registry.maxPlayers = 1;
  cardinal.hydrate();
  const server = await new Promise((resolve) => { const s = cardinal.app.listen(0, '127.0.0.1', () => resolve(s)); });
  const client = createClient({ baseUrl: `http://127.0.0.1:${server.address().port}`, secret: SECRET });
  try {
    await client.post('/players', { uuid: 'cap-1', username: 'One' });
    assert.equal(await status(client.post('/players', { uuid: 'cap-2', username: 'Two', id: 55, restoring: true })), 409);
    assert.equal((await client.get('/players')).length, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
