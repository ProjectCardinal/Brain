'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {validateStyle} = require('../skill-appearance');
const {masterySnapshot} = require('../skills');
const {generalSnapshot} = require('../general');
const {vitalsPacket} = require('../stage');

test('server styles describe visible skills and per-rank effects without changing edges', () => {
  const player={skills:new Map()};
  const trees=masterySnapshot(player);
  const agility=generalSnapshot(player,trees).tracks.find(t=>t.id==='agility');
  assert.equal(agility.style.item,'minecraft:rabbit_foot');
  assert.equal(agility.style.texture,'agility');
  assert.ok(agility.styles['1'].effects.length);
  assert.deepEqual(agility.nodes[1].slice(2),[1]);
  assert.ok(trees.every(t=>t.nodes.every(n=>n.style.item.startsWith('minecraft:'))));
  assert.ok(!JSON.stringify(trees).includes('dual_blades'));
  for(const style of [{item:'minecraft:../foo'},{holder:'orange'},{effects:['§']},
      {texture:'../../bad'},{texture:'https://test.invalid'},{command:'no'}])
    assert.throws(()=>validateStyle(style));
});

test('signed vitals permit bounded independent triggers and cumulative XP only', () => {
  const feedback={id:1,left:90,right:0,ticks:12,pulseMs:80};
  const raw=vitalsPacket({xp:65,feedback}).frame;
  assert.deepEqual(JSON.parse(Buffer.from(raw,'base64')),{v:1,xp:65,feedback});
  for(const invalid of [{id:0},{left:110},{ticks:41},{pulseMs:201},{right:-1}])
    assert.throws(()=>vitalsPacket({feedback:{...feedback,...invalid}}));
  for (const xp of [-1,1.1,2147483648]) assert.throws(()=>vitalsPacket({xp}));
});
