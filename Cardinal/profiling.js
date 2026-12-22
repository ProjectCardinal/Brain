'use strict';

/**
 * Permanent historical world profiling for Cardinal.
 *
 * This module deliberately does not perform balancing. It stores validated source events,
 * immutable mob/skill definitions, and reproducible hourly snapshots even when adaptive
 * balancing is disabled. It uses the same node:sqlite DatabaseSync connection as Brain.
 */

const { randomUUID } = require('node:crypto');

const EVENT_TYPES = new Set([
  'combat.encounter', 'combat.death', 'combat.skill_used', 'item.used',
  'floor.entered', 'floor.exited', 'floor.progress', 'dungeon.started',
  'dungeon.completed', 'dungeon.failed', 'player.session_started',
  'player.session_ended', 'economy.transaction', 'exploration.discovered',
]);
const ITEM_CLASSES = new Set(['consumable', 'food', 'crafting_material', 'quest', 'cosmetic', 'utility']);
const ENCOUNTER_CONTEXTS = new Set([
  'mandatory_progression', 'optional_progression', 'farming', 'exploration',
  'dungeon', 'boss', 'tutorial', 'challenge', 'unknown',
]);
const ID_RE = /^[A-Za-z0-9_.:-]{1,96}$/;
const MAX_EVENT_BYTES = 32 * 1024;
const MAX_BATCH_SIZE = 250;
const SNAPSHOT_SCHEMA_VERSION = 1;
const SNAPSHOT_LATE_EVENT_GRACE_MS = 5 * 60_000;

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
}

function assertId(value, label) {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new TypeError(`${label} must be 1-96 characters using letters, digits, _, ., :, or -.`);
  }
  return value;
}

function safeJson(value, label, maxBytes = MAX_EVENT_BYTES) {
  let json;
  try { json = JSON.stringify(value); } catch { throw new TypeError(`${label} must be JSON serialisable.`); }
  if (json === undefined) throw new TypeError(`${label} must be JSON serialisable.`);
  if (Buffer.byteLength(json, 'utf8') > maxBytes) throw new RangeError(`${label} exceeds ${maxBytes} bytes.`);
  return json;
}

function normalizeEvent(input, now = clock()) {
  assertObject(input, 'event');
  if (!EVENT_TYPES.has(input.eventType)) throw new TypeError(`Unsupported eventType: ${String(input.eventType)}.`);
  const occurredAt = input.occurredAt === undefined ? now : Number(input.occurredAt);
  if (!Number.isSafeInteger(occurredAt) || occurredAt < 0 || occurredAt > now + 5 * 60_000) {
    throw new RangeError('occurredAt must be a valid millisecond timestamp no more than five minutes in the future.');
  }
  const floor = input.floor === undefined || input.floor === null ? null : Number(input.floor);
  if (floor !== null && (!Number.isInteger(floor) || floor < 1 || floor > 100)) {
    throw new RangeError('floor must be an integer between 1 and 100.');
  }
  const playerUuid = input.playerUuid == null ? null : String(input.playerUuid);
  if (playerUuid !== null && (playerUuid.length < 1 || playerUuid.length > 128)) throw new RangeError('playerUuid must be 1-128 characters.');
  const mobId = input.mobId == null ? null : assertId(input.mobId, 'mobId');
  const itemId = input.itemId == null ? null : assertId(String(input.itemId), 'itemId');
  const dungeonId = input.dungeonId == null ? null : assertId(input.dungeonId, 'dungeonId');
  const encounterId = input.encounterId == null ? null : assertId(input.encounterId, 'encounterId');
  const context = input.context == null ? 'unknown' : String(input.context);
  if (!ENCOUNTER_CONTEXTS.has(context)) throw new TypeError(`Unsupported encounter context: ${context}.`);
  const payload = input.payload === undefined ? {} : input.payload;
  assertObject(payload, 'payload');
  if (input.eventType === 'item.used' && !ITEM_CLASSES.has(String(payload.itemClass || ''))) {
    throw new TypeError(`item.used requires a supported non-weapon itemClass: ${[...ITEM_CLASSES].join(', ')}.`);
  }
  const payloadJson = safeJson(payload, 'payload');
  const sourceNode = String(input.sourceNode || 'unknown').slice(0, 32);
  const eventId = input.eventId == null ? randomUUID() : assertId(String(input.eventId), 'eventId');
  return { eventId, occurredAt, eventType: input.eventType, playerUuid, floor, mobId, itemId, dungeonId, encounterId, context, sourceNode, payloadJson };
}

