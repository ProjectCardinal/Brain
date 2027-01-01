'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,randomBytes,generateKeyPairSync}=require('node:crypto');
const {once}=require('node:events');
const {openDatabase}=require('../db');
const {createCardinal}=require('../app');
const {createClient}=require('../client');

test('Floor 88 isolates signed sessions and denies remote charts, then restores access',async t=>{
  const db=openDatabase(':memory:');
  const secret=()=>randomBytes(32).toString('hex');
  const nodeSecrets={admin:secret(),main:secret()};
  const core=createCardinal({db,nodeSecrets,approvalSecret:secret(),neuronKey:generateKeyPairSync('ed25519').privateKey});
  core.hydrate();
  const server=core.app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();});
  const main=createClient({baseUrl:'http://127.0.0.1:'+server.address().port,node:'main',nodeKey:nodeSecrets.main});
  async function join(username) {
    const uuid=randomUUID();
    await main.post('/internal/neuron/admit',{uuid,username});
    const challenge=Buffer.concat([Buffer.from([2]),randomBytes(32)]),nonce=challenge.subarray(1).toString('hex');
    await main.neuronLink(uuid,challenge);
    await main.post('/internal/neuron/mods',{uuid,nonce,floorPolicy:1,mods:[{id:'neuron',name:'Neuron',version:'26.4'}]});
    return {uuid,send:(op,body)=>main.post('/internal/neuron/'+op,{uuid,nonce,...body}),move:fields=>main.post('/internal/neuron/floor-policy',{uuid,nonce,...fields}),
      act:(op,args)=>main.realm(uuid,nonce,op,args),
      map:(op,floor,at=1)=>main.cartography(uuid,challenge,{position:{floor:at,scope:'floor',x:0,z:0},request:{v:1,op,floor,scope:'floor'}})};
  }
  const a=await join('Walker'),b=await join('Friend');
  await assert.rejects(a.map('open',1),{status:403});
  await assert.rejects(a.act('inbox'),{status:403});
  await b.move({world:'world',floor:1});
  await assert.rejects(a.move({world:'backrooms',nonce:secret()}),{status:409});
  await assert.rejects(a.move({world:'backrooms',floor:1}),{status:409});
  assert.deepEqual(await a.move({world:'backrooms'}),{v:1,floor:88,atlas:false,social:false,chat:false,publishing:false,shader:'greyscale'});
  const decode=result=>JSON.parse(Buffer.from(result.frame,'base64'));
  const party=[{name:'Friend',hp:10}];
  const stage=decode(await a.send('stage',{definition:{world:'minecraft:overworld',party,
    panels:[{template:'party',id:'members',title:'Members',rows:[]}]}}));
  assert.deepEqual(stage.party,[]);
  assert.deepEqual(stage.panels,[]);
  assert.deepEqual(decode(await a.send('vitals',{definition:{party}})).party,[]);
  for(const op of ['visit','open','pin','publish','copy','claim','study'])
    await assert.rejects(a.map(op,1),{status:403});
  for(const op of ['inbox','invite','trade','exhibit','museum','bestiary'])
    await assert.rejects(a.act(op),{status:403});
  await assert.rejects(b.act('invite',{to:a.uuid,kind:'party'}),{status:403});
  await assert.rejects(b.map('open',88),{status:403});
  await assert.rejects(b.map('visit',1,88),{status:403});
  const restored=await a.move({world:'spawn',floor:1});
  assert.ok(restored.chat&&restored.atlas&&restored.social&&restored.publishing&&restored.shader==='none');
  assert.ok((await a.map('open',1)).frame);
  await b.act('invite',{to:a.uuid,kind:'party'});
  await a.act('inbox');
});
