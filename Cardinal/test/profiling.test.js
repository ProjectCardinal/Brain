'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createHistoricalProfiler } = require('../profiling');
const { createAdvancedProfiling, calculateLevelAdjustedBase } = require('../profiling-advanced');

const now = Date.UTC(2026, 0, 15, 12, 10, 0);
const hourStart = Date.UTC(2026, 0, 15, 10, 0, 0);
const clock = () => now;
function setup() {
  const sqlite = new DatabaseSync(':memory:');
  const profiler = createHistoricalProfiler(sqlite, undefined, clock);
  const advanced = createAdvancedProfiling(sqlite, profiler, clock, 'test-approval-secret');
  return { sqlite, profiler, advanced };
}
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
    let profiler = createHistoricalProfiler(sqlite, undefined, clock);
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


test('Brain validates encounter facts, attempt order, and owns hurdle classification', () => {
  const { sqlite, advanced } = setup();
  try {
    advanced.setHurdle({ mobId: 'gate_guard', gateId: 'floor_3_gate', requiredLevel: 20 }, 'test-node', 'test-approval-secret');
    const base = { eventType: 'combat.encounter', playerUuid: 'p1', mobId: 'gate_guard', floor: 3,
      context: 'farming', payload: { outcome: 'failure', playerLevel: 19, mobLevel: 22, attemptIndex: 1, partySize: 2, gearTier: 4, equippedWeaponId: 'weapon_1' } };
    advanced.recordEvents([{ ...base, eventId: 'hurdle-1', sourceNode: 'forged-node' }], 'authenticated-node');
    const stored = sqlite.prepare("SELECT source_node,payload_json FROM telemetry_events WHERE event_id='hurdle-1'").get();
    assert.equal(stored.source_node, 'authenticated-node');
    assert.deepEqual(JSON.parse(stored.payload_json).hurdleClassification, { isHurdle: true, gateId: 'floor_3_gate', requiredLevel: 20 });
    assert.throws(() => advanced.recordEvents([{ ...base, eventId: 'hurdle-2', payload: { ...base.payload, attemptIndex: 1 } }], 'authenticated-node'), /attemptIndex must be 2/);
    assert.throws(() => advanced.recordEvents([{ ...base, eventId: 'bad-facts', payload: { outcome: 'failure' } }], 'authenticated-node'), /Encounter requires integer/);
  } finally { sqlite.close(); }
});

test('level normalization has a hard 35 percent base floor', () => {
  const low = calculateLevelAdjustedBase(100, 1000, 1);
  const high = calculateLevelAdjustedBase(100, 1, 1000, 0);
  const geared = calculateLevelAdjustedBase(100, 20, 20, 100);
  assert.equal(low.value, 35);
  assert.equal(low.minimumValue, 35);
  assert.ok(high.value <= 250);
  assert.ok(high.value >= 35);
  assert.equal(geared.value, 35);
  assert.throws(() => calculateLevelAdjustedBase(100, 20, 20, 101), /Invalid base, levels, or gear tier/);
});

test('time series and deterministic Floor 100 sealing use observed eligible non-hurdle skills', () => {
  const { sqlite, advanced, profiler } = setup();
  try {
    profiler.upsertMobSkill({ skillId: 'skill_a', mobId: 'mob_a', version: 2, eligibleForFloor100: true, definition: { origin: 'immutable' } });
    advanced.setHurdle({ mobId: 'gate_mob', gateId: 'gate', requiredLevel: 10 }, 'test-node', 'test-approval-secret');
    const event = (eventId, mobId, skillId, outcome, attemptIndex) => ({
      eventId, eventType: 'combat.encounter', occurredAt: hourStart + attemptIndex * 1000,
      playerUuid: 'p_' + attemptIndex, floor: 99, mobId,
      payload: { outcome, playerLevel: 10, mobLevel: 10, attemptIndex: 1, partySize: 1, gearTier: 2, equippedWeaponId: null, skillIds: [skillId] },
    });
    advanced.recordEvents([event('skill-event-1','mob_a','skill_a','success',1)], 'node-a');
    advanced.recordEvents([event('skill-event-2','gate_mob','skill_a','success',2)], 'node-a');
    const series = advanced.getTimeSeries({ dimension: 'mob', id: 'mob_a', from: hourStart, to: hourStart + 3600000, intervalMs: 60000 });
    assert.equal(series.distinctPlayers, 1);
    const seal = advanced.sealFloor100Skills({ topN: 5, sealedAt: hourStart + 3600000 });
    assert.deepEqual(seal.selected, [{ skillId: 'skill_a', version: 2, usageCount: 1 }]);
    assert.equal(advanced.sealFloor100Skills({ topN: 1, sealedAt: hourStart + 7200000 }).alreadySealed, true);
  } finally { sqlite.close(); }
});


