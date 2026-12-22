'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const { Item, findItem, resetItems, enumerateDestroyedItems } = require('../game');
const { Player } = require('../player');
const { PlayerRegistry } = require('../server');
const { openDatabase, SCHEMA_VERSION } = require('../db');
const { parseBool, clamp, randInt, tile } = require('../util');
const { sign, createVerifier } = require('../auth');
const { validateSkillTree, SKILL_TREE, applyStruggleXp } = require('../skills');

const SECRET = 'unit-test-secret-unit-test-secret';
const fakeReq = (headers = {}, addr = '127.0.0.1') => ({ headers, socket: { remoteAddress: addr } });

test('parseBool: the string "false" is false (the process.env footgun)', () => {
  assert.equal(parseBool('false'), false);
  assert.equal(parseBool('0'), false);
  assert.equal(parseBool('true'), true);
  assert.equal(parseBool('1'), true);
  assert.equal(parseBool(undefined, true), true);
  assert.equal(parseBool('banana', false), false);
});

test('util helpers: clamp, tile, randInt with seed', () => {
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(tile(11), '11th');
  assert.equal(tile(22), '22nd');
  assert.equal(randInt(1, 6, 0), 1);
  assert.equal(randInt(1, 6, 0.999), 6);
  assert.equal(randInt(1, 6, () => 0.5), 4);
});

test('auth: valid signature passes once, replay and tampering fail', () => {
  const verify = createVerifier({ secret: SECRET });
  const ts = String(Date.now());
  const body = '{"data":{"x":1}}';
  const headers = { 'x-cardinal-node': 'main', 'x-cardinal-timestamp': ts, 'x-cardinal-signature': sign(SECRET, ts, body, 'main') };
  assert.equal(verify(fakeReq(headers), body), true);
  assert.equal(verify(fakeReq(headers), body), false, 'replayed request must fail');
  const forgedNode = { ...headers, 'x-cardinal-node': 'dungeon' };
  assert.equal(verify(fakeReq(forgedNode), body), false, 'node identity must be covered by the signature');

  const ts2 = String(Date.now() + 1);
  const h2 = { 'x-cardinal-node': 'main', 'x-cardinal-timestamp': ts2, 'x-cardinal-signature': sign(SECRET, ts2, body, 'main') };
  assert.equal(verify(fakeReq(h2), body + ' '), false, 'tampered body must fail');
});

test('auth: stale timestamps, missing headers and dev mode on non-loopback', () => {
  const verify = createVerifier({ secret: SECRET, dev: true });
  const old = String(Date.now() - 120_000);
  assert.equal(verify(fakeReq({ 'x-cardinal-node': 'main', 'x-cardinal-timestamp': old, 'x-cardinal-signature': sign(SECRET, old, '', 'main') }, '10.0.0.5'), ''), false);
  assert.equal(verify(fakeReq({}, '10.0.0.5'), ''), false, 'dev bypass must not apply to remote callers');
  assert.equal(verify(fakeReq({}, '127.0.0.1'), ''), true, 'dev bypass applies to loopback only');
  assert.equal(createVerifier({ secret: '' })(fakeReq({}, '8.8.8.8'), ''), false, 'no secret: loopback only');
});

test('skill tree validates and detects cycles / unknown prerequisites', () => {
  assert.equal(validateSkillTree(SKILL_TREE), true);
  assert.throws(
    () => validateSkillTree([{ id: 'a', requires: ['b'] }, { id: 'b', requires: ['a'] }]),
    /cycle/i,
  );
  assert.throws(() => validateSkillTree([{ id: 'a', requires: ['ghost'] }]), /unknown skill/i);
  assert.throws(() => validateSkillTree([{ id: 'a', requires: [] }, { id: 'a', requires: [] }]), /duplicate/i);
});

test('struggle xp levels the skill and caps at max level', () => {
  const s = { level: 0, xp: 0 };
  applyStruggleXp(s, 100); // 200 xp => 2 levels
  assert.deepEqual(s, { level: 2, xp: 0 });
  const maxed = applyStruggleXp({ level: 99, xp: 99 }, 25);
  assert.equal(maxed.level, 100);
  assert.equal(maxed.xp, 0);
});

test('items validate crucible ids and tags; collisions carry HTTP 409', () => {
  resetItems();
  const a = new Item({ itemname: 'Anneal Blade', maxcount: 1, crucibleId: 'sao_anneal_blade', tags: ['sword', 'Sword', 'one-handed'] });
  assert.deepEqual([...a.tags], ['sword', 'one-handed']);
  assert.equal(findItem(a.internalId).CrucibleId, 'sao_anneal_blade');
  assert.throws(() => new Item({ crucibleId: 'bad id with spaces' }), /crucibleId/);
  assert.throws(() => new Item({ tags: ['UPPER CASE!'] }), /Invalid tag/);
  assert.throws(() => new Item({ internalId: a.internalId }), (err) => err.status === 409);
  assert.throws(() => new Item({ maxcount: 100 }), /between 1 and 64/);
});

test('restoring a player keeps its id and bypasses the cap; new players still obey it', () => {
  resetItems();
  const reg = new PlayerRegistry(1);
  const a = new Player({ id: 7, restoring: true, uuid: 'r-1', username: 'Restored', registry: reg });
  new Player({ id: 9, restoring: true, uuid: 'r-2', username: 'Restored2', registry: reg });
  assert.equal(a.id, 7);
  assert.equal(reg.getRegisteredCount(), 2);
  assert.throws(() => new Player({ uuid: 'new', username: 'Nope', registry: reg }), /limit reached/);
  const next = new PlayerRegistry(5);
  new Player({ id: 3, restoring: true, uuid: 'x', username: 'X', registry: next });
  assert.equal(new Player({ uuid: 'y', username: 'Y', registry: next }).id, 4, 'ids continue after the highest restored id');
});

