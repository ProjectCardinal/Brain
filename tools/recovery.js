'use strict';
// Work on completed, trusted backup files only. Never touch the live database or start a public listener.
const fs=require('node:fs');
const {join,dirname,resolve,basename}=require('node:path');
const {once}=require('node:events');
const {tmpdir}=require('node:os');
const {randomBytes,randomUUID,generateKeyPairSync,createHash}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {openDatabase}=require('../Cardinal/db');
const {createCardinal}=require('../Cardinal/app');
const {createClient}=require('../Cardinal/client');

function check(ok) {if(!ok) throw new Error('Checkpoint validation failed');}
function sibling(root,name) {
  check(typeof name==='string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,190}$/.test(name) && basename(name)===name);
  const path=join(root,name);
  const info=fs.lstatSync(path);
  check(info.isFile() && info.size>0);
  return path;
}
async function digest(path) {
  const hash=createHash('sha256');
  for await(const block of fs.createReadStream(path)) hash.update(block);
  return hash.digest('hex');
}
async function pair(file,brain,world) {
  const root=dirname(resolve(file));
  check(brain!==world);
  const manifest={version:1,created:new Date().toISOString()};
  for(const [kind,name] of [['brain',brain],['world',world]]) {
    manifest[kind]={name,sha256:await digest(sibling(root,name))};
  }
  fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
}

async function drill(file) {
  const start=performance.now();
  const root=dirname(resolve(file));
  check(fs.lstatSync(file).size<4096);
  const manifest=JSON.parse(fs.readFileSync(file,'utf8'));
  check(manifest.version===1 && manifest.brain.name!==manifest.world.name);
  const snapshot=sibling(root,manifest.brain.name);
  check(await digest(sibling(root,manifest.world.name))===manifest.world.sha256);
  const temp=fs.mkdtempSync(join(tmpdir(),'cardinal-restore-'));
  let server,db;
  try {
    const copy=join(temp,'brain.sqlite');
    fs.copyFileSync(snapshot,copy,fs.constants.COPYFILE_EXCL);
    check(await digest(copy)===manifest.brain.sha256);
    const raw=new DatabaseSync(copy,{readOnly:true});
    try {
      check(raw.prepare('PRAGMA quick_check').get().quick_check==='ok');
      check(raw.prepare('PRAGMA user_version').get().user_version>0);
      check(!raw.prepare('PRAGMA foreign_key_check').get());
    } finally {raw.close();}
    const boot=performance.now();
    db=openDatabase(copy);
    const main=randomBytes(32).toString('hex');
    const core=createCardinal({db,nodeSecrets:{main},neuronKey:generateKeyPairSync('ed25519').privateKey});
    core.hydrate();
    server=core.app.listen(0,'127.0.0.1');
    await once(server,'listening');
    const probe=createClient({baseUrl:'http://127.0.0.1:'+server.address().port,node:'main',nodeKey:main});
    const uuid=randomUUID(),challenge=Buffer.concat([Buffer.from([2]),randomBytes(32)]);
    check((await probe.get('/health')).status==='ok');
    await probe.post('/internal/neuron/admit',{uuid,username:'QA'+randomBytes(6).toString('hex')});
    await probe.neuronLink(uuid,challenge);
    check((await probe.neuronMods(uuid,challenge,[{id:'neuron',name:'Neuron',version:'26.4'}])).allowed);
    const end=performance.now();
    return {schema:db.schemaVersion,authenticated:true,brainBootAndLoginMs:Math.ceil(end-boot),totalMs:Math.ceil(end-start)};
  } finally {
    try {if(server?.listening) await new Promise(resolve=>server.close(resolve));}
    finally {
      try {db?.close();}
      finally {fs.rmSync(temp,{recursive:true,force:true,maxRetries:3});}
    }
  }
}

async function main([op,file,...rest]) {
  if(op==='pair' && rest.length===2) return pair(file,...rest);
  if(op==='drill' && !rest.length) return console.log(JSON.stringify(await drill(file)));
  throw Error();
}
if(require.main===module) main(process.argv.slice(2)).catch(()=>{
  console.error('Recovery check failed. Verify backup files, manifest, schema and free space.');
  process.exitCode=1;
});
module.exports={pair,drill};
