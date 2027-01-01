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

async function cluster(t, options={}) {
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
    const core = createCardinal({db, nodeSecrets, approvalSecret, neuronKey, ...options, clock:()=>(state.fixedTime ?? Date.now())+state.offset});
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

for (const options of [{environment:'production',studioEnabled:true},{environment:'development'}]) {
  test('studio closed unless development and explicitly enabled '+options.environment,async t=>{
    const c=await cluster(t,options);
    assert.equal((await c.admin.get('/health')).studioAvailable,false);
    const {uuid,challenge}=await login(c.main,user());
    const operator=createClient({baseUrl:c.baseUrl,node:'admin',nodeKey:nodeSecrets.admin,approval:approvalSecret});
    await operator.post('/internal/authority/grant',{uuid,authority:999});
    await assert.rejects(c.main.post(route+'studio',{uuid,nonce:challenge.subarray(1).toString('hex'),request:{v:1,op:'open'}}),{status:404});
  });
}

test('studio requires live System authority, supports all six types and rejects stale edits',async t=>{
  const c=await cluster(t,{environment:'development',studioEnabled:true});
  assert.equal((await c.admin.get('/health')).studioAvailable,true);
  const profile=user();
  const {uuid,challenge}=await login(c.main,profile);
  const operator=createClient({baseUrl:c.baseUrl,node:'admin',nodeKey:nodeSecrets.admin,approval:approvalSecret});
  const grant=authority=>operator.post('/internal/authority/grant',{uuid,authority});
  const request=(op,extra={})=>{
    c.offset+=300;
    return c.main.post(route+'studio',{uuid,nonce:challenge.subarray(1).toString('hex'),request:{v:1,op,...extra}});
  };
  await assert.rejects(request('open',{authority:999}),{status:403});
  await grant(10);
  await assert.rejects(request('open'),{status:403});
  await grant(999);
  assert.deepEqual((await request('open')).entries,[]);
  c.offset-=300;
  await assert.rejects(request('list'),{status:429});
  const save=(kind,fields)=>request('save',{entry:{kind,name:'Test '+kind,id:'test_'+kind,revision:0,...fields}});
  const boss={floor:1,partySize:4,boss:'test_mob'};
  assert.equal((await save('dungeon',boss)).ok,false);
  assert.equal((await save('skill',{icon:'paper',power:1,cooldown:1,commands:[]})).ok,false);
  assert.equal((await save('item',{material:'stone',damage:-1})).ok,false);
  const sword={material:'iron_sword',damage:7};
  const definitions={item:sword,accessory:{material:'feather',slot:'back',bonus:2},
    armor:{material:'golden_boots',slot:'feet',defense:3},skill:{icon:'paper',power:15,cooldown:4},
    mob:{species:'zombie',health:125,damage:10},dungeon:boss};
  for (const [kind,fields] of Object.entries(definitions)) assert.equal((await save(kind,fields)).ok,true);
  assert.equal((await save('item',sword)).ok,false);
  assert.equal((await save('item',{...sword,revision:1,damage:8})).ok,true);
  const sample={kind:'item',id:'test_item',revision:2};
  assert.equal((await request('give',{...sample,uuid:randomUUID()})).ok,false);
  assert.equal((await request('give',sample)).sample.damage,8);
  assert.equal((await request('list')).entries.length,6);
  await grant(0);
  await assert.rejects(request('give',sample),{status:403});
  await c.open();
  assert.equal(c.db.studio.find('item','test_item').revision,2);
  assert.equal(c.db.listAudit({playerUuid:uuid}).filter(e=>e.action==='studio.save').length,7);
});

test('a signed chart crosses players, survives restart and can only be claimed once',async t=>{
  const c=await cluster(t);
  const author=user(),reader={...user(),username:'MapReader'};
  const a=await login(c.main,author), b=await login(c.main,reader);
  const position={floor:1,scope:'floor',x:0,z:0};
  const call=(p,op,extra={})=>{
    c.offset+=200;
    return c.main.cartography(p.uuid,p.challenge,{position,request:{v:1,op},...extra});
  };
  const frame=r=>JSON.parse(Buffer.from(r.frame,'base64'));
  await assert.rejects(call({...a,challenge:b.challenge},'publish'),{status:409});
  await assert.rejects(call(a,'publish',{request:{v:2,op:'publish'}}),{status:400});
  const first=await call(a,'publish');
  assert.equal(frame(first).level,2);
  const receipt=first.delivery.token;
  assert.ok(!JSON.stringify(frame(first)).includes(receipt));
  assert.equal((await call(a,'open')).delivery.token,receipt);
  await c.main.cartography(a.uuid,a.challenge,{delivered:receipt});
  assert.ok(!(await call(a,'publish')).delivery);
  const here={...position,x:9664,z:1312};
  assert.equal(frame(await call(b,'open',{position:here})).marks[0].name,'Tolbana');
  const learned=frame(await call(b,'claim',{receipt,position:{...position,floor:2}}));
  assert.equal(learned.floor,1);
  assert.equal(learned.level,1);
  assert.equal(learned.edition.required,50);
  assert.deepEqual(learned.marks.map(p=>p.name),['Town of Beginnings','Tolbana']);
  assert.equal((await call(a,'claim',{receipt})).spent,true);
  await c.main.post(route+'release',{uuid:b.uuid,lease:b.lease});
  await c.open();
  const rejoined=await login(c.main,reader);
  assert.equal(frame(await call(rejoined,'open',{position:here})).marks.length,2);
  assert.equal((await call(rejoined,'claim',{receipt})).spent,true);
});

test('completed introductions survive a restart and belong to one player',async t=>{
  const c=await cluster(t), u=user();
  const {uuid,challenge,lease}=await login(c.main,u);
  const intro={world:'minecraft:overworld',cinematic:{id:'citadel',skip:'after_first',protect:true},
    camera:[{tick:0,at:[0,64,0]},{tick:6000,at:[80,64,0]}]};
  const play=async p=>{
    const {frame}=await c.main.stage(p.uuid,p.challenge,intro);
    return JSON.parse(Buffer.from(frame,'base64')).cinematic.skippable;
  };
  assert.equal(await play({uuid,challenge}),false);
  await assert.rejects(c.dungeon.cinematicEnd(uuid,challenge,1));
  assert.deepEqual(await c.main.cinematicEnd(uuid,challenge,1),{recorded:true});
  await c.main.post(route+'release',{uuid,lease});
  await c.open();
  assert.equal(await play(await login(c.main,u)),true);
  assert.equal(await play(await login(c.main,user())),false);
});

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
  // Use the injected server clock. Real HTTP scheduling may exceed this window on a busy host.
  c.fixedTime=Date.now();
  await assert.rejects(c.main.action(uuid,valid,{id:'absent',revision:1}),{status:409});
  c.fixedTime+=149;
  await assert.rejects(c.main.action(uuid,valid,{id:'absent',revision:1}),{status:429});
  c.fixedTime+=1;
  await assert.rejects(c.main.action(uuid,valid,{id:'absent',revision:1}),{status:409});
});

