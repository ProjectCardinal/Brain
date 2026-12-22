'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Item, getAuthorityClass, findItem } = require('../game');
const { Player } = require('../player');
const { PlayerRegistry } = require('../server');
const { calculateAntiParalysisRequirement } = require('../skills');

test('authority hierarchy boundaries have no overlap', () => {
  assert.equal(getAuthorityClass(-1), 'UNKNOWN');
  assert.equal(getAuthorityClass(0), 'Peasant');
  assert.equal(getAuthorityClass(5), 'Peasant');
  assert.equal(getAuthorityClass(6), 'Admin');
  assert.equal(getAuthorityClass(10), 'Admin');
  assert.equal(getAuthorityClass(11), 'UNKNOWN');
  assert.equal(getAuthorityClass(999), 'System');
});

test('unique item prevents stacking > 1 and destroy keeps safe tombstone', () => {
  const reg = new PlayerRegistry(5);
  const p = new Player({ username: 'Kirito', authority: 10, registry: reg });
  const sabier = new Item({ itemname: 'Sabier', maxcount: 1, unique: true });

  assert.throws(() => p.addItem(sabier, 5), /cannot exceed quantity 1/i);
  p.addItem(sabier, 1);
  sabier.destroy('Test cleanup');
  assert.equal(findItem(sabier.internalId).Destroyed, true);
  assert.equal(p.getInventory().Sabier.destroyed, true);
  assert.equal(reg.getRegisteredCount(), 1);
});

test('anti-paralysis mastery reduces required Spacebar presses', () => {
  assert.equal(calculateAntiParalysisRequirement(0), 800);
  assert.ok(calculateAntiParalysisRequirement(50) < 300);
});

test('node:sqlite persists items, players, inventory, and atomic single-use transfer tokens', () => {
  const { openDatabase } = require('../db');
  const db = openDatabase(':memory:');
  try {
    const item = new Item({ itemname: 'Dark Repulser', maxcount: 1, unique: true, category: '1H Sword' });
    db.upsertItem(item);

    const reg = new PlayerRegistry(5);
    const p = new Player({ uuid: 'mc-sql-1', username: 'Asuna', currency: 1200, floor: 74, registry: reg });
    p.addItem(item, 1);
    db.savePlayer(p, 'main');

    const loaded = db.loadPlayers();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].username, 'Asuna');
    assert.equal(loaded[0].inventory[0].quantity, 1);

    db.createTransferToken('tok-1', 'mc-sql-1', 'dungeon', 5000);
    const first = db.consumeTransferToken('tok-1');
    const second = db.consumeTransferToken('tok-1');
    assert.equal(first.ok, true);
    assert.equal(first.targetServer, 'dungeon');
    assert.equal(second.ok, false);
    assert.equal(second.reason, 'ALREADY_CONSUMED');
  } finally {
    db.close();
  }
});

test('inventory slot capacity cap and rolling reaction median work accurately', () => {
  const reg = new PlayerRegistry(5);
  const p = new Player({ uuid: 'mc-cap-1', username: 'Klein', maxSlots: 2, registry: reg });
  const potion = new Item({ itemname: 'Test Potion', maxcount: 10, unique: false });

  p.addItem(potion, 20); // 2 slots
  assert.equal(p.getUsedSlots(), 2);
  assert.throws(() => p.addItem(potion, 1), /capacity exceeded/i);
  assert.equal(p.removeItem(potion.internalId, 10), true);
  assert.equal(p.getUsedSlots(), 1);

  [240, 180, 210, 195, 220].forEach((ms) => p.recordReaction(ms));
  assert.equal(p.getMedianReactionMs(), 210);
});

test('node:sqlite backup creates snapshot and rotates oldest files', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { openDatabase } = require('../db');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-bak-'));
  const dbPath = path.join(tmpDir, 'cardinal.sqlite');
  const backupDir = path.join(tmpDir, 'backups');
  const db = openDatabase(dbPath);
  try {
    db.setServerVar('highestUnlockedFloor', 50);
    fs.mkdirSync(backupDir, { recursive: true });
    // Seed 2 older fake backups to verify rotation keeps only 2 total
    fs.writeFileSync(path.join(backupDir, 'cardinal-2020-01-01T00-00-00-000Z.sqlite'), '');
    fs.writeFileSync(path.join(backupDir, 'cardinal-2020-01-02T00-00-00-000Z.sqlite'), '');

    const res = db.backup(backupDir, 2);
    assert.equal(res.kept, 2);
    assert.equal(res.removed.length, 1);
    assert.equal(fs.existsSync(res.file), true);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
