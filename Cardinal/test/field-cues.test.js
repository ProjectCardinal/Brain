'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {stagePacket} = require('../stage');

const data = {
  world:'minecraft:overworld',lock:1,
  zones:[{id:'town',from:[0,0,0],to:[4,4,4],lock:0}],
  skills:[{id:'arc',name:'Arc',cooldownGroup:'sword',cooldown:15},
          {id:'slash',name:'Slash',cooldownGroup:'sword'}],
  receipt:{action:'arc',reason:'Stamina depleted'}
};

test('field feedback retains existing action grants and does not introduce extra actions',()=>{
  const {frame,actions}=stagePacket(data,2);
  const result=JSON.parse(Buffer.from(frame,'base64'));
  assert.deepEqual(result.receipt,data.receipt);
  assert.equal(result.skills[1].cooldownGroup,'sword');
  assert.equal(result.zones[0].lock,0);
  assert.deepEqual([...actions.keys()],['arc','slash']);
});

test('stage rejects unknown actions, invalid cooldown groups and malformed lock overrides',()=>{
  for (const changed of [
    {receipt:{action:'other',reason:'Denied'}},
    {receipt:{action:'arc',reason:'x'.repeat(97)}},
    {skills:[{...data.skills[0],cooldownGroup:'invalid id'}]},
    {zones:[{...data.zones[0],lock:2}]},
  ]) assert.throws(()=>stagePacket({...data,...changed},3),TypeError);
});
