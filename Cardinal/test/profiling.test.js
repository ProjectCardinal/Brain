'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createHistoricalProfiler } = require('../profiling');

function setup() {
  const sqlite = new DatabaseSync(':memory:');
  const profiler = createHistoricalProfiler(sqlite);
  return { sqlite, profiler };
}

const now = Date.now();
const hourStart = Math.floor(now / 3_600_000) * 3_600_000 - 3_600_000;
const at = (offset) => hourStart + offset;

test('records events idempotently and rejects invalid event payloads', () => {
  const { sqlite, profiler } = setup();
  try {
    const event = { eventId: 'event-1', eventType: 'item.used', occurredAt: at(1000), playerUuid: 'player-a', floor: 4, itemId: 'healing_potion', payload: { quantity: 2, itemClass: 'consumable' } };
    assert.deepEqual(profiler.recordEvent(event), { accepted: true, duplicate: false, eventId: 'event-1' });
    assert.deepEqual(profiler.recordEvent(event), { accepted: false, duplicate: true, eventId: 'event-1' });
    assert.throws(() => profiler.recordEvent({ ...event, payload: { quantity: 99, itemClass: 'consumable' } }), /reused with different event data/);
    assert.equal(profiler.listEvents({ from: hourStart, to: hourStart + 3_600_000 }).length, 1);
    assert.throws(() => profiler.recordEvent({ eventType: 'unknown.event' }), /Unsupported eventType/);
    assert.throws(() => profiler.recordEvent({ eventType: 'item.used', payload: [] }), /payload must be an object/);
    assert.throws(() => profiler.recordEvent({ eventType: 'item.used', itemId: 'sword', payload: { itemClass: 'weapon' } }), /supported non-weapon itemClass/);
  } finally { sqlite.close(); }
});

test('validates an entire event batch before inserting any event', () => {
  const { sqlite, profiler } = setup();
  try {
    assert.throws(() => profiler.recordEvents([
      { eventId: 'valid-1', eventType: 'item.used', itemId: 'potion', payload: { itemClass: 'consumable' } },
      { eventId: 'invalid-2', eventType: 'bad.type' },
    ]), /Unsupported eventType/);
    assert.equal(profiler.listEvents().length, 0);
  } finally { sqlite.close(); }
});

test('hourly snapshots separate mandatory hurdle volume from optional encounters', () => {
  const { sqlite, profiler } = setup();
  try {
    profiler.recordEvents([
      { eventId: 'm1', eventType: 'combat.encounter', occurredAt: at(1000), playerUuid: 'p1', floor: 1, mobId: 'slime', context: 'mandatory_progression', payload: { outcome: 'success', durationMs: 1000 } },
      { eventId: 'm2', eventType: 'combat.encounter', occurredAt: at(2000), playerUuid: 'p2', floor: 1, mobId: 'slime', context: 'mandatory_progression', payload: { outcome: 'failure', durationMs: 2000 } },
      { eventId: 'o1', eventType: 'combat.encounter', occurredAt: at(3000), playerUuid: 'p1', floor: 1, mobId: 'slime', context: 'optional_progression', payload: { outcome: 'success', durationMs: 500 } },
      { eventId: 'd1', eventType: 'combat.death', occurredAt: at(4000), playerUuid: 'p2', floor: 1, mobId: 'slime', context: 'mandatory_progression', payload: { cause: 'slime' } },
    ]);
    const { created, snapshot } = profiler.createSnapshot({ windowStart: hourStart, windowEnd: hourStart + 3_600_000, generatedAt: now });
    assert.equal(created, true);
    assert.equal(snapshot.metrics.eventCount, 4);
    assert.equal(snapshot.metrics.floors['1'].mandatoryEncounters, 2);
    assert.equal(snapshot.metrics.floors['1'].optionalEncounters, 1);
    const mandatory = snapshot.metrics.mobs.find((m) => m.context === 'mandatory_progression');
    assert.equal(mandatory.encounters, 2);
    assert.equal(mandatory.failures, 1);
    assert.equal(mandatory.distinctPlayers, 2);
    const repeated = profiler.createSnapshot({ windowStart: hourStart, windowEnd: hourStart + 3_600_000, generatedAt: now });
    assert.equal(repeated.created, false);
    assert.equal(repeated.snapshot.snapshotId, snapshot.snapshotId);
  } finally { sqlite.close(); }
});

