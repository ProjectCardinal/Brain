'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, generateKeyPairSync, randomUUID } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const { openDatabase } = require('../db');
const { createCardinal } = require('../app');
const { createClient } = require('../client');
const { signV2, nodeKeys } = require('../node-auth');

const key = () => randomBytes(32).toString('hex');
const nodeSecrets = {main:key(), dungeon:key(), admin:key()};
const approvalSecret = key();
const neuronKey = generateKeyPairSync('ed25519').privateKey;
const user = () => ({uuid:randomUUID(), username:'RelayTest'});

async function cluster(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cardinal-suite-'));
  const file = join(dir, 'test.sqlite');
  let db, server;
  const state = {offset:0};
  async function close() {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    db?.close();
    db = null;
  }
  t.after(async () => { await close(); rmSync(dir, {recursive:true,force:true}); });
  state.open = async () => {
    await close();
    db = openDatabase(file);
    const core = createCardinal({db, nodeSecrets, approvalSecret, neuronKey, clock:()=>Date.now()+state.offset});
    core.hydrate();
    server = core.app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    Object.assign(state, {baseUrl, db, core});
    for (const [node,nodeKey] of Object.entries(nodeSecrets))
      state[node] = createClient({baseUrl,node,nodeKey});
  };
  await state.open();
  return state;
}

test('strict request signature binds method, URI, body and node, with durable replay protection',async t=>{
  const c = await cluster(t);
  const stamp=String(Date.now()), nonce=randomBytes(16).toString('hex');
  const sig=signV2(nodeSecrets.main,stamp,'main',nonce,'GET','/health','');
  const headers={'x-cardinal-version':'2','x-cardinal-nonce':nonce,'x-cardinal-node':'main',
    'x-cardinal-timestamp':stamp,'x-cardinal-signature':sig};
  const status=async (path,extra={},method='GET')=>(await fetch(c.baseUrl+path,{method,headers:{...headers,...extra}})).status;
  assert.equal(await status('/health?q=1'),403);
  assert.equal(await status('/health',{},'POST'),403);
  assert.equal(await status('/health',{'x-cardinal-node':'dungeon'}),403);
  assert.equal(await status('/health',{'x-cardinal-version':'1'}),403);
  assert.equal(await status('/health'),200);
  await c.open();
  assert.equal(await status('/health'),403);
  await assert.rejects(c.main.post('/players',user()), {status:403});
  await assert.rejects(c.dungeon.get('/players'), {status:403});
  const created = await c.admin.post('/players',{...user(),authority:99});
  assert.equal(created.authority,0);
  assert.throws(()=>nodeKeys({main:key(),unlisted:key()}));
  assert.throws(()=>nodeKeys({main:sig,dungeon:sig}));
});

const route='/internal/neuron/';
const report=[{id:'neuron',name:'Neuron',version:'26.4'}];
async function login(client,profile) {
  const {uuid}=profile;
  const {lease}=await client.post(route+'admit',profile);
  const challenge=Buffer.concat([Buffer.from([2]),randomBytes(32)]);
  await client.neuronLink(uuid,challenge);
  assert.ok((await client.neuronMods(uuid,challenge,report)).allowed);
  return {uuid,lease,challenge};
}

test('one concurrent reservation, durable destination, stale release and restart recovery',async t=>{
  const c=await cluster(t), u=user();
  const {uuid,lease}=await login(c.main,u);
  const prepare=()=>c.main.post(route+'prepare',{uuid,lease,target:'dungeon'});
  const both=await Promise.allSettled([prepare(),prepare()]);
  assert.equal(both.filter(r=>r.status==='fulfilled').length,1);
  await c.main.post(route+'cancel',{uuid,lease});
  await assert.rejects(c.dungeon.post(route+'admit',u),{status:409});
  await prepare();
  await c.main.post(route+'release',{uuid,lease});
  await c.open();
  await assert.rejects(c.main.post(route+'admit',u),{status:409});
  const next=await login(c.dungeon,u);
  await assert.rejects(c.main.post(route+'release',{uuid,lease}),{status:409});
  await assert.rejects(c.dungeon.post(route+'admit',u),{status:409});
  await c.dungeon.post(route+'heartbeat',{uuid,lease:next.lease});
  assert.equal((await c.admin.get('/players/'+uuid)).ownerNode,'dungeon');
  await c.open();
  await assert.rejects(c.dungeon.post(route+'heartbeat',{uuid,lease:next.lease}),{status:409});
  c.offset=121000;
  assert.deepEqual(c.db.ownership.sweep(Date.now()+c.offset),[uuid]);
  c.offset=0;
  await login(c.main,u);
});

test('expired reservation releases destination, transaction faults leave original owner',async t=>{
  const c=await cluster(t), u=user();
  const {uuid,lease}=await login(c.main,u);
  await c.main.post(route+'prepare',{uuid,lease,target:'dungeon'});
  const save=c.db.savePlayer;
  c.db.savePlayer=(player,node)=>{save(player,node);throw Error('fault');};
  await assert.rejects(c.dungeon.post(route+'admit',u),{status:500});
  c.db.savePlayer=save;
  assert.equal(c.db.loadPlayers()[0].owner_node,'main');
  assert.equal(c.core.registry.getByUuid(uuid).ownerNode,'main');
  c.offset=16000;
  await assert.rejects(c.dungeon.post(route+'admit',u),{status:409});
  await c.main.post(route+'heartbeat',{uuid,lease});
  await c.main.post(route+'release',{uuid,lease});
});

test('verified lease, v2, single-use challenge, expiry, rate and cross-session binding',async t=>{
  const c=await cluster(t), u=user(), uuid=u.uuid;
  await c.main.post(route+'admit',u);
  const frame=()=>Buffer.concat([Buffer.from([2]),randomBytes(32)]);
  const unsigned=createClient({baseUrl:c.baseUrl,node:'main',nodeKey:nodeSecrets.main});
  await assert.rejects(unsigned.neuronLink(uuid,frame()),{status:409});
  await assert.rejects(c.main.neuronLink(uuid,Buffer.concat([Buffer.from([1]),randomBytes(32)])),{status:400});
  const expired=frame();
  await c.main.neuronLink(uuid,expired);
  await assert.rejects(c.main.neuronLink(uuid,expired),{status:409});
  c.offset=16000;
  await assert.rejects(c.main.neuronMods(uuid,expired,report),{status:409});
  const valid=frame();
  await c.main.neuronLink(uuid,valid);
  await c.main.neuronMods(uuid,valid,report);
  await assert.rejects(c.main.neuronMods(uuid,valid,report),{status:409});
  await assert.rejects(c.main.mastery(randomUUID(),valid),{status:409});
  await assert.rejects(c.main.action(uuid,valid,{id:'absent',revision:1}),{status:409});
  await assert.rejects(c.main.action(uuid,valid,{id:'absent',revision:1}),{status:429});
});
