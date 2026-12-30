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
    {skills:[{id:'inspect',name:'Duplicate'}]}, {camera:[{tick:-1,at:[1,2,3]}]},
    {objects:Array(129).fill({})},{zones:[{id:'z',from:[0,0,0],to:[0,1,1]}]},
    {floor:'long'.repeat(200)},{environment:{fog:'#evil'}},{extra:'x'.repeat(30000)}
  ]) assert.throws(()=>stagePacket({...sample,...patch},1));
  const stream=stageStream();
  const legacy={...sample,character:'Scout',choose:1,characters:[{id:'scout',name:'Scout'}]};
  const sync=stream.sync(legacy);
  const sent=JSON.parse(Buffer.from(sync.frame,'base64'));
  for (const key of ['character','characters','choose']) assert.ok(!(key in sent));
  assert.equal(sync.revision,1);
  assert.equal(stream.action({revision:1,action:'op'},1),null);
  assert.equal(stream.action({revision:1,action:'inspect'},1).kind,'object');
  assert.equal(stream.action({revision:1,action:'inspect'},2),null);
  assert.equal(stream.action({revision:1,action:'scout'},300),null);
  stream.sync(sample);
  assert.equal(stream.action({revision:1,action:'inspect'},500),null);
});

test('one player learns all weapon trees independently with prerequisites and a cap',()=>{
  const {trainWeapon,masterySnapshot}=require('../skills');
  const player={skills:new Map()};
  for (let i=0;i<1200;i++) trainWeapon(player,'archery');
  assert.ok(player.skills.has('steady_aim'));
  assert.ok(!player.skills.has('quick_draw'));
  assert.ok(!player.skills.has('horizontal_arc'));
  for (let i=0;i<3000;i++) trainWeapon(player,'claymore');
  for (let i=0;i<10010;i++) trainWeapon(player,'sword');
  assert.ok(player.skills.has('guard_break'));
  assert.ok(player.skills.has('light_sword_spec'));
  assert.ok(!player.skills.has('dual_blades'));
  assert.deepEqual(masterySnapshot(player).map(x=>[x.id,x.level,x.xp]),
    [['sword',1000,0],['archery',120,0],['claymore',300,0]]);
  assert.throws(()=>trainWeapon(player,'scout'),TypeError);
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
    await assert.rejects(client.mastery(uuid,challenge,'archery',1));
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
  for (let i=1;i<=11;i++) await main.mastery(uuid,a.challenge,'sword',i);
  await assert.rejects(main.mastery(uuid,a.challenge,'sword',11),{status:409});
  await assert.rejects(main.mastery(uuid,a.challenge,'archer',12),{status:400});
  const decode=packet=>JSON.parse(Buffer.from(packet.frame,'base64'));
  const start=decode(await main.mastery(uuid,a.challenge,'archery',12));
  assert.equal(start.general.points,1);
  const request={sequence:start.sequence,id:'agility',node:1};
  await assert.rejects(dungeon.upgrade(uuid,a.challenge,request),{status:409});
  const bought=decode(await main.upgrade(uuid,a.challenge,request));
  assert.equal(bought.general.accepted,true);
  assert.equal(bought.general.points,0);
  assert.equal(decode(await main.upgrade(uuid,a.challenge,request)).general.accepted,false);
  const latest=decode(await main.mastery(uuid,a.challenge));
  assert.equal(decode(await main.upgrade(uuid,a.challenge,{...request,sequence:latest.sequence,node:2})).general.accepted,false);
  const sync=await main.stage(uuid,a.challenge,sample);
  const vitals={hp:3595,maxHp:4000,level:16,clock:17000,stunTicks:30,
    party:[{name:'Reed',hp:70,maxHp:100}],cursors:[{uuid,kind:'criminal'}]};
  const pushed=await main.vitals(uuid,a.challenge,vitals);
  assert.equal(pushed.channel,'projectcardinal:vitals');
  assert.deepEqual(JSON.parse(Buffer.from(pushed.frame,'base64')),{v:1,...vitals});
  await assert.rejects(dungeon.vitals(uuid,a.challenge,vitals),{status:409});
  for (const invalid of [{hp:-1},{stunTicks:-1},{stunTicks:1.5},{stunTicks:72001},{clock:24000},{cursors:[{uuid,kind:'invalid'}]},
       {party:Array(9).fill({name:'Reed',hp:0.8})},{maxHp:0}])
    await assert.rejects(main.vitals(uuid,a.challenge,{...vitals,...invalid}),{status:400});
  assert.equal((await main.action(uuid,a.challenge,{revision:sync.revision,action:'examine'})).kind,'button');
  await assert.rejects(dungeon.action(uuid,a.challenge,{revision:sync.revision,action:'inspect'}));
  await main.post(route+'prepare',{uuid,lease:a.lease,target:'dungeon'});
  await main.post(route+'release',{uuid,lease:a.lease});
  const b=await login(dungeon);
  await assert.rejects(main.post(route+'release',{uuid,lease:a.lease}));
  await assert.rejects(main.stage(uuid,a.challenge,sample));
  const current=await dungeon.stage(uuid,b.challenge,sample);
  assert.equal(current.channel,'projectcardinal:stage');
  await assert.rejects(dungeon.action(uuid,b.challenge,{revision:1,action:'scout'}));
  await assert.rejects(main.mastery(uuid,a.challenge,'sword',13),{status:409});
  const packet=await dungeon.mastery(uuid,b.challenge,'claymore',1);
  const {trees,general}=decode(packet);
  assert.deepEqual(general.tracks.find(t=>t.id==='agility').owned,[1]);
  assert.deepEqual(trees.map(x=>[x.level,x.xp]),[[1,10],[0,10],[0,10]]);
  assert.equal((await dungeon.action(uuid,b.challenge,{revision:1,action:'examine'})).kind,'button');
  await dungeon.post(route+'release',{uuid,lease:b.lease});
  await assert.rejects(dungeon.stage(uuid,b.challenge,sample));
  await assert.rejects(dungeon.post(route+'admit',profile));
  const restored=createCardinal({db,secret});
  restored.hydrate();
  const player=restored.registry.getByUuid(uuid);
  assert.deepEqual(require('../skills').masterySnapshot(player),trees);
  assert.deepEqual(player.skills.get('general_agility_1'),{level:1,xp:0});
  assert.equal(db.loadPlayers().length,1);
});
