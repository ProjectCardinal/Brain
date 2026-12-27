// Private, ephemeral test node. Only the child process pipe accepts requests.
const { openDatabase } = require('../../Cardinal/db');
const { createCardinal } = require('../../Cardinal/app');
const { createClient } = require('../../Cardinal/client');
const { modReceiver } = require('../../Cardinal/neuron');
const floor = require('../../SAODungeonServer/example-scene/floor_99.json');
const crypto = require('node:crypto');
const db = openDatabase(':memory:');
const secret = crypto.randomBytes(32).toString('hex');
console.log = console.error;
const brain = createCardinal({ db, secret, neuronKey: crypto.generateKeyPairSync('ed25519').privateKey });
brain.hydrate();
const server = brain.app.listen(0, '127.0.0.1', async () => {
  const client = createClient({baseUrl:'http://127.0.0.1:'+server.address().port,secret});
  const receive = modReceiver();
  const reply = value => process.stdout.write(JSON.stringify(value)+'\n');
  let uuid, challenge;
  try {
    for await (const line of require('node:readline').createInterface({input:process.stdin})) {
      const [command, data] = line.split(' ');
      if (command === 'init') {
        uuid = data;
        await client.post('/players',{uuid,username:'FloorTest'});
        await client.post('/players/'+uuid+'/join',{node:'main'});
        await client.registerScene(floor);
        reply((await client.neuronIdentity()).hello.toString('base64'));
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
      } else if (command === 'stage') {
        reply((await client.stage(uuid,challenge,require('../../SAODungeonServer/example-scene/stage.json'))).frame);
      } else if (command === 'mastery') {
        let seq=0, progress;
        for (const [weapon,hits] of [['sword',12],['archery',21],['claymore',6]]) {
          for (let i=0;i<hits;i++) progress=await client.mastery(uuid,challenge,weapon,++seq);
        }
        reply(progress.frame);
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
