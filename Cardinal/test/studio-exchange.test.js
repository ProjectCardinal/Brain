'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const {equipment,issue}=require('../../tools/studio-exchange');
const {stagePacket}=require('../stage');
const {withClock}=require('../../tools/test-clock');
test('studio anchors survive stage validation and reject unknown or unbounded offsets',()=>{
  const uuid=randomUUID();
  const locator={name:'head:crown',position:[2,0,-1],type:'locator'};
  const avatar=equipment({elements:[locator]},uuid);
  assert.deepEqual(avatar,{uuid,slots:{head:'crown'},anchors:{head:[.125,0,-.0625]}});
  assert.throws(()=>equipment({elements:[locator,locator]},uuid));
  for(const anchors of [{head:[1,2,5]},{tail:[0,1,2]},{head:[1]}]) {
    assert.throws(()=>stagePacket({world:'minecraft:overworld',avatars:[{...avatar,anchors}]},1));
  }
});
test('reproduction bundle is executable and refuses passing data',t=>{
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'case-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const input=path.join(root,'input.json'),want=path.join(root,'golden.json'),out=path.join(root,'issue');
  fs.writeFileSync(input,'{"world":"minecraft:overworld"}');
  fs.writeFileSync(want,'{}');
  issue(input,want,out);
  const run=()=>require('node:child_process').spawnSync(process.execPath,[path.join(out,'reproduce.cjs'),path.resolve(__dirname,'../..')]);
  assert.equal(run().status,1);
  fs.copyFileSync(path.join(out,'observed.json'),want);
  fs.copyFileSync(want,path.join(out,'expected.json'));
  assert.equal(run().status,0);
  assert.throws(()=>issue(input,want,path.join(root,'pass')),/already passes/);
});
test('virtual midnight and expiry run callbacks without sleeping',t=>{
  const clock=withClock('2026-09-07T23:59:59Z');
  t.after(()=>clock.close());
  const events=[];
  setTimeout(()=>events.push('expired'),1500);
  setTimeout(()=>events.push('reset'),1000);
  clock.midnight();
  assert.deepEqual(events,['reset']);
  clock.advance(500);
  assert.deepEqual(events,['reset','expired']);
  assert.throws(()=>clock.advance(-1));
});