test('paralysis struggle rejects garbage instead of poisoning the counter with NaN', () => {
  const reg = new PlayerRegistry(2);
  const p = new Player({ uuid: 'p-1', username: 'Klein', registry: reg });
  p.setState('PARALYZED');
  assert.throws(() => p.registerParalysisStruggle('lots'), /positive integer/);
  assert.throws(() => p.registerParalysisStruggle(0), /positive integer/);
  const r = p.registerParalysisStruggle(25);
  assert.equal(r.cleared, false);
  assert.equal(p.paralysisPresses, 25);
});

test('db: savePlayer survives a player holding an item that no longer exists, and eradicate strips inventories', () => {
  resetItems();
  const db = openDatabase(':memory:');
  try {
    const sword = new Item({ itemname: 'Doomed Sword', maxcount: 1, unique: true });
    db.upsertItem(sword);
    const reg = new PlayerRegistry(5);
    const p = new Player({ uuid: 'db-1', username: 'Asuna', registry: reg });
    p.addItem(sword, 1);
    db.savePlayer(p);
    assert.equal(db.loadPlayers()[0].inventory.length, 1);

    sword.destroy('test');
    db.upsertItem(findItem(sword.internalId));
    assert.deepEqual(enumerateDestroyedItems(), [sword.internalId]);
    db.eradicateItems([sword.internalId]);
    assert.equal(db.loadPlayers()[0].inventory.length, 0, 'inventory rows must be removed with the item');

    // In-memory inventory still points at the removed item: saving must not throw (old behaviour: FK crash).
    const res = db.savePlayer(p);
    assert.deepEqual(res.droppedItemIds, [sword.internalId]);
  } finally {
    db.close();
  }
});

test('db: a failing save rolls back completely (no half-written player)', () => {
  resetItems();
  const db = openDatabase(':memory:');
  try {
    const reg = new PlayerRegistry(5);
    const p = new Player({ uuid: 'tx-1', username: 'Lisbeth', currency: 500, registry: reg });
    db.savePlayer(p);
    p.currency = 900;
    p.skills.set('broken', { level: 'not-a-number-xyz', xp: {} }); // node:sqlite rejects objects as bind values
    assert.throws(() => db.savePlayer(p));
    assert.equal(db.loadPlayers()[0].currency, 500, 'currency must still be the old value after the rollback');
  } finally {
    db.close();
  }
});

test('db: reward claims are single-use; boss clears flag the first clear; audit log round-trips', () => {
  const db = openDatabase(':memory:');
  try {
    assert.equal(db.claimReward('dungeon:abc12345', { a: 1 }), true);
    assert.equal(db.claimReward('dungeon:abc12345', { a: 1 }), false);

    assert.equal(db.recordBossClear({ floor: 1, bossId: 'floor_boss', lastAttackUuid: 'u1', party: ['u1', 'u2'] }).firstClear, true);
    assert.equal(db.recordBossClear({ floor: 1, bossId: 'floor_boss' }).firstClear, false);
    assert.equal(db.listBossClears({ floor: 1 }).length, 2);
    assert.equal(db.listBossClears({ floor: 2 }).length, 0);

    db.logAudit({ playerUuid: 'u1', action: 'test', detail: { n: 1 }, source: 'unit' });
    db.logAudit({ playerUuid: 'u2', action: 'test2' });
    assert.equal(db.listAudit({ playerUuid: 'u1' }).length, 1);
    assert.equal(db.listAudit().length, 2);
    assert.deepEqual(db.listAudit({ playerUuid: 'u1' })[0].detail, { n: 1 });
  } finally {
    db.close();
  }
});

test('db: legacy (pre-migration) databases upgrade in place without data loss', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-legacy-'));
  const file = path.join(tmp, 'legacy.sqlite');
  try {
    const legacy = new DatabaseSync(file);
    legacy.exec(`
      CREATE TABLE items (internal_id INTEGER PRIMARY KEY, name TEXT NOT NULL, stack_size INTEGER NOT NULL CHECK (stack_size BETWEEN 1 AND 64),
        is_unique INTEGER NOT NULL DEFAULT 0, category TEXT NOT NULL DEFAULT 'General', destroyed INTEGER NOT NULL DEFAULT 0, reason TEXT, updated_at INTEGER NOT NULL);
      INSERT INTO items VALUES (5, 'Old Sword', 1, 1, '1H Sword', 0, NULL, 1);
    `);
    legacy.close();

    const db = openDatabase(file);
    try {
      const rows = db.loadItems();
      assert.equal(rows.length, 1);
      assert.equal(rows[0].name, 'Old Sword');
      assert.equal(rows[0].crucible_id, null);
      assert.deepEqual(rows[0].tags, []);
      assert.equal(db.schemaVersion, SCHEMA_VERSION);
    } finally {
      db.close();
    }
    // Re-opening must be a no-op (migrations are versioned and idempotent).
    openDatabase(file).close();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('db: expireTransferToken kills a live token, peek reports consumption', () => {
  const db = openDatabase(':memory:');
  try {
    db.createTransferToken('tok-live', 'u-1', 'dungeon', 60_000);
    assert.equal(db.peekTransferToken('tok-live').consumed, false);
    assert.deepEqual(db.expireTransferToken('tok-live'), { ok: true });
    assert.equal(db.consumeTransferToken('tok-live').reason, 'EXPIRED');
    assert.equal(db.expireTransferToken('nope').reason, 'NOT_FOUND');
    assert.equal(db.peekTransferToken('nope'), null);
  } finally {
    db.close();
  }
});
