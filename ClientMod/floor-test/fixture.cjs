// Private, ephemeral test node. Only the child process pipe accepts requests.
const { openDatabase } = require('../../Cardinal/db');
const { createCardinal } = require('../../Cardinal/app');
const { createClient } = require('../../Cardinal/client');
const { modReceiver } = require('../../Cardinal/neuron');
const floor = require('../../SAODungeonServer/example-scene/floor_99.json');
const crypto = require('node:crypto');
const db = openDatabase(':memory:',{mapSites:require('./atlas-sites.json')});
const newKey = () => crypto.randomBytes(32).toString('hex');
const nodeSecrets = {main:newKey(), admin:newKey()};
console.log = console.error;
const studioDemo = process.argv.includes('--studio');
const approvalSecret = studioDemo ? newKey() : undefined;
const brain = createCardinal({ db, nodeSecrets, approvalSecret, neuronKey: crypto.generateKeyPairSync('ed25519').privateKey,
  studioEnabled: studioDemo, environment: studioDemo ? 'development' : 'test' });
brain.hydrate();
const server = brain.app.listen(0, '127.0.0.1', async () => {
  const baseUrl='http://127.0.0.1:'+server.address().port;
  const client = createClient({baseUrl,nodeKey:nodeSecrets.main});
  const admin = createClient({baseUrl,node:'admin',nodeKey:nodeSecrets.admin,approval:approvalSecret});
  const receive = modReceiver();
  const reply = value => process.stdout.write(JSON.stringify(value)+'\n');
  let uuid, challenge;
  try {
    for await (const line of require('node:readline').createInterface({input:process.stdin})) {
      const [command, data] = line.split(' ');
      if (command === 'init') {
        uuid = data;
        await client.post('/internal/neuron/admit',{uuid,username:'FloorTest'});
        await admin.registerScene(floor);
        reply((await client.neuronIdentity()).hello.toString('base64'));
      } else if (['backrooms','binary','leave'].includes(command)) {
        const world=command==='leave'?'world':'backrooms';
        const rules=await client.post('/internal/neuron/floor-policy',{uuid,nonce:challenge.subarray(1).toString('hex'),world});
        // Preview the operator's alternate rendering without changing the production JSON.
        if(command==='binary') rules.shader='black_white';
        reply(Buffer.from(JSON.stringify(rules)).toString('base64'));
      } else if (command === 'link') {
        challenge = Buffer.from(data,'base64');
        reply((await client.neuronLink(uuid,challenge)).toString('base64'));
      } else if (command === 'mods') {
        const mods = receive(Buffer.from(data,'base64'));
        if (!mods) reply(false);
        else {
          const result = await client.neuronMods(uuid,challenge,mods);
          if (!result.allowed) throw Error('Mod policy rejected');
          reply(true);
        }
      } else if (command==='studio' && studioDemo) {
        const request = JSON.parse(Buffer.from(data,'base64'));
        // Only this isolated, in-memory test player has system authority.
        if (request.op === 'open') await admin.post('/internal/authority/grant',{
          uuid,authority:require('../../Cardinal/game').THRESHOLD
        });
        reply(await client.post('/internal/neuron/studio',{uuid,nonce:challenge.subarray(1).toString('hex'),request}));
      } else if(command==='atlas') {
        const intent=JSON.parse(Buffer.from(data,'base64'));
        const position={floor:1,scope:'floor',x:0,z:0};
        // Replay a walking route using trusted visits. The client receives only real Brain frames.
        if(intent.floor===undefined) {
          const sim={};
          let now=1;
          const act=(pos,op,extra={})=>db.cartography(uuid,{position:pos,request:{v:1,op,...extra}},sim,now+=300);
          for(let i=2;i<=99;i++) {
            const p={...position,floor:i};
            const {delivery}=act(p,'publish');
            db.cartography(uuid,{delivered:delivery.token},sim,now);
          }
          for(const [x,z] of [[-7,0],[-6,3],[-3,3],[-2,4],[0,2],[3,6],[3,8],[5,1],[4,2],
            [0,-9],[0,-5],[-1,-2],[2,-4],[-2,-7],[4,-6]]) {
            for(let i=0;i<=10;i++) act({...position,x:x*i*200,z:z*i*200},'visit');
          }
          act(position,'pin',{at:260,label:'Flank'});
          act(position,'pin',{at:365,label:'Rally'});
        }
        const result=await client.cartography(uuid,challenge,{position,request:intent});
        if(result.delivery) await client.cartography(uuid,challenge,{delivered:result.delivery.token});
        reply(result.frame);
      } else if (command === 'stage') {
        reply((await client.stage(uuid,challenge,require('../../SAODungeonServer/example-scene/stage.json'))).frame);
      } else if (command === 'citadel') {
        reply((await client.stage(uuid,challenge,require('../../SAODungeonServer/encounter').citadel([410,4,308]))).frame);
      } else if (command === 'wardrobe' || command === 'finale') {
        const demo=require('../../SAODungeonServer/encounter');
        const stage=command==='wardrobe' ? demo.wardrobe(uuid) : demo.finisher(uuid,[410,4,309]);
        if(command==='wardrobe') stage.camera=Array.from({length:18},(_,i)=>{
          const angle=i*Math.PI/8;
          return {tick:i*4,at:[410+Math.sin(angle)*3,5.4,305-Math.cos(angle)*3],yaw:i*22.5,pitch:7,line:'Wayfarer   /   Tide cloak'};
        });
        reply((await client.stage(uuid,challenge,stage)).frame);
      } else if (command === 'mastery') {
        // Seed the ephemeral database only. Brain derives the graph from the next real reports.
        const player=brain.registry.getByUuid(uuid);
        for(const [id,level] of [['iron_sword_basics',540],['archery_basics',700],['claymore_basics',350]])
          player.skills.set(id,{level,xp:0});
        let seq=0, progress;
        for (const [weapon,hits] of [['sword',12],['archery',21],['claymore',6]]) {
          for (let i=0;i<hits;i++) progress=await client.mastery(uuid,challenge,weapon,++seq,
            weapon==='archery' && i===hits-1 ? 'long_range' : undefined);
        }
        // Seed a few learned paths via the same validated purchases used by the client.
        for(const [id,count] of [['strength',5],['vitality',4],['defence',2],['stability',1],['dexterity',3]]) {
          for(let node=1;node<=count;node++) {
            const {sequence}=JSON.parse(Buffer.from(progress.frame,'base64'));
            await require('node:timers/promises').setTimeout(165);
            progress=await client.upgrade(uuid,challenge,{id,node,sequence});
          }
        }
        reply(progress.frame);
      } else if (command === 'upgrade') {
        const {upgrade}=JSON.parse(Buffer.from(data,'base64'));
        reply((await client.upgrade(uuid,challenge,upgrade)).frame);
      } else if (command === 'outdoors') {
        const clear=await client.post('/internal/neuron/scene',{uuid,nonce:challenge.subarray(1).toString('hex'),
          command:{action:'CLEAR_SCENE',instanceId:'test_run'}});
        const next=await client.stage(uuid,challenge,{world:'minecraft:overworld',environment:{weather:'clear',time:6000}});
        reply({clear:clear.frames[0],stage:next.frame});
      } else if (command === 'vitals') {
        reply((await client.vitals(uuid,challenge,JSON.parse(Buffer.from(data,'base64')))).frame);
      } else if (command === 'action') {
        reply(await client.action(uuid,challenge,JSON.parse(Buffer.from(data,'base64'))));
      } else {
        const frames=[];
        const sender=client.sceneSender(uuid,challenge,(_,bytes)=>frames.push(bytes.toString('base64')));
        await sender({action:'SYNC_SCENE',dungeonId:'floor_99',instanceId:'test_run',dimension:'minecraft:overworld'});
        reply(frames);
      }
    }
  } finally { server.close(); db.close(); }
});
