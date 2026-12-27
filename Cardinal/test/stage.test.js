'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {openDatabase}=require('../db');
const {createCardinal}=require('../app');
const {createClient}=require('../client');
const {stagePacket,stageStream}=require('../stage');
const sample=require('../../SAODungeonServer/example-scene/stage.json');

test('stage bounds, duplicate action IDs and path rejection',()=>{
  for(const patch of [
    {world:'../floor'}, {objects:[{id:'x',model:'../pack',at:[1,2,3]}]},
    {characters:[{id:'inspect',name:'Forgery'}]}, {camera:[{tick:-1,at:[1,2,3]}]},
    {objects:Array(129).fill({})},{zones:[{id:'z',from:[0,0,0],to:[0,1,1]}]},
    {floor:'long'.repeat(200)},{environment:{fog:'#evil'}},{extra:'x'.repeat(30000)}
  ]) assert.throws(()=>stagePacket({...sample,...patch},1));
  const stream=stageStream();
  const sync=stream.sync(sample);
  assert.equal(sync.revision,1);
  assert.equal(stream.action({revision:1,action:'op'},1),null);
  assert.equal(stream.action({revision:1,action:'inspect'},1).kind,'object');
  assert.equal(stream.action({revision:1,action:'inspect'},2),null);
  const update=stream.action({revision:1,action:'scout'},300).update;
  assert.equal(JSON.parse(Buffer.from(update.frame,'base64')).character,'Scout');
  assert.equal(stream.action({revision:1,action:'scout'},500),null);
});

test('signed main to dungeon handover, stale quit, stage and action isolation', async t=>{
  const db=openDatabase(':memory:');
  const secret=crypto.randomBytes(32).toString('hex');
  const brain=createCardinal({db,secret,neuronKey:crypto.generateKeyPairSync('ed25519').privateKey});
  brain.hydrate();
  const server=brain.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>{server.close(); db.close();});
  const baseUrl='http://127.0.0.1:'+server.address().port;
  const main=createClient({baseUrl,secret}), dungeon=createClient({baseUrl,secret,node:'dungeon'});
  const uuid=crypto.randomUUID(), profile={uuid,username:'Sampler'};
  const route='/internal/neuron/';
  const login=async client=>{
    const {lease}=await client.post(route+'admit',profile);
    const challenge=Buffer.concat([Buffer.from([2]),crypto.randomBytes(32)]);
    await client.neuronLink(uuid,challenge);
    await assert.rejects(client.stage(uuid,challenge,sample));
    const report=await client.neuronMods(uuid,challenge,[{id:'neuron',name:'Neuron',version:'26.4'}]);
    assert.ok(report.allowed);
    return {lease,challenge};
  };
  const a=await login(main);
  await assert.rejects(main.post('/players/'+uuid+'/join',{node:'main'}),{status:409});
  await assert.rejects(main.post('/players/'+uuid+'/quit',{}),{status:409});
  await assert.rejects(main.post('/internal/transfer-token',{uuid}),{status:409});
  await assert.rejects(dungeon.post(route+'admit',profile));
  await assert.rejects(main.post(route+'admit',profile));
  const sync=await main.stage(uuid,a.challenge,sample);
  await assert.rejects(dungeon.action(uuid,a.challenge,{revision:sync.revision,action:'inspect'}));
  await main.post(route+'prepare',{uuid,lease:a.lease,target:'dungeon'});
  await main.post(route+'release',{uuid,lease:a.lease});
  const b=await login(dungeon);
  await assert.rejects(main.post(route+'release',{uuid,lease:a.lease}));
  await assert.rejects(main.stage(uuid,a.challenge,sample));
  const current=await dungeon.stage(uuid,b.challenge,sample);
  assert.equal(current.channel,'projectcardinal:stage');
  const picked=await dungeon.action(uuid,b.challenge,{revision:1,action:'scout'});
  assert.equal(picked.update.revision,2);
  await dungeon.post(route+'release',{uuid,lease:b.lease});
  await assert.rejects(dungeon.stage(uuid,b.challenge,sample));
  await assert.rejects(dungeon.post(route+'admit',profile));
});
