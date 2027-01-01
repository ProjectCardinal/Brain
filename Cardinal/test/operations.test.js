'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {clockWatch,pressureWatch}=require('../operations');
const {budget}=require('../../tools/host-plan');

test('clock alerts only near the window and rate-limited by authenticated node',()=>{
  const warnings=[];
  const check=clockWatch(s=>warnings.push(s));
  check('main',21000,20000);
  check('main',47000,20000);
  check('main',48000,21000);
  check('dungeon',47000,20000);
  assert.equal(warnings.length,2);
  check('main',55000,81000);
  assert.equal(warnings.length,3);
});
test('heap pressure alerts do not repeat before recovery',()=>{
  let heap=0;
  const events=[];
  const watch=pressureWatch(msg=>events.push(msg),()=>({heap,limit:100}));
  for (heap of [30,85,89,100,80,71,70,5,99]) watch();
  assert.equal(events.length,3);
});
test('host estimates leave explicit headroom and warn on constrained nodes',()=>{
  const b=budget(16,8,32);
  assert.ok(b.brainOldSpaceMiB+b.proxyHeapMiB+2*b.perPaperHeapMiB<=(16-b.reservedGiB)*1024);
  assert.match(budget(8,4,100).warning,/Reduce/);
  assert.throws(()=>budget(0,4,8));
});
