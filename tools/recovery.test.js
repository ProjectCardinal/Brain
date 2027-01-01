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