test('profiles item use, dungeon outcomes, and paired floor active time', () => {
  const { sqlite, profiler } = setup();
  try {
    profiler.recordEvents([
      { eventId: 'enter', eventType: 'floor.entered', occurredAt: at(1000), playerUuid: 'p1', floor: 7 },
      { eventId: 'use', eventType: 'item.used', occurredAt: at(2000), playerUuid: 'p1', floor: 7, itemId: 'potion', payload: { quantity: 3, itemClass: 'consumable' } },
      { eventId: 'start', eventType: 'dungeon.started', occurredAt: at(3000), playerUuid: 'p1', floor: 7, dungeonId: 'labyrinth' },
      { eventId: 'done', eventType: 'dungeon.completed', occurredAt: at(8000), playerUuid: 'p1', floor: 7, dungeonId: 'labyrinth', payload: { durationMs: 5000 } },
      { eventId: 'exit', eventType: 'floor.exited', occurredAt: at(9000), playerUuid: 'p1', floor: 7 },
    ]);
    const snapshot = profiler.createSnapshot({ windowStart: hourStart, windowEnd: hourStart + 3_600_000, generatedAt: now }).snapshot;
    assert.equal(snapshot.metrics.items[0].uses, 3);
    assert.equal(snapshot.metrics.dungeons[0].completions, 1);
    assert.equal(snapshot.metrics.dungeons[0].averageCompletionMs, 5000);
    assert.equal(snapshot.metrics.floors['7'].activeTimeMs, 8000);
    const player = snapshot.metrics.players.find((p) => p.playerUuid === 'p1');
    assert.equal(player.nonWeaponItemUses, 3);
    assert.equal(player.dungeonCompletions, 1);
    assert.equal(player.floorTimeMs['7'], 8000);
  } finally { sqlite.close(); }
});

test('mob and skill definitions are versioned and Floor 100 eligibility is explicit', () => {
  const { sqlite, profiler } = setup();
  try {
    profiler.upsertMobDefinition({ mobId: 'mob_alpha', floor: 12, version: 2, definition: { health: 100, source: 'test' } });
    assert.deepEqual(profiler.getMobDefinition('mob_alpha').definition, { health: 100, source: 'test' });
    profiler.upsertMobDefinition({ mobId: 'mob_alpha', floor: 12, version: 3, definition: { health: 120, source: 'test' } });
    assert.equal(profiler.getMobDefinition('mob_alpha').version, 3);
    assert.equal(profiler.getMobDefinition('mob_alpha', 2).definition.health, 100);
    assert.throws(() => profiler.upsertMobDefinition({ mobId: 'mob_alpha', floor: 12, version: 2, definition: { health: 999 } }), /immutable/);
    profiler.upsertMobSkill({ skillId: 'skill_alpha', mobId: 'mob_alpha', version: 3, eligibleForFloor100: true, definition: { behaviourRef: 'placeholder' } });
    const skills = profiler.listMobSkills({ eligibleForFloor100: true });
    assert.equal(skills.length, 1);
    assert.equal(skills[0].version, 3);
    assert.equal(skills[0].eligibleForFloor100, true);
  } finally { sqlite.close(); }
});

test('previous completed hour uses UTC hour boundaries and snapshot is persistent', () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    let profiler = createHistoricalProfiler(sqlite);
    const currentHour = Math.floor(now / 3_600_000) * 3_600_000;
    const result = profiler.createPreviousCompletedHour(now);
    assert.equal(result.snapshot.windowStart, currentHour - 3_600_000);
    assert.equal(result.snapshot.windowEnd, currentHour);
    profiler = createHistoricalProfiler(sqlite); // re-open module over same DB connection
    assert.equal(profiler.listSnapshots().length, 1);
  } finally { sqlite.close(); }
});


test('floor active time includes sessions that cross an hourly boundary', () => {
  const { sqlite, profiler } = setup();
  try {
    profiler.recordEvents([
      { eventId: 'cross-enter', eventType: 'floor.entered', occurredAt: hourStart - 30 * 60_000, playerUuid: 'p-cross', floor: 9 },
      { eventId: 'cross-exit', eventType: 'floor.exited', occurredAt: hourStart + 30 * 60_000, playerUuid: 'p-cross', floor: 9 },
    ]);
    const snapshot = profiler.createSnapshot({ windowStart: hourStart, windowEnd: hourStart + 3_600_000, generatedAt: now }).snapshot;
    assert.equal(snapshot.metrics.floors['9'].activeTimeMs, 30 * 60_000);
    assert.equal(snapshot.metrics.players.find((p) => p.playerUuid === 'p-cross').floorTimeMs['9'], 30 * 60_000);
  } finally { sqlite.close(); }
});

test('telemetry and snapshots survive closing and reopening a file-backed database', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-profiling-'));
  const dbPath = path.join(dir, 'cardinal.sqlite');
  try {
    let sqlite = new DatabaseSync(dbPath);
    let profiler = createHistoricalProfiler(sqlite);
    profiler.recordEvent({ eventId: 'persistent-event', eventType: 'combat.encounter', occurredAt: at(1000), playerUuid: 'persisted-player', floor: 3, mobId: 'mob_persist', payload: { outcome: 'success' } });
    const snapshot = profiler.createSnapshot({ windowStart: hourStart, windowEnd: hourStart + 3_600_000, generatedAt: now }).snapshot;
    sqlite.close();

    sqlite = new DatabaseSync(dbPath);
    profiler = createHistoricalProfiler(sqlite);
    assert.equal(profiler.listEvents({ from: hourStart, to: hourStart + 3_600_000 })[0].eventId, 'persistent-event');
    assert.equal(profiler.getSnapshot(snapshot.snapshotId).metrics.mobs[0].mobId, 'mob_persist');
    sqlite.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('temporary Mythic plugin existence checks are permissive placeholders', () => {
  const checks = require('../plugin-checks');
  assert.equal(checks.checkMythicMobExists('mob_id'), true);
  assert.equal(checks.checkMythicCrucibleItemExists('item_id'), true);
  assert.equal(checks.checkMythicDungeonExists('dungeon_id'), true);
});
