'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {vitalsPacket,stagePacket}=require('../stage');

test('reward previews carry counts without introducing an action',()=>{
  const preview=rewards=>stagePacket({world:'minecraft:overworld',panels:[{
    id:'loot',title:'Loot',rows:[{label:'Clear',rewards}]
  }]},1);
  const rewards=[{item:'stone',count:65}];
  const packet=preview(rewards);
  assert.deepEqual(packet.state.panels[0].rows[0].rewards,rewards);
  assert.equal(packet.actions.size,0);
  for(const invalid of [{item:'invalid:id',count:2},{item:'stone',count:0},{item:'stone',count:5000}])
    assert.throws(()=>preview([invalid]));
});

test('party metadata is additive and sanitized in vitals v1',()=>{
  const a={name:'Ana',hp:4,maxHp:7,guest:true,online:false,floor:'F4',instance:'west'};
  const b={name:'Bo',hp:1,maxHp:1,leader:true};
  const packet=vitalsPacket({party:[a,b]});
  assert.deepEqual(JSON.parse(Buffer.from(packet.frame,'base64')), {v:1,party:[a,b]});
  for(const invalid of [{online:0},{guest:'false'},{leader:true},{floor:5},{name:'Bo'},{instance:'x'.repeat(33)}])
    assert.throws(()=>vitalsPacket({party:[{...a,...invalid},b]}));
});
