'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {openDatabase}=require('../db');
const {createCardinal}=require('../app');
const {createClient}=require('../client');
const {SKILL_TREE,masterySnapshot,trainWeapon}=require('../skills');
const {generalSnapshot,spendGeneral}=require('../general');

test('one shared budget, both sides of a join, and a bounded full graph',()=>{
  const p={skills:new Map()};
  const snapshot=()=>generalSnapshot(p,masterySnapshot(p));
  const spend=(node,id='vitality')=>spendGeneral(p,snapshot(),{id,node});
  assert.equal(snapshot().points,1);
  assert.equal(spend(0),false);
  assert.equal(spend(1,'unknown'),false);
  assert.equal(spend(1),true);
  assert.equal(spend(1,'strength'),false);
  p.skills.set('archery_basics',{level:7,xp:0});
  p.skills.set('iron_sword_basics',{level:8,xp:0});
  assert.equal(snapshot().points,1);
  assert.equal(spend(1),false);
  assert.equal(spend(2),true);
  for (const n of SKILL_TREE) p.skills.set(n.id,{level:1000,xp:0});
  assert.equal(spend(4),false);
  assert.equal(spend(3),true);
  assert.equal(spend(4),true);
  for(const t of snapshot().tracks) for(let n=1;n<=t.nodes.length;n++)
    if(!t.owned.includes(n)) assert.ok(spend(n,t.id));
  assert.equal(snapshot().points,0);
  const full={v:2,sequence:500,trees:masterySnapshot(p),general:snapshot()};
  assert.ok(Buffer.byteLength(JSON.stringify(full))<=16384);
});

test('all nine secrets are private and all visible graph edges resolve',()=>{
  const empty=masterySnapshot({skills:new Map()});
  const all=masterySnapshot({skills:new Map(SKILL_TREE.map(s=>[s.id,{level:1000,xp:0}]))});
  assert.equal(all.length,3);
  for(const skill of SKILL_TREE.filter(s=>s.unique)) {
    const raw=JSON.stringify(empty);
    assert.equal(raw.includes(skill.name),false);
    assert.equal(raw.includes(skill.id),false);
  }
  for (const t of all) {
    assert.equal(t.nodes.filter(n=>n.unique).length,3);
    assert.ok(t.nodes.some(n=>n.requires?.length>=2));
    assert.ok(t.nodes.every(n=>!("x" in n) && !("y" in n)));
    const shared=t.nodes.find(n=>n.requires?.length===2);
    const parents=shared.requires.map(key=>t.nodes.find(n=>n.id===key));
    assert.ok(parents[0].requires.some(id=>parents[1].requires.includes(id)));
    for(const n of t.nodes) {
      assert.ok(!('condition' in n));
      if (n.unique) {
        assert.ok(!('requires' in n) && !('at' in n) && !('masteryReq' in n));
      } else assert.ok(n.requires.every(key=>t.nodes.some(other=>other.id===key)));
    }
  }
  assert.ok(Buffer.byteLength(JSON.stringify({v:2,sequence:123,trees:all}))<=16384);
});

test('the same prerequisites control training and the transmitted fork and join',()=>{
  const player={skills:new Map([['iron_sword_basics',{level:519,xp:80}]])};
  const sword=()=>masterySnapshot(player).find(t=>t.id==='sword').nodes;
  trainWeapon(player,'sword');
  const join=sword().find(n=>n.id==='light_sword_spec');
  assert.deepEqual([...join.requires].sort(),['agility_training','horizontal_arc']);
  for (const parent of join.requires) {
    assert.deepEqual(sword().find(n=>n.id===parent).requires,['iron_sword_basics']);
    assert.ok(player.skills.has(parent));
  }
  assert.equal(join.unlocked,false);
  assert.equal(join.at,520);
  trainWeapon(player,'sword');
  assert.equal(sword().find(n=>n.id===join.id).unlocked,true);
});

test('first claimant owns each hidden skill across sessions and reaction winner can change',async t=>{
  const db=openDatabase(':memory:');
  const secret=crypto.randomBytes(32).toString('hex');
  const brain=createCardinal({db,secret,neuronKey:crypto.generateKeyPairSync('ed25519').privateKey});
  brain.hydrate();
  const server=brain.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>{ server.close();db.close(); });
  const client=createClient({baseUrl:'http://127.0.0.1:'+server.address().port,secret});
  const route='/internal/neuron/';
  const catalogue=await client.get('/skills/tree');
  assert.ok(!catalogue.some(s=>s.unique));
  async function login(username) {
    const uuid=crypto.randomUUID();
    const {lease}=await client.post(route+'admit',{uuid,username});
    const challenge=Buffer.concat([Buffer.from([2]),crypto.randomBytes(32)]);
    await client.neuronLink(uuid,challenge);
    await client.neuronMods(uuid,challenge,[{id:'neuron',name:'Neuron',version:'26.4'}]);
    const player=brain.registry.getByUuid(uuid);
    for (const key of ['iron_sword_basics','archery_basics','claymore_basics'])
      player.skills.set(key,{level:1000,xp:0});
    let seq=0;
    const read=async (weapon,feat)=>{
      const packet=await client.mastery(uuid,challenge,weapon,weapon?++seq:undefined,feat);
      const data=JSON.parse(Buffer.from(packet.frame,'base64'));
      assert.equal(data.v,2);
      return data.trees.flatMap(t=>t.nodes.filter(n=>n.unique).map(n=>n.id)).sort();
    };
    const react=async ms=>{
      for(let i=0;i<5;i++) await client.post('/players/'+uuid+'/combat/reaction',{reactionMs:ms});
    };
    return {uuid,read,react,quit:()=>client.post(route+'release',{uuid,lease})};
  }
  const a=await login('Alpha');
  assert.deepEqual(await a.read(),[]);
  await assert.rejects(a.read('archery','critical_health'),{status:400});
  assert.deepEqual(await a.read('sword'),['needle_rain']);
  assert.deepEqual(await a.read('sword','critical_health'),['last_light','needle_rain']);
  await a.read('claymore','plunge');
  await a.read('archery','long_range');
  await a.react(250);
  assert.deepEqual(await a.read(),SKILL_TREE.filter(s=>s.unique).map(s=>s.id).sort());
  const b=await login('Beta');
  await b.react(180);
  assert.equal((await a.read()).includes('dual_blades'),false);
  await a.quit();
  for(const [weapon,feat] of [['sword','critical_health'],['claymore','plunge'],['archery','long_range']])
    assert.deepEqual(await b.read(weapon,feat),['dual_blades']);
  const restored=createCardinal({db,secret});
  restored.hydrate();
  for(const s of SKILL_TREE.filter(s=>s.unique)) {
    const owners=restored.registry.listPlayers().filter(p=>p.skills.has(s.id));
    assert.deepEqual(owners.map(p=>p.uuid),[s.id==='dual_blades'?b.uuid:a.uuid]);
  }
});