function emptyFloor() {
  return { events: 0, distinctPlayers: 0, encounterCount: 0, successes: 0, failures: 0, deaths: 0, mandatoryEncounters: 0, optionalEncounters: 0, activeTimeMs: 0 };
}

function createHistoricalProfiler(sqlite, transaction = (fn) => fn(), clock = () => Date.now()) {
  if (!sqlite || typeof sqlite.exec !== 'function' || typeof sqlite.prepare !== 'function') {
    throw new TypeError('createHistoricalProfiler requires a node:sqlite DatabaseSync connection.');
  }

  transaction(() => sqlite.exec(`
    CREATE TABLE IF NOT EXISTS telemetry_events (
      event_id TEXT PRIMARY KEY,
      occurred_at INTEGER NOT NULL,
      received_at INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      player_uuid TEXT,
      floor INTEGER,
      mob_id TEXT,
      item_id TEXT,
      dungeon_id TEXT,
      encounter_id TEXT,
      encounter_context TEXT NOT NULL DEFAULT 'unknown',
      source_node TEXT NOT NULL DEFAULT 'unknown',
      payload_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_telemetry_time ON telemetry_events(occurred_at, event_type);
    CREATE INDEX IF NOT EXISTS idx_telemetry_player_time ON telemetry_events(player_uuid, occurred_at);
    CREATE INDEX IF NOT EXISTS idx_telemetry_floor_time ON telemetry_events(floor, occurred_at);
    CREATE INDEX IF NOT EXISTS idx_telemetry_mob_time ON telemetry_events(mob_id, occurred_at);
    CREATE INDEX IF NOT EXISTS idx_telemetry_dungeon_time ON telemetry_events(dungeon_id, occurred_at);

    CREATE TABLE IF NOT EXISTS mob_definitions (
      mob_id TEXT NOT NULL,
      floor INTEGER,
      version INTEGER NOT NULL,
      definition_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(mob_id, version)
    );
    CREATE TABLE IF NOT EXISTS mob_skill_definitions (
      skill_id TEXT NOT NULL,
      mob_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      eligible_floor100 INTEGER NOT NULL DEFAULT 0,
      definition_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(skill_id, version)
    );
    CREATE INDEX IF NOT EXISTS idx_mob_skills_origin ON mob_skill_definitions(mob_id, skill_id);

    CREATE TABLE IF NOT EXISTS profiling_snapshots (
      snapshot_id TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      window_end INTEGER NOT NULL,
      generated_at INTEGER NOT NULL,
      schema_version INTEGER NOT NULL,
      metrics_json TEXT NOT NULL,
      UNIQUE(window_start, window_end)
    );
    CREATE INDEX IF NOT EXISTS idx_profiling_snapshots_window ON profiling_snapshots(window_start DESC);
    CREATE TABLE IF NOT EXISTS floor_sessions(session_id INTEGER PRIMARY KEY AUTOINCREMENT,player_uuid TEXT NOT NULL,floor INTEGER NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER,UNIQUE(player_uuid,floor,started_at));
    CREATE INDEX IF NOT EXISTS idx_floor_sessions_window ON floor_sessions(started_at,ended_at,floor);
    CREATE TABLE IF NOT EXISTS profiling_meta(meta_key TEXT PRIMARY KEY,meta_value TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS trg_floor_enter AFTER INSERT ON telemetry_events WHEN NEW.event_type='floor.entered' AND NEW.player_uuid IS NOT NULL AND NEW.floor IS NOT NULL BEGIN
      UPDATE floor_sessions SET ended_at=NEW.occurred_at WHERE player_uuid=NEW.player_uuid AND floor=NEW.floor AND ended_at IS NULL;
      INSERT OR IGNORE INTO floor_sessions(player_uuid,floor,started_at,ended_at) VALUES(NEW.player_uuid,NEW.floor,NEW.occurred_at,NULL);
    END;
    CREATE TRIGGER IF NOT EXISTS trg_floor_exit AFTER INSERT ON telemetry_events WHEN NEW.event_type='floor.exited' AND NEW.player_uuid IS NOT NULL AND NEW.floor IS NOT NULL BEGIN
      UPDATE floor_sessions SET ended_at=NEW.occurred_at WHERE player_uuid=NEW.player_uuid AND floor=NEW.floor AND ended_at IS NULL;
    END;
  `));

  if (!sqlite.prepare("SELECT 1 FROM profiling_meta WHERE meta_key='floor_sessions_backfilled'").get()) {
    const history=sqlite.prepare("SELECT occurred_at,event_type,player_uuid,floor FROM telemetry_events WHERE event_type IN ('floor.entered','floor.exited') AND player_uuid IS NOT NULL AND floor IS NOT NULL ORDER BY occurred_at,event_id").all();
    const open=new Map();
    for(const e of history){const k=e.player_uuid+'\\0'+e.floor;if(e.event_type==='floor.entered'){const prior=open.get(k);if(prior!==undefined)sqlite.prepare('UPDATE floor_sessions SET ended_at=? WHERE player_uuid=? AND floor=? AND started_at=? AND ended_at IS NULL').run(e.occurred_at,e.player_uuid,e.floor,prior);sqlite.prepare('INSERT OR IGNORE INTO floor_sessions(player_uuid,floor,started_at,ended_at) VALUES(?,?,?,NULL)').run(e.player_uuid,e.floor,e.occurred_at);open.set(k,e.occurred_at);}else{const prior=open.get(k);if(prior!==undefined){sqlite.prepare('UPDATE floor_sessions SET ended_at=? WHERE player_uuid=? AND floor=? AND started_at=? AND ended_at IS NULL').run(e.occurred_at,e.player_uuid,e.floor,prior);open.delete(k);}}}
    sqlite.prepare("INSERT INTO profiling_meta(meta_key,meta_value) VALUES('floor_sessions_backfilled','1')").run();
  }
  const insertEvent = sqlite.prepare(`
    INSERT OR IGNORE INTO telemetry_events
      (event_id, occurred_at, received_at, event_type, player_uuid, floor, mob_id, item_id, dungeon_id, encounter_id, encounter_context, source_node, payload_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const selectWindow = sqlite.prepare(`
    SELECT event_id, occurred_at, event_type, player_uuid, floor, mob_id, item_id, dungeon_id,
           encounter_id, encounter_context, source_node, payload_json
    FROM telemetry_events WHERE occurred_at >= ? AND occurred_at < ? ORDER BY occurred_at ASC, event_id ASC
  `);
  const insertSnapshot = sqlite.prepare(`
    INSERT OR IGNORE INTO profiling_snapshots
      (snapshot_id, window_start, window_end, generated_at, schema_version, metrics_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const selectEventById = sqlite.prepare('SELECT * FROM telemetry_events WHERE event_id = ?');

  function insertNormalizedEvent(e) {
    const result = insertEvent.run(e.eventId, e.occurredAt, clock(), e.eventType, e.playerUuid, e.floor,
      e.mobId, e.itemId, e.dungeonId, e.encounterId, e.context, e.sourceNode, e.payloadJson);
    if (result.changes === 1) return { accepted: true, duplicate: false, eventId: e.eventId };
    const existing = selectEventById.get(e.eventId);
    const same = existing && existing.occurred_at === e.occurredAt && existing.event_type === e.eventType
      && existing.player_uuid === e.playerUuid && existing.floor === e.floor && existing.mob_id === e.mobId
      && existing.item_id === e.itemId && existing.dungeon_id === e.dungeonId && existing.encounter_id === e.encounterId
      && existing.encounter_context === e.context && existing.source_node === e.sourceNode && existing.payload_json === e.payloadJson;
    if (!same) throw Object.assign(new Error(`eventId ${e.eventId} was reused with different event data.`), { status: 409 });
    return { accepted: false, duplicate: true, eventId: e.eventId };
  }

  function recordEvent(input) {
    const e = normalizeEvent(input, clock());
    return insertNormalizedEvent(e);
  }

  function recordEvents(events) {
    if (!Array.isArray(events) || events.length < 1 || events.length > MAX_BATCH_SIZE) {
      throw new RangeError(`events must contain 1-${MAX_BATCH_SIZE} entries.`);
    }
    // Validate the entire batch before writing any row.
    const normalized = events.map((event) => normalizeEvent(event, clock()));
    return transaction(() => {
      let accepted = 0;
      let duplicates = 0;
      for (const e of normalized) {
        const result = insertNormalizedEvent(e);
        if (result.accepted) accepted += 1;
        else duplicates += 1;
      }
      return { accepted, duplicates };
    });
  }

  function buildMetrics(start, end) {
    const rows = selectWindow.all(start, end);
    const typeCounts = {};
    const floorMap = new Map();
    const floorPlayers = new Map();
    const mobMap = new Map();
    const itemMap = new Map();
    const dungeonMap = new Map();
    const playerMap = new Map();
    const globalPlayers = new Set();

    function getPlayerProfile(uuid) {
      if (!playerMap.has(uuid)) playerMap.set(uuid, { playerUuid: uuid, events: 0, eventTypeCounts: {}, encounters: 0, successes: 0, failures: 0, deaths: 0, nonWeaponItemUses: 0, dungeonStarts: 0, dungeonCompletions: 0, dungeonFailures: 0, floorTimeMs: {} });
      return playerMap.get(uuid);
    }

    for (const row of rows) {
      const payload = JSON.parse(row.payload_json);
      typeCounts[row.event_type] = (typeCounts[row.event_type] || 0) + 1;
      if (row.player_uuid) {
        globalPlayers.add(row.player_uuid);
        const player = getPlayerProfile(row.player_uuid);
        player.events += 1;
        player.eventTypeCounts[row.event_type] = (player.eventTypeCounts[row.event_type] || 0) + 1;
        if (row.event_type === 'combat.encounter') {
          player.encounters += 1;
          if (payload.outcome === 'success') player.successes += 1;
          if (payload.outcome === 'failure') player.failures += 1;
        }
        if (row.event_type === 'combat.death') player.deaths += 1;
        if (row.event_type === 'item.used') player.nonWeaponItemUses += Number.isInteger(payload.quantity) && payload.quantity > 0 ? payload.quantity : 1;
        if (row.event_type === 'dungeon.started') player.dungeonStarts += 1;
        if (row.event_type === 'dungeon.completed') player.dungeonCompletions += 1;
        if (row.event_type === 'dungeon.failed') player.dungeonFailures += 1;
      }
      if (row.floor !== null) {
        if (!floorMap.has(row.floor)) floorMap.set(row.floor, emptyFloor());
        const f = floorMap.get(row.floor);
        f.events += 1;
        if (row.player_uuid) {
          if (!floorPlayers.has(row.floor)) floorPlayers.set(row.floor, new Set());
          floorPlayers.get(row.floor).add(row.player_uuid);
        }
        if (row.event_type === 'combat.encounter') {
          f.encounterCount += 1;
          if (payload.outcome === 'success') f.successes += 1;
          if (payload.outcome === 'failure') f.failures += 1;
          if (row.encounter_context === 'mandatory_progression') f.mandatoryEncounters += 1;
          if (row.encounter_context === 'optional_progression') f.optionalEncounters += 1;
        }
        if (row.event_type === 'combat.death') f.deaths += 1;
      }
      if (row.mob_id) {
        const key = `${row.mob_id}\0${row.encounter_context}`;
        if (!mobMap.has(key)) mobMap.set(key, { mobId: row.mob_id, context: row.encounter_context, encounters: 0, successes: 0, failures: 0, deaths: 0, distinctPlayers: new Set(), durationMsTotal: 0, damageReceivedTotal: 0, skillUsage: {} });
        const m = mobMap.get(key);
        if (row.event_type === 'combat.encounter') {
          m.encounters += 1;
          if (payload.outcome === 'success') m.successes += 1;
          if (payload.outcome === 'failure') m.failures += 1;
          if (row.player_uuid) m.distinctPlayers.add(row.player_uuid);
          if (Number.isFinite(payload.durationMs) && payload.durationMs >= 0) m.durationMsTotal += payload.durationMs;
          if (Number.isFinite(payload.damageReceived) && payload.damageReceived >= 0) m.damageReceivedTotal += payload.damageReceived;
          if (Array.isArray(payload.skillIds)) for (const skillId of payload.skillIds) {
            if (typeof skillId === 'string' && ID_RE.test(skillId)) m.skillUsage[skillId] = (m.skillUsage[skillId] || 0) + 1;
          }
        }
        if (row.event_type === 'combat.death') m.deaths += 1;
      }
      if (row.item_id && row.event_type === 'item.used') {
        const itemKey = `${row.item_id}\0${payload.itemClass}`;
        if (!itemMap.has(itemKey)) itemMap.set(itemKey, { itemId: row.item_id, itemClass: payload.itemClass, uses: 0, distinctPlayers: new Set(), floors: {} });
        const item = itemMap.get(itemKey);
        item.uses += Number.isInteger(payload.quantity) && payload.quantity > 0 ? payload.quantity : 1;
        if (row.player_uuid) item.distinctPlayers.add(row.player_uuid);
        if (row.floor !== null) item.floors[row.floor] = (item.floors[row.floor] || 0) + 1;
      }
      if (row.dungeon_id) {
        if (!dungeonMap.has(row.dungeon_id)) dungeonMap.set(row.dungeon_id, { dungeonId: row.dungeon_id, starts: 0, completions: 0, failures: 0, distinctPlayers: new Set(), durationMsTotal: 0 });
        const d = dungeonMap.get(row.dungeon_id);
        if (row.event_type === 'dungeon.started') d.starts += 1;
        if (row.event_type === 'dungeon.completed') {
          d.completions += 1;
          if (Number.isFinite(payload.durationMs) && payload.durationMs >= 0) d.durationMsTotal += payload.durationMs;
        }
        if (row.event_type === 'dungeon.failed') d.failures += 1;
        if (row.player_uuid) d.distinctPlayers.add(row.player_uuid);
      }
    }

    const sessions=sqlite.prepare("SELECT player_uuid,floor,started_at,ended_at FROM floor_sessions WHERE started_at < ? AND (ended_at IS NULL OR ended_at > ?) ORDER BY started_at,session_id").all(end,start);
    for(const session of sessions){const overlap=Math.max(0,Math.min(session.ended_at===null?end:session.ended_at,end)-Math.max(session.started_at,start));if(!overlap)continue;if(!floorMap.has(session.floor))floorMap.set(session.floor,emptyFloor());floorMap.get(session.floor).activeTimeMs+=overlap;if(!floorPlayers.has(session.floor))floorPlayers.set(session.floor,new Set());floorPlayers.get(session.floor).add(session.player_uuid);const player=getPlayerProfile(session.player_uuid);player.floorTimeMs[session.floor]=(player.floorTimeMs[session.floor]||0)+overlap;}
    const floors = Object.fromEntries([...floorMap.entries()].sort((a, b) => a[0] - b[0]).map(([floor, m]) => {
      m.distinctPlayers = floorPlayers.get(floor)?.size || 0;
      return [floor, m];
    }));
    const mobs = [...mobMap.values()].map((m) => ({ ...m, distinctPlayers: m.distinctPlayers.size,
      failureRate: m.encounters ? m.failures / m.encounters : 0,
      averageDurationMs: m.encounters ? m.durationMsTotal / m.encounters : 0,
      averageDamageReceived: m.encounters ? m.damageReceivedTotal / m.encounters : 0 }));
    const items = [...itemMap.values()].map((i) => ({ ...i, distinctPlayers: i.distinctPlayers.size }));
    const dungeons = [...dungeonMap.values()].map((d) => ({ ...d, distinctPlayers: d.distinctPlayers.size,
      averageCompletionMs: d.completions ? d.durationMsTotal / d.completions : 0 }));
    const players = [...playerMap.values()].sort((a, b) => a.playerUuid.localeCompare(b.playerUuid));
    return { eventCount: rows.length, distinctPlayers: globalPlayers.size, eventTypeCounts: typeCounts, floors, mobs, items, dungeons, players };
  }

  function createSnapshot({ windowStart, windowEnd, generatedAt = clock() }) {
    const start = Number(windowStart);
    const end = Number(windowEnd);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end - start > 31 * 24 * 60 * 60_000) {
      throw new RangeError('Snapshot window must be a positive interval no longer than 31 days.');
    }
    if (!Number.isSafeInteger(generatedAt) || generatedAt < end) throw new RangeError('generatedAt must be at or after windowEnd.');
    const snapshotId = `hour-${start}-${end}`;
    return transaction(() => {
      const metrics = buildMetrics(start, end);
      const result = insertSnapshot.run(snapshotId, start, end, generatedAt, SNAPSHOT_SCHEMA_VERSION, JSON.stringify(metrics));
      const row = sqlite.prepare('SELECT * FROM profiling_snapshots WHERE snapshot_id = ?').get(snapshotId);
      return { created: result.changes === 1, snapshot: mapSnapshot(row) };
    });
  }

  function createPreviousCompletedHour(now = Date.now()) {
    if (!Number.isSafeInteger(now) || now < 0) throw new RangeError('now must be a valid timestamp.');
    const completedThrough = Math.floor((now - SNAPSHOT_LATE_EVENT_GRACE_MS) / 3_600_000) * 3_600_000;
    return createSnapshot({ windowStart: completedThrough - 3_600_000, windowEnd: completedThrough, generatedAt: now });
  }

  function backfillCompletedHours(now = clock(), { maxWindows = 100000 } = {}) {
    if(!Number.isSafeInteger(now)||now<0)throw new RangeError('now must be a valid timestamp.');
    const completedThrough=Math.floor((now-SNAPSHOT_LATE_EVENT_GRACE_MS)/3600000)*3600000;
    const first=sqlite.prepare('SELECT MIN(occurred_at) first_at FROM telemetry_events').get().first_at;
    if(first===null||first===undefined)return{created:0,skipped:0,last:null};
    const firstHour=Math.floor(first/3600000)*3600000;
    const existing=new Set(sqlite.prepare('SELECT window_start FROM profiling_snapshots WHERE window_start>=? AND window_start<?').all(firstHour,completedThrough).map(r=>r.window_start));
    let created=0,skipped=0,last=null;
    for(let t=firstHour,i=0;t<completedThrough;t+=3600000,i++){if(i>=maxWindows)throw new RangeError('Backfill exceeds maxWindows.');if(existing.has(t)){skipped++;continue;}const r=createSnapshot({windowStart:t,windowEnd:t+3600000,generatedAt:now});if(r.created)created++;else skipped++;last=r.snapshot;}
    return{created,skipped,last};
  }

  function mapSnapshot(row) {
    if (!row) return null;
    return { snapshotId: row.snapshot_id, windowStart: row.window_start, windowEnd: row.window_end,
      generatedAt: row.generated_at, schemaVersion: row.schema_version, metrics: JSON.parse(row.metrics_json) };
  }

  function listSnapshots({ limit = 24, before = null } = {}) {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit)) || 24));
    const rows = before === null
      ? sqlite.prepare('SELECT * FROM profiling_snapshots ORDER BY window_start DESC LIMIT ?').all(safeLimit)
      : sqlite.prepare('SELECT * FROM profiling_snapshots WHERE window_start < ? ORDER BY window_start DESC LIMIT ?').all(Number(before), safeLimit);
    return rows.map(mapSnapshot);
  }

  function getSnapshot(snapshotId) {
    return mapSnapshot(sqlite.prepare('SELECT * FROM profiling_snapshots WHERE snapshot_id = ?').get(String(snapshotId)));
  }

  function upsertMobDefinition({ mobId, floor = null, version = 1, definition }) {
    assertId(mobId, 'mobId');
    if (floor !== null && (!Number.isInteger(floor) || floor < 1 || floor > 100)) throw new RangeError('floor must be null or 1-100.');
    if (!Number.isInteger(version) || version < 1) throw new RangeError('version must be a positive integer.');
    assertObject(definition, 'definition');
    const json = safeJson(definition, 'definition');
    const existing = sqlite.prepare('SELECT definition_json, floor FROM mob_definitions WHERE mob_id = ? AND version = ?').get(mobId, version);
    if (existing && (existing.definition_json !== json || existing.floor !== floor)) {
      throw Object.assign(new Error(`Mob definition ${mobId}@${version} is immutable; create a new version.`), { status: 409 });
    }
    sqlite.prepare('INSERT OR IGNORE INTO mob_definitions(mob_id, floor, version, definition_json, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(mobId, floor, version, json, Date.now());
    return getMobDefinition(mobId, version);
  }

  function getMobDefinition(mobId, version = null) {
    const row = version === null
      ? sqlite.prepare('SELECT * FROM mob_definitions WHERE mob_id = ? ORDER BY version DESC LIMIT 1').get(String(mobId))
      : sqlite.prepare('SELECT * FROM mob_definitions WHERE mob_id = ? AND version = ?').get(String(mobId), Number(version));
    return row ? { mobId: row.mob_id, floor: row.floor, version: row.version, definition: JSON.parse(row.definition_json), updatedAt: row.updated_at } : null;
  }

  function listMobDefinitions() {
    return sqlite.prepare('SELECT * FROM mob_definitions ORDER BY mob_id, version DESC').all().map((row) => ({
      mobId: row.mob_id, floor: row.floor, version: row.version, definition: JSON.parse(row.definition_json), updatedAt: row.updated_at,
    }));
  }

  function upsertMobSkill({ skillId, mobId, version = 1, eligibleForFloor100 = false, definition }) {
    assertId(skillId, 'skillId'); assertId(mobId, 'mobId');
    if (!Number.isInteger(version) || version < 1) throw new RangeError('version must be a positive integer.');
    if (typeof eligibleForFloor100 !== 'boolean') throw new TypeError('eligibleForFloor100 must be boolean.');
    assertObject(definition, 'definition');
    const json = safeJson(definition, 'definition');
    const existing = sqlite.prepare('SELECT * FROM mob_skill_definitions WHERE skill_id = ? AND version = ?').get(skillId, version);
    if (existing && (existing.mob_id !== mobId || Boolean(existing.eligible_floor100) !== eligibleForFloor100 || existing.definition_json !== json)) {
      throw Object.assign(new Error(`Mob skill ${skillId}@${version} is immutable; create a new version.`), { status: 409 });
    }
    sqlite.prepare('INSERT OR IGNORE INTO mob_skill_definitions(skill_id, mob_id, version, eligible_floor100, definition_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(skillId, mobId, version, eligibleForFloor100 ? 1 : 0, json, clock());
    const row = sqlite.prepare('SELECT * FROM mob_skill_definitions WHERE skill_id = ? AND version = ?').get(skillId, version);
    return { skillId: row.skill_id, mobId: row.mob_id, version: row.version, eligibleForFloor100: Boolean(row.eligible_floor100), definition: JSON.parse(row.definition_json), updatedAt: row.updated_at };
  }

  function listMobSkills({ mobId = null, eligibleForFloor100 = null } = {}) {
    let sql = 'SELECT * FROM mob_skill_definitions WHERE 1=1';
    const args = [];
    if (mobId !== null) { sql += ' AND mob_id = ?'; args.push(String(mobId)); }
    if (eligibleForFloor100 !== null) { sql += ' AND eligible_floor100 = ?'; args.push(eligibleForFloor100 ? 1 : 0); }
    sql += ' ORDER BY mob_id, skill_id, version DESC';
    return sqlite.prepare(sql).all(...args).map((r) => ({ skillId: r.skill_id, mobId: r.mob_id, version: r.version,
      eligibleForFloor100: Boolean(r.eligible_floor100), definition: JSON.parse(r.definition_json), updatedAt: r.updated_at }));
  }

  function listEvents({ from = 0, to = Number.MAX_SAFE_INTEGER, limit = 250, before = null } = {}) {
    const safeLimit = Math.max(1, Math.min(1000, Math.floor(Number(limit)) || 250));
    const rows = sqlite.prepare(`SELECT * FROM telemetry_events WHERE occurred_at >= ? AND occurred_at < ?
      AND (? IS NULL OR occurred_at < ? OR (occurred_at = ? AND event_id < ?))
      ORDER BY occurred_at DESC, event_id DESC LIMIT ?`)
      .all(Number(from), Number(to), before?.occurredAt ?? null, before?.occurredAt ?? null, before?.occurredAt ?? null, before?.eventId ?? null, safeLimit);
    return rows.map((r) => ({ eventId: r.event_id, occurredAt: r.occurred_at, receivedAt: r.received_at,
      eventType: r.event_type, playerUuid: r.player_uuid, floor: r.floor, mobId: r.mob_id, itemId: r.item_id,
      dungeonId: r.dungeon_id, encounterId: r.encounter_id, context: r.encounter_context, sourceNode: r.source_node, payload: JSON.parse(r.payload_json) }));
  }

  function getThreatProfile({ from = 0, to = Number.MAX_SAFE_INTEGER, minDistinctPlayers = 3 } = {}) {
    const metrics = buildMetrics(Number(from), Number(to));
    return metrics.mobs.filter((m) => m.distinctPlayers >= minDistinctPlayers && m.encounters > 0)
      .map((m) => {
        const observed = new Set(Object.keys(m.skillUsage));
        const eligibleSkillIds = listMobSkills({ mobId: m.mobId, eligibleForFloor100: true })
          .filter((skill) => observed.has(skill.skillId)).map((skill) => skill.skillId);
        return { mobId: m.mobId, context: m.context, prevalence: m.encounters,
          threatEffectiveness: m.failureRate, historicalPersistenceWindow: { from: Number(from), to: Number(to) },
          distinctPlayers: m.distinctPlayers, observedSkillIds: [...observed], eligibleSkillIds };
      })
      .sort((a, b) => b.threatEffectiveness - a.threatEffectiveness || b.distinctPlayers - a.distinctPlayers);
  }

  return {
    recordEvent, recordEvents, createSnapshot, createPreviousCompletedHour, backfillCompletedHours,
    listSnapshots, getSnapshot, listEvents,
    upsertMobDefinition, getMobDefinition, listMobDefinitions, upsertMobSkill, listMobSkills, getThreatProfile,
    constants: { EVENT_TYPES: [...EVENT_TYPES], ENCOUNTER_CONTEXTS: [...ENCOUNTER_CONTEXTS], ITEM_CLASSES: [...ITEM_CLASSES], MAX_BATCH_SIZE, SNAPSHOT_LATE_EVENT_GRACE_MS },
  };
}

module.exports = { createHistoricalProfiler, normalizeEvent, EVENT_TYPES, ENCOUNTER_CONTEXTS, ITEM_CLASSES, MAX_BATCH_SIZE };
