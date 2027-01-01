'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {tmpdir}=require('node:os');
const {join,basename}=require('node:path');
const {pair,drill}=require('./recovery');
const {openDatabase}=require('../Cardinal/db');

test('checkpoint links intact files and signs in only on an independently restored database',async t=>{
  const root=fs.mkdtempSync(join(tmpdir(),'cardinal-drill-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
  const file=join(root,'pair.json'),world=join(root,'world.snapshot');
  const source=openDatabase(join(root,'dev.sqlite'));
  let snapshot;
  try {snapshot=source.backup(root).file;} finally {source.close();}
  const original=fs.readFileSync(snapshot);
  fs.writeFileSync(world,'fixture');
  await assert.rejects(pair(file,basename(snapshot),'../world'));
  await pair(file,basename(snapshot),basename(world));
  await assert.rejects(pair(file,basename(snapshot),basename(world)),{code:'EEXIST'});
  assert.equal((await drill(file)).authenticated,true);
  assert.deepEqual(fs.readFileSync(snapshot),original);
  fs.appendFileSync(world,'different');
  await assert.rejects(drill(file));
});

test('scheduled restore waits for the isolated world adapter and strips live credentials',async t=>{
  const {schedule}=require('./recovery');
  const root=fs.mkdtempSync(join(tmpdir(),'cardinal-adapter-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
  const file=join(root,'pair.json'),adapter=join(root,'fixture.cjs');
  const db=openDatabase(join(root,'dev.sqlite'));
  const snapshot=db.backup(root).file;
  db.close();
  fs.writeFileSync(join(root,'world.bin'),'fixture');
  fs.writeFileSync(adapter,`
    const fs=require('node:fs');
    if(fs.readFileSync(process.argv[2],'utf8')!=='fixture'||process.env.CARDINAL_NODE_SECRETS)process.exit(1);
    console.log(JSON.stringify({loopback:true,closed:true,playable:true}));
  `);
  await pair(file,basename(snapshot),'world.bin');
  await new Promise((resolve,reject)=>{
    const stop=schedule(()=>drill(file,adapter),24,result=>{
      stop();resolve(result);
    },error=>{stop();reject(error);});
  }).then(result=>assert.equal(result.worldPlayable,true));
  assert.throws(()=>schedule(()=>{},0,()=>{},()=>{}));
  fs.writeFileSync(adapter,'console.log("{}")');
  await assert.rejects(drill(file,adapter));
});

test('incident timeline correlates cross-service heap pressure, release and faults without log text',async t=>{
  const {timeline}=require('./incidents');
  const root=fs.mkdtempSync(join(tmpdir(),'cardinal-timeline-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
  const a=join(root,'a.log'),b=join(root,'b.log');
  fs.writeFileSync(a,JSON.stringify({time:'2026-01-01T00:00:00Z',message:'Deployment 12345ab'})+'\n'+
    JSON.stringify({time:'2026-01-01T00:01:00Z',message:'Brain heap above 85%'}));
  fs.writeFileSync(b,JSON.stringify({time:'2026-01-01T00:02:00Z',level:'ERROR',message:'secret'}));
  const rows=await timeline([['dungeon',b],['brain',a]]);
  assert.deepEqual(rows.at(-1).saturated,['brain']);
  assert.equal(rows.at(-1).deployments.brain,'12345ab');
  assert.ok(!JSON.stringify(rows).includes('secret'));
});
