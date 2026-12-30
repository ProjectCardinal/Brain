const {openDatabase}=require('../../../../../Cardinal/db');
const {createCardinal}=require('../../../../../Cardinal/app');
const crypto=require('node:crypto');
const db=openDatabase(':memory:');
const secret=crypto.randomBytes(32).toString('hex');
console.log=console.error;
const brain=createCardinal({db,nodeSecrets:{main:secret},neuronKey:crypto.generateKeyPairSync('ed25519').privateKey});
brain.hydrate();
const server=brain.app.listen(0,'127.0.0.1',()=>{
  process.stdout.write('http://127.0.0.1:'+server.address().port+' '+secret+'\n');
});
process.stdin.resume();
process.stdin.on('end',()=>{server.close();db.close();});