test('approved changes are isolated and persist along with equipment and proficiency',async t=>{
  const c=await cluster(t), profile=user(), {uuid}=profile;
  await c.admin.post('/players',profile);
  const operator=createClient({baseUrl:c.baseUrl,node:'admin',nodeKey:nodeSecrets.admin,approval:approvalSecret});
  const grant='/internal/authority/grant';
  await assert.rejects(c.admin.post(grant,{uuid,authority:9}),{status:403});
  await assert.rejects(c.main.post(grant,{uuid,authority:9}),{status:403});
  await operator.post(grant,{uuid,authority:9});
  await operator.post('/internal/capabilities/grant',{uuid,capability:'player.inspect'});
  const item=await c.admin.post('/items',{itemname:'Trial Sword',maxcount:1,unique:true,tags:['sword','light']});
  const path='/players/'+uuid;
  await c.admin.post(path+'/inventory/grant',{itemId:item.internalId,count:1});
  await c.admin.post(path+'/equipment/equip',{slot:'mainHand',itemId:item.internalId});
  await assert.rejects(c.admin.post(path+'/equipment/equip',{slot:'offHand',itemId:item.internalId}),{status:403});
  await c.admin.post(path+'/proficiency',{weaponType:'bow',amount:20});
  await assert.rejects(c.admin.post(path+'/skills/unlock',{skillId:'dual_blades'}),{status:409});
  await c.open();
  const player=c.core.registry.getByUuid(uuid);
  assert.equal(player.authority,9);
  assert.equal(player.proficiency.get('bow'),20);
  assert.equal(player.equipment.mainHand,item.internalId);
  assert.ok(player.capabilities.has('player.inspect'));
});

