'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sceneStream, validateScene } = require('../scenes');
const demo = require('../../SAODungeonServer/example-scene/floor_99.json');

const sync = { action: 'SYNC_SCENE', instanceId: 'run_1', dimension: 'minecraft:overworld', dungeonId: demo.id };
const model = demo.holograms[0];
const zone = demo.ambience.zones[0];

test('page limits and long names fit the Fabric channel including an empty global-only scene', () => {
  const entries = Array.from({ length: 4096 }, (_, i) => ({
    ...zone, id: String(i).padStart(64, 'a'), shader: 'z'.repeat(64),
  }));
  const encode = sceneStream();
  const pages = encode({ ...sync, instanceId: 'x'.repeat(64), dimension: 'a'.repeat(32) + ':' + 'b'.repeat(96) },
    { id: demo.id, ambience: { global: 'a'.repeat(64), zones: entries } });
  assert.equal(pages.length, 128);
  assert.ok(pages.every((b, i) => b.length <= 8192 && b.readUInt16BE(71) === i && b.readUInt16BE(73) === 128));
  assert.throws(() => encode(sync, { id: demo.id, ambience: { zones: [...entries, zone] } }));
  const [only] = encode(sync, { id: demo.id, ambience: { global: 'red' } });
  assert.equal(only.readInt32BE(2), 2);
  assert.equal(only.at(-1), 0);
});

test('registration rejects ambiguous names, bad geometry, non-finite numbers and missing assets', () => {
  for (const bad of [
    { id: 'x', ambience: { zones: [zone, zone] } },
    { id: 'x', ambience: { zones: [zone] }, holograms: [{ ...model, id: zone.id }] },
    { id: 'x', ambience: { zones: [{ ...zone, from: zone.to }] } },
    { id: 'x', ambience: { zones: [{ ...zone, priority: 32768 }] } },
    { id: 'x', ambience: { global: '../red' } },
    { id: 'x', ambience: { transitionTicks: 201 } },
    { id: 'x', holograms: [{ ...model, model: undefined }] },
    { id: 'x', holograms: [{ ...model, scale: NaN }] },
    { id: 'x', holograms: [{ ...model, rotation: [0, -361, 0] }] },
    { id: 'x', holograms: [{ ...model, position: [1, 2, Infinity] }] },
    { id: 'x', holograms: [{ ...model, durationTicks: -1 }] },
  ]) assert.throws(() => validateScene(bad));
});

test('updates are scoped to a single stream, ordered and leave other registrations intact', () => {
  const encode = sceneStream();
  const send = c => encode({ instanceId: sync.instanceId, ...c })[0];
  const change = { action: 'UPDATE_AMBIENCE', zone: zone.id, shader: 'ice', transitionTicks: 40 };
  assert.throws(() => send(change));
  encode(sync, demo);
  assert.throws(() => send({ ...change, instanceId: 'wrong' }));
  assert.throws(() => send({ action: 'ADD_ZONE', entry: zone }));
  assert.throws(() => send({ action: 'REMOVE_ZONE', id: model.id }));
  assert.throws(() => send({ action: 'UPDATE_HOLOGRAM', entry: { ...model, id: zone.id } }));
  assert.equal(send(change).toString('hex'), '0204000000020572756e5f3109626f73735f726f6f6d036963650028');
  assert.equal(send({ action: 'SET_GLOBAL_AMBIENCE', shader: null })[1], 1);
  for (const [type, spawn, entry] of [['ZONE','ADD',zone], ['HOLOGRAM','SPAWN',model]]) {
    assert.equal(send({ action: 'REMOVE_' + type, id: entry.id })[1], 3);
    assert.equal(send({ action: spawn + '_' + type, entry })[1], 2);
    assert.equal(send({ action: 'UPDATE_' + type, entry })[1], 2);
  }
  assert.equal(send({ action: 'CLEAR_SCENE' })[1], 5);
  assert.throws(() => send(change));
});
