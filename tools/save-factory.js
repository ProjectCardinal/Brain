'use strict';

// CLI only. No network, live database lookup, player identity import or permissions override.
const fs = require('node:fs');
const path = require('node:path');
const {openDatabase} = require('../Cardinal/db');
const {Player} = require('../Cardinal/player');
const {PlayerRegistry} = require('../Cardinal/server');
const {trainWeapon, masterySnapshot} = require('../Cardinal/skills');
const {generalSnapshot, spendGeneral} = require('../Cardinal/general');

const ranges = {floor:[1,100], currency:[0,100000000], sword:[0,1000], archery:[0,1000],
  claymore:[0,1000], antiParalysis:[0,100]};

function fixture(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile))
    throw new Error('Expected a profile object');
  for (const [key,value] of Object.entries(profile)) {
    if (key === 'upgrades' && Array.isArray(value) && value.length <= 100) continue;
    if (!Object.hasOwn(ranges,key) || !Number.isInteger(value) || value < ranges[key][0] || value > ranges[key][1])
      throw new Error('Invalid progression field');
  }
  const player = new Player({
    registry:new PlayerRegistry(1), username:'Fixture', uuid:'00000000-0000-4000-8000-000000000001',
    floor:profile.floor, currency:profile.currency, ownerNode:'offline',
    skills:new Map([['anti_paralysis',{level:profile.antiParalysis || 0, xp:0}]]),
  });
  for (const weapon of ['sword','archery','claymore']) {
    // Advance along the same unlock graph as normal play. Never assign hidden awards.
    const level = profile[weapon] || 0;
    for (let hit=0; hit<level*10; hit++) trainWeapon(player, weapon);
  }
  const trees = masterySnapshot(player);
  for (const upgrade of profile.upgrades || []) {
    if (!spendGeneral(player, generalSnapshot(player,trees),upgrade))
      throw new Error('Invalid upgrade, insufficient points or missing prerequisite');
  }
  return player;
}

function createSave(file, profile) {
  const player = fixture(profile);
  if (path.extname(file) !== '.sqlite' || ['-wal','-shm','-journal'].some(s=>fs.existsSync(file+s)))
    throw new Error('Choose a new .sqlite filename with no existing sidecars');
  fs.closeSync(fs.openSync(file,'wx',0o600));
  const db = openDatabase(file);
  try {
    db.savePlayer(player);
    return db.loadPlayers()[0];
  } finally { db.close(); }
}

if (require.main === module) {
  try {
    const [, , file, spec] = process.argv;
    if (!file || !spec || fs.statSync(spec).size > 16384)
      throw new Error('Usage: node tools/save-factory.js NEW.sqlite PROFILE.json (up to 16 KiB)');
    const saved = createSave(file, JSON.parse(fs.readFileSync(spec,'utf8')));
    console.log('Created offline fixture on floor %d with %d skill records.', saved.floor, saved.skills.length);
  } catch (err) {
    console.error(err instanceof SyntaxError ? 'Invalid profile JSON' : err.message);
    process.exitCode = 1;
  }
}
module.exports = {fixture,createSave};
