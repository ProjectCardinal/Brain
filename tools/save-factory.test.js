'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {fixture, createSave} = require('./save-factory');
const {openDatabase} = require('../Cardinal/db');

test('isolated fixture reloads with one character and uses normal progression rules', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'cardinal-qa-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true,maxRetries:3}));
  const file = path.join(dir, 'demo.sqlite');
  createSave(file, require('./character.example.json'));
  assert.throws(() => createSave(file, {}), {code:'EEXIST'});
  const db = openDatabase(file);
  try {
    const [p] = db.loadPlayers();
    assert.equal(p.floor,8);
    assert.equal(p.owner_node,'offline');
    assert.equal(p.authority,0);
    assert.equal(p.currency,2400);
    const levels = Object.fromEntries(p.skills.map(s => [s.skill_id,s.level]));
    assert.equal(levels.archery_basics,35);
    assert.equal(levels.iron_sword_basics,80);
    assert.equal(levels.general_agility_2,1);
    assert.equal(levels.anti_paralysis,12);
  } finally {db.close();}
});
test('forbidden profile fields and unmet prerequisites cannot be injected', () => {
  for (const invalid of [{uuid:'X'}, {authority:999}, {archery:1001}, {upgrades:[{id:'agility',node:2}]}])
    assert.throws(() => fixture(invalid));
});
