'use strict';

// Scene v2 is a separate advertised play channel. Link v2 and scene v1 remain unchanged.
const CHANNEL = 'projectcardinal:scene_v2';
const LIMIT = 4096;
const PAGE = 32;
const ID = /^[a-z0-9_-]{1,64}$/;
const DIMENSION = /^[a-z0-9_.-]{1,32}:[a-z0-9_./-]{1,96}$/;

function check(condition, reason) {
  if (!condition) throw new TypeError('Invalid scene ' + reason);
}
function fields(obj, allowed) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).every(key => allowed.includes(key)), 'fields');
}
function id(value, pattern = ID) {
  check(typeof value === 'string' && pattern.test(value), 'identifier');
  return value;
}
function integer(value, min, max) {
  check(Number.isInteger(value) && value >= min && value <= max, 'integer');
  return value;
}
function vector(value, limits = [30000000, 4096, 30000000]) {
  check(Array.isArray(value) && value.length === 3 &&
    limits.every((limit, i) => Number.isFinite(value[i]) && Math.abs(value[i]) <= limit), 'vector');
  return value;
}
function transition(ticks = 0) { return integer(ticks, 0, 200); }
function validateEntry(e, model) {
  const common = ['id', 'delayTicks', 'durationTicks'];
  fields(e, common.concat(model ? ['model', 'position', 'rotation', 'scale']
    : ['shader', 'from', 'to', 'priority', 'transitionTicks']));
  id(e.id);
  id(model ? e.model : e.shader);
  integer(e.delayTicks ?? 0, 0, 1728000);
  integer(e.durationTicks ?? 0, 0, 1728000);
  if (model) {
    vector(e.position);
    vector(e.rotation ?? [0, 0, 0], [360, 360, 360]);
    const scale = e.scale ?? 1;
    check(Number.isFinite(scale) && scale >= 0.125 && scale <= 32, 'scale');
  } else {
    vector(e.from);
    vector(e.to);
    check(e.from.every((n, i) => n < e.to[i]), 'zone bounds');
    integer(e.priority ?? 0, -32768, 32767);
    transition(e.transitionTicks);
  }
}

function validateScene(def) {
  fields(def, ['id', 'ambience', 'holograms']);
  id(def.id);
  const { ambience = {}, holograms: models = [] } = def;
  fields(ambience, ['global', 'zones', 'transitionTicks']);
  if (ambience.global != null) id(ambience.global);
  transition(ambience.transitionTicks);
  const { zones = [] } = ambience;
  check(Array.isArray(zones) && Array.isArray(models) && zones.length + models.length <= LIMIT, 'size');
  const ids = new Map();
  for (const [group, model] of [[zones, false], [models, true]]) {
    for (const entry of group) {
      validateEntry(entry, model);
      check(!ids.has(entry.id), 'duplicate ID');
      ids.set(entry.id, model ? 'model' : 'zone');
    }
  }
  return ids;
}

// All numbers are big-endian. Even 32 maximum-size entries fit in one 8192-byte page.
function writer(op, revision, instance) {
  const b = Buffer.alloc(8192);
  let at = 0;
  const u8 = n => { at = b.writeUInt8(n, at); };
  const u16 = n => { at = b.writeUInt16BE(n, at); };
  const i32 = n => { at = b.writeInt32BE(n, at); };
  const f32 = n => { at = b.writeFloatBE(n, at); };
  const point = xyz => { for (const n of xyz) at = b.writeDoubleBE(n, at); };
  function text(s) {
    u8(s.length);
    at += b.write(s, at, 'ascii');
  }
  function entry(e, model) {
    u8(model ? 2 : 1);
    text(e.id);
    text(model ? e.model : e.shader);
    i32(e.delayTicks ?? 0);
    i32(e.durationTicks ?? 0);
    if (model) {
      point(e.position);
      f32(e.scale ?? 1);
      for (const angle of e.rotation ?? [0, 0, 0]) f32(angle);
    } else {
      point(e.from);
      point(e.to);
      at = b.writeInt16BE(e.priority ?? 0, at);
      u16(transition(e.transitionTicks));
    }
  }
  u8(2);
  u8(op);
  i32(integer(revision, 1, 2147483647));
  text(id(instance));
  return { u8, u16, text, entry, finish: () => b.subarray(0, at) };
}

// One stream per accepted player link. A new sync replaces the entire instance.
function sceneStream() {
  let revision = 0, instance = null, ids = new Map();
  return function encode(command, definition) {
    check(command && typeof command === 'object', 'command');
    const { action, instanceId } = command;
    id(instanceId);
    const next = revision + 1;
    if (action === 'SYNC_SCENE') {
      const nextIds = validateScene(definition);
      check(command.dungeonId === definition.id, 'dungeon');
      const dimension = id(command.dimension, DIMENSION);
      const a = definition.ambience ?? {};
      const zones = a.zones ?? [];
      const entries = zones.concat(definition.holograms ?? []);
      const pages = Math.max(1, Math.ceil(entries.length / PAGE));
      const frames = [];
      for (let i = 0; i < pages; i++) {
        const w = writer(0, next, instanceId);
        w.u16(i);
        w.u16(pages);
        w.text(dimension);
        w.text(a.global ?? '');
        w.u16(transition(a.transitionTicks));
        const start = i * PAGE, end = Math.min(start + PAGE, entries.length);
        w.u8(end - start);
        for (let j = start; j < end; j++) w.entry(entries[j], j >= zones.length);
        frames.push(w.finish());
      }
      instance = instanceId;
      ids = nextIds;
      revision = next;
      return frames;
    }

    check(instance === instanceId, 'instance');
    const { entry, shader } = command;
    let w;
    switch (action) {
      case 'SET_GLOBAL_AMBIENCE':
        w = writer(1, next, instance);
        w.text(shader === null ? '' : id(shader));
        w.u16(transition(command.transitionTicks));
        break;
      case 'ADD_ZONE':
      case 'UPDATE_ZONE':
      case 'SPAWN_HOLOGRAM':
      case 'UPDATE_HOLOGRAM': {
        const model = action.endsWith('HOLOGRAM');
        const type = model ? 'model' : 'zone';
        validateEntry(entry, model);
        const update = action.startsWith('UPDATE_');
        check(update ? ids.get(entry.id) === type : !ids.has(entry.id) && ids.size < LIMIT, 'entry ID');
        w = writer(2, next, instance);
        w.entry(entry, model);
        ids.set(entry.id, type);
        break;
      }
      case 'REMOVE_ZONE':
      case 'REMOVE_HOLOGRAM':
        check(ids.get(id(command.id)) === (action === 'REMOVE_ZONE' ? 'zone' : 'model'), 'removal');
        w = writer(3, next, instance);
        w.text(command.id);
        ids.delete(command.id);
        break;
      case 'UPDATE_AMBIENCE':
        check(ids.get(id(command.zone)) === 'zone', 'zone ID');
        w = writer(4, next, instance);
        w.text(command.zone);
        w.text(id(shader));
        w.u16(transition(command.transitionTicks));
        break;
      case 'CLEAR_SCENE':
        w = writer(5, next, instance);
        instance = null;
        ids.clear();
        break;
      default: throw new TypeError('Unknown scene action');
    }
    revision = next;
    return [w.finish()];
  };
}

module.exports = { CHANNEL, validateScene, sceneStream };