test('scoped panel reads, command allowlist, stale descriptors and receipts',async t=>{
  const c=await cluster(t), {uuid,challenge}=await login(c.main,user());
  const session={uuid,nonce:challenge.subarray(1).toString('hex')};
  const d=await c.main.post(route+'panel',session);
  const request={actionId:'player.profile.open',descriptorRevision:d.revision,requestId:randomUUID()};
  const run=extra=>c.main.post(route+'panel-action',{...session,request:{...request,...extra}});
  await assert.rejects(run({authority:999}),{status:403});
  c.offset+=200;
  await assert.rejects(run({actionId:'item.summon'}),{status:403});
  c.offset+=200;
  assert.equal((await run()).data.displayname,'RelayTest');
  c.offset+=200;
  assert.equal((await run()).replayed,true);
  c.offset+=200;
  await assert.rejects(run({descriptorRevision:d.revision+1}),{status:409});
});

test('floor bounds, blend ring and resumable stamp store',async t=>{
  const c=await cluster(t);
  const plan=await c.main.get('/internal/worldgen/floor/1/anchors?blendWidth=16');
  assert.equal(plan.floor,1);
  assert.ok(plan.anchors.length>=16);
  assert.equal(plan.anchors[0].blendRing.blendWidthBlocks,16);
  await assert.rejects(c.main.get('/internal/worldgen/floor/101/anchors'),{status:400});
  const {createStampStore,blendHeight}=require('../worldgen');
  assert.equal(blendHeight(90,70,8,16),80);
  const file=join(mkdtempSync(join(tmpdir(),'stamps-')),'state.json');
  t.after(()=>rmSync(require('node:path').dirname(file),{recursive:true,force:true}));
  createStampStore(file).markInProgress('anchor');
  assert.ok(createStampStore(file).needsStamp('anchor'));
  createStampStore(file).markStamped('anchor');
  assert.ok(!createStampStore(file).needsStamp('anchor'));
});