test('missed hourly windows are backfilled idempotently', () => {
  const { sqlite, profiler } = setup();
  try {
    profiler.recordEvent({ eventId: 'backfill-event', eventType: 'exploration.discovered', occurredAt: at(1000), playerUuid: 'p-backfill', floor: 2 });
    const first = profiler.backfillCompletedHours(now);
    assert.equal(first.created, 2);
    const second = profiler.backfillCompletedHours(now);
    assert.equal(second.created, 0);
    assert.equal(second.skipped, 2);
    assert.equal(profiler.listSnapshots({ limit: 10 }).length, 2);
  } finally { sqlite.close(); }
});

test('hurdle struggle is level matched and reports confidence and distinct-player sample', () => {
  const { sqlite, advanced } = setup();
  try {
    advanced.setHurdle({ mobId: 'level_gate', gateId: 'floor_20_gate', requiredLevel: 20 }, 'test-node', 'test-approval-secret');
    const events = ['p-a', 'p-b'].map((playerUuid, i) => ({
      eventId: 'struggle-' + i, eventType: 'combat.encounter', occurredAt: at(1000 + i * 1000),
      playerUuid, floor: 20, mobId: 'level_gate',
      payload: { outcome: 'failure', playerLevel: 20, mobLevel: 20, attemptIndex: 1, partySize: 1, gearTier: 3, equippedWeaponId: 'sword_a' },
    }));
    advanced.recordEvents(events, 'main-node');
    const [profile] = advanced.getStruggleProfiles({ from: hourStart, to: hourStart + 3600000, minDistinctPlayers: 2 });
    assert.equal(profile.sampleSize, 2);
    assert.equal(profile.levelMatchedSampleSize, 2);
    assert.equal(profile.levelMatchedFailureRate, 1);
    assert.equal(profile.hurdleBuffCandidateEligible, true);
    assert.equal(profile.confidence.level, 0.95);
  } finally { sqlite.close(); }
});

test('adjustment proposals require evidence and approval plus kill switch; they never mutate gameplay', () => {
  const { sqlite, advanced } = setup();
  try {
    const events = Array.from({ length: 30 }, (_, i) => ({
      eventId: 'proposal-' + i, eventType: 'combat.encounter',
      occurredAt: now - 8 * 86400000 + i * 6 * 3600000, playerUuid: 'proposal-player-' + i,
      floor: 5, mobId: 'proposal_mob',
      payload: { outcome: 'failure', playerLevel: 10, mobLevel: 10, attemptIndex: 1, partySize: 1, gearTier: 1, equippedWeaponId: null },
    }));
    advanced.recordEvents(events, 'main-node');
    const proposal = advanced.createAdjustmentProposal({
      dimension: 'mob', targetId: 'proposal_mob', from: now - 9 * 86400000, to: now,
      minDistinctPlayers: 30, minDays: 7, maxStepPct: 5, decayPerDay: 0.1, cooldownHours: 24,
    }, 'admin-node');
    assert.equal(proposal.status, 'proposed');
    assert.ok(proposal.series.seriesId);
    assert.ok(proposal.auditId > 0);
    assert.throws(() => advanced.applyApprovedProposal(proposal.proposalId), /Explicit approval/);
    advanced.approveAdjustmentProposal(proposal.proposalId, 'admin-node', 'test-approval-secret');
    assert.throws(() => advanced.applyApprovedProposal(proposal.proposalId), /kill switch is disabled/);
    advanced.setAdaptiveBalancingEnabled(true, 'admin-node', 'test-approval-secret');
    assert.equal(advanced.applyApprovedProposal(proposal.proposalId).status, 'approved_not_applied');
  } finally { sqlite.close(); }
});


test('encounter facts reject unknown outcomes', () => {
  const { sqlite, advanced } = setup();
  try {
    assert.throws(() => advanced.recordEvents([{
      eventId: 'bad-outcome', eventType: 'combat.encounter', playerUuid: 'p-outcome', mobId: 'mob_outcome',
      payload: { outcome: 'maybe', playerLevel: 10, mobLevel: 10, attemptIndex: 1, partySize: 1, gearTier: 0, equippedWeaponId: null },
    }], 'main-node'), /outcome must be success or failure/);
  } finally { sqlite.close(); }
});

test('temporary Mythic plugin existence checks report unverified', () => {
  const checks = require('../plugin-checks');
  assert.equal(checks.checkMythicMobExists('mob_id'), 'unverified');
  assert.equal(checks.checkMythicCrucibleItemExists('item_id'), 'unverified');
  assert.equal(checks.checkMythicDungeonExists('dungeon_id'), 'unverified');
});
