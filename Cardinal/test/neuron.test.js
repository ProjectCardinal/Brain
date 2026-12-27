'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { modReceiver, scenePacket, validateMods } = require('../neuron');

const mods = Array.from({ length: 17 }, (_, i) => ({ id: 'mod_' + i, name: 'Mod ★ ' + i, version: '1' }));
function frame(index, count, items) {
  const header = Buffer.alloc(5);
  header[0] = 1;
  header.writeUInt16BE(index, 1);
  header.writeUInt16BE(count, 3);
  return Buffer.concat([header, Buffer.from(JSON.stringify(items))]);
}

test('per-connection receivers assemble ordered UTF-8 reports and reject duplicates', () => {
  const start = frame(0, 2, mods.slice(0, 16));
  const end = frame(1, 2, mods.slice(16));
  const receive = modReceiver();
  assert.equal(receive(start), null);
  assert.deepEqual(receive(end), mods);
  assert.throws(() => receive(end));
  assert.throws(() => modReceiver()(end));
  const duplicate = modReceiver();
  duplicate(start);
  assert.throws(() => duplicate(frame(1, 2, [mods[0]])));
});

test('inventory limits reject malformed metadata and inconsistent chunk sizes', () => {
  for (const bad of [[], [null], [mods[0], mods[0]], [{ ...mods[0], id: 'Bad ID' }],
    [{ ...mods[0], path: 'irrelevant' }], [{ ...mods[0], name: ' ' }], [{ ...mods[0], version: 'x'.repeat(129) }]]) {
    assert.equal(validateMods(bad), false);
  }
  for (const invalid of [Buffer.alloc(4), frame(0, 1, mods), frame(0, 129, mods.slice(0, 16)),
    frame(0, 2, mods.slice(0, 2)), frame(0, 0, [mods[0]])]) {
    assert.throws(() => modReceiver()(invalid));
  }
});

const model = { type: 'model', dimension: 'minecraft:overworld', asset: 'aincrad',
  position: [700, 42, 300], durationTicks: 200, scale: 2 };
const zone = { type: 'zone', dimension: 'projectcardinal:floor_99', asset: 'hellish',
  min: [-16, 0, -16], max: [16, 100, 16], delayTicks: 20, durationTicks: 1200 };

test('scene snapshots use the Neuron v1 big-endian layout for zones, models and clears', () => {
  assert.deepEqual(scenePacket([]), Buffer.from([1, 0]));
  const packet = scenePacket([zone, model]);
  let pos = 0;
  const byte = () => packet.readUInt8(pos++);
  const text = () => { const length = byte(); const start = pos; pos += length; return packet.toString('ascii', start, pos); };
  const int = () => { const value = packet.readInt32BE(pos); pos += 4; return value; };
  const point = () => Array.from({ length: 3 }, () => { const n = packet.readDoubleBE(pos); pos += 8; return n; });
  assert.deepEqual([byte(), byte()], [1, 2]);
  assert.deepEqual([byte(), text(), text(), int(), int(), point(), point()],
    [1, zone.dimension, zone.asset, 20, 1200, zone.min, zone.max]);
  assert.deepEqual([byte(), text(), text(), int(), int(), point()],
    [2, model.dimension, model.asset, 0, 200, model.position]);
  assert.equal(packet.readFloatBE(pos), 2);
  assert.equal(pos + 4, packet.length);
});

test('scene packet bounds reject invalid coordinates, asset names, times and geometry', () => {
  for (const entry of [{ ...model, asset: '../file' }, { ...model, position: [0, NaN, 0] },
    { ...model, scale: 33 }, { ...zone, delayTicks: -1 }, { ...zone, durationTicks: 0 },
    { ...zone, max: zone.min }, { ...zone, type: 'unsupported' }]) {
    assert.throws(() => scenePacket([entry]));
  }
  assert.throws(() => scenePacket(Array(33).fill(model)));
  const longest = { ...zone, dimension: 'a'.repeat(32) + ':' + 'b'.repeat(96), asset: 'z'.repeat(64) };
  assert.equal(scenePacket(Array(32).fill(longest)).length, 8066);
});