test('migration unifies both v3 lineages, rejects future writers and is repeatable',t=>{
  const {DatabaseSync}=require('node:sqlite');
  const {MIGRATIONS,SCHEMA_VERSION}=require('../db');
  const dir=mkdtempSync(join(tmpdir(),'lineage-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for (const name of ['profiling','equipment']) {
    const path=join(dir,name+'.sqlite');
    const raw=new DatabaseSync(path);
    for (const version of [1,2,name==='profiling'?3:7]) MIGRATIONS.find(m=>m.version===version).up(raw);
    raw.exec('PRAGMA user_version=3');
    if (name==='equipment') raw.exec("INSERT INTO players(id,uuid,username,displayname,updated_at,panel_revision) VALUES (1,'persist','Saved','Saved',1,8)");
    raw.close();
    for (let i=0;i<2;i++) {
      const db=openDatabase(path);
      assert.equal(db.schemaVersion,SCHEMA_VERSION);
      assert.ok(db.profiling && db.advancedProfiling && db.ownership);
      if (name==='equipment') assert.equal(db.loadPlayers()[0].panelRevision,8);
      db.close();
    }
    const check=new DatabaseSync(path);
    assert.deepEqual(check.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.equal(check.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    check.exec('PRAGMA user_version=1000');
    check.close();
    assert.throws(()=>openDatabase(path),/newer/);
  }
});

test('operator scene publication and linked reads stay separate across floors',async t=>{
  const c=await cluster(t);
  const floor=require('../../SAODungeonServer/example-scene/floor_99.json');
  await assert.rejects(c.main.registerScene(floor),{status:403});
  assert.equal((await c.admin.registerScene(floor)).id,floor.id);
  const profile=user();
  const a=await login(c.main,profile);
  const scene=(client,session)=>client.post(route+'scene',{
    uuid:session.uuid,nonce:session.challenge.subarray(1).toString('hex'),
    command:{action:'SYNC_SCENE',dungeonId:floor.id,instanceId:'trial',dimension:'minecraft:overworld'}
  });
  assert.ok((await scene(c.main,a)).frames.length);
  await c.main.post(route+'prepare',{uuid:a.uuid,lease:a.lease,target:'dungeon'});
  const b=await login(c.dungeon,profile);
  await assert.rejects(scene(c.main,a),{status:409});
  assert.ok((await scene(c.dungeon,b)).frames.length);
});

test('HTTP envelope rejects body changes, old timestamps and nonlocal plaintext configuration',async t=>{
  const c=await cluster(t);
  const raw=JSON.stringify({data:user()});
  const nonce=randomBytes(16).toString('hex');
  const send=async (stamp,body)=>{
    const headers={'content-type':'application/json','x-cardinal-node':'admin','x-cardinal-nonce':nonce,
      'x-cardinal-version':'2','x-cardinal-timestamp':stamp,
      'x-cardinal-signature':signV2(nodeSecrets.admin,stamp,'admin',nonce,'POST','/players',raw)};
    return (await fetch(c.baseUrl+'/players',{method:'POST',body,headers})).status;
  };
  assert.equal(await send(String(Date.now()-60000),raw),403);
  const stamp=String(Date.now());
  assert.equal(await send(stamp,raw+' '),403);
  assert.equal(await send(stamp,raw),201);
  assert.throws(()=>createClient({baseUrl:'http://remote.invalid',nodeKey:key()}));
  assert.throws(()=>nodeKeys('{invalid input'),{message:'Invalid node registry JSON'});
});

test('operator setup is exclusive, produces isolated credentials and checks a real service',async t=>{
  const {initialize}=require('../../scripts/init-config');
  const {readFileSync}=require('node:fs');
  const {parseEnv}=require('node:util');
  const {execFile}=require('node:child_process');
  const {promisify}=require('node:util');
  const dir=mkdtempSync(join(tmpdir(),'operator-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'.env');
  initialize(file);
  assert.throws(()=>initialize(file),{code:'EEXIST'});
  const env=parseEnv(readFileSync(file,'utf8'));
  const registry=nodeKeys(env.CARDINAL_NODE_SECRETS);
  assert.equal(new Set([...registry.values(),env.CARDINAL_ADMIN_APPROVAL_SECRET,
    env.CARDINAL_PROFILING_APPROVAL_SECRET]).size,5);
  const c=await cluster(t);
  const cmd=promisify(execFile);
  const {stdout}=await cmd(process.execPath,[require.resolve('../../scripts/check-health')],{
    env:{...process.env,CARDINAL_URL:c.baseUrl,CARDINAL_NODE_SECRET:nodeSecrets.main}
  });
  assert.equal(stdout.trim(),'Signed health check passed.');
  await assert.rejects(cmd(process.execPath,[require.resolve('../../scripts/check-health')],{
    env:{...process.env,CARDINAL_URL:c.baseUrl,CARDINAL_NODE_SECRET:key()}
  }),{code:1});
});

test('strict dungeon completion requires linked ownership and does not double credit',async t=>{
  const c=await cluster(t), p=user();
  const a=await login(c.main,p);
  const path='/internal/dungeon/complete';
  const reward={floor:99,dungeonId:'floor_99',success:true,idempotencyKey:randomUUID(),
    participants:[{uuid:p.uuid,col:12}]};
  await assert.rejects(c.main.post(path,reward),{status:403});
  await assert.rejects(c.dungeon.post(path,reward),{status:409});
  await c.main.post(route+'prepare',{uuid:p.uuid,lease:a.lease,target:'dungeon'});
  const dest=await login(c.dungeon,p);
  assert.equal((await c.dungeon.post(path,reward)).duplicate,false);
  assert.equal((await c.dungeon.post(path,reward)).duplicate,true);
  assert.equal((await c.admin.get('/players/'+p.uuid)).currency,12);
  await c.dungeon.post(route+'release',{uuid:p.uuid,lease:dest.lease});
  await assert.rejects(c.dungeon.post(path,{...reward,idempotencyKey:randomUUID()}),{status:409});
});

test('all floor plans have safe instance-local file references and unique region IDs',()=>{
  const {loadAnchorsManifest,getFloorWorldgenPlan}=require('../worldgen');
  const manifest=loadAnchorsManifest(), ids=new Set();
  for(let i=1;i<=100;i++){
    const plan=getFloorWorldgenPlan(manifest,i);
    assert.ok(plan.anchors.length);
    for(const a of plan.anchors){
      assert.equal(a.floor,i);
      assert.match(a.schematic,/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*[.]schem$/);
      assert.ok(!ids.has(a.worldGuardRegionId));
      ids.add(a.worldGuardRegionId);
    }
  }
});
