'use strict';

// Wire helpers for the game node. Only the authenticated game connection supplies the UUID.
const decoder = new TextDecoder('utf-8', { fatal: true });
const ID = /^[a-z][a-z0-9_-]{0,63}$/;

function validateMods(mods) {
  if (!Array.isArray(mods) || !mods.length || mods.length > 2048) return false;
  const ids = new Set();
  for (const m of mods) {
    if (!m || Object.keys(m).length !== 3 || typeof m.id !== 'string' || !ID.test(m.id) ||
        ids.has(m.id) || ![m.name, m.version].every(s => typeof s === 'string' && s.trim() && s.length <= 128)) {
      return false;
    }
    ids.add(m.id);
  }
  return true;
}

// Create once per configuration. Drop this receiver with the connection on any exception.
function modReceiver() {
  let next = 0, total;
  const entries = [];
  return frame => {
    if (!Buffer.isBuffer(frame) || frame.length < 7 || frame.length > 30000 || frame[0] !== 1 ||
        frame.readUInt16BE(1) !== next) throw new Error('Invalid mod frame');
    total ??= frame.readUInt16BE(3);
    if (!total || total > 128 || next >= total || frame.readUInt16BE(3) !== total) throw new Error('Invalid mod count');
    const chunk = JSON.parse(decoder.decode(frame.subarray(5)));
    if (!validateMods(chunk) || chunk.length > 16 || (next + 1 < total && chunk.length !== 16)) {
      throw new Error('Invalid mod chunk');
    }
    entries.push(...chunk);
    if (++next !== total) return null;
    if (!validateMods(entries)) throw new Error('Invalid inventory');
    return entries;
  };
}

// One complete snapshot. No arbitrary filenames, URLs, commands, or shader source in play packets.
function scenePacket(entries) {
  if (!Array.isArray(entries) || entries.length > 32) throw new TypeError('Invalid scene');
  // The largest valid snapshot is 2 header bytes plus 32 entries of 252 bytes.
  const buf = Buffer.alloc(8192);
  let pos = 0;
  const text = (value, pattern) => {
    if (typeof value !== 'string' || !pattern.test(value)) throw new TypeError('Invalid scene identifier');
    buf[pos++] = value.length;
    pos += buf.write(value, pos, 'ascii');
  };
  const point = coords => {
    if (!Array.isArray(coords) || coords.length !== 3 ||
        coords.some((n, i) => !Number.isFinite(n) || Math.abs(n) > (i === 1 ? 4096 : 30000000))) {
      throw new TypeError('Invalid scene position');
    }
    for (const n of coords) pos = buf.writeDoubleBE(n, pos);
  };
  buf[pos++] = 1;
  buf[pos++] = entries.length;
  for (const e of entries) {
    if (e.type !== 'zone' && e.type !== 'model') throw new TypeError('Unknown scene entry');
    const zone = e.type === 'zone';
    buf[pos++] = zone ? 1 : 2;
    text(e.dimension, /^[a-z0-9_.-]{1,32}:[a-z0-9_./-]{1,96}$/);
    text(e.asset, /^[a-z0-9_-]{1,64}$/);
    const delay = e.delayTicks ?? 0;
    if (!Number.isInteger(delay) || delay < 0 || delay > 1728000 ||
        !Number.isInteger(e.durationTicks) || e.durationTicks < 1 || e.durationTicks > 1728000) {
      throw new TypeError('Invalid scene times');
    }
    pos = buf.writeInt32BE(delay, pos);
    pos = buf.writeInt32BE(e.durationTicks, pos);
    if (zone) {
      point(e.min);
      point(e.max);
      if (e.min.some((n, i) => n >= e.max[i])) throw new TypeError('Empty scene zone');
    } else {
      point(e.position);
      const scale = e.scale ?? 1;
      if (!Number.isFinite(scale) || scale < 0.125 || scale > 32) throw new TypeError('Invalid model scale');
      pos = buf.writeFloatBE(scale, pos);
    }
  }
  return buf.subarray(0, pos);
}

module.exports = { modReceiver, validateMods, scenePacket };
