'use strict';

// Only deploy a trusted, matching dedicated server distribution and a trusted world backup.
// The runtime directory is supplied by the operator and is never modified.
const fs=require('node:fs');
const path=require('node:path');
const {execFile,spawn}=require('node:child_process');
const {promisify}=require('node:util');
const {createInterface}=require('node:readline');
const net=require('node:net');

function check(condition) {
  if(!condition) throw Error('Invalid rehearsal configuration or failed readiness probe');
}
function port() {
  return new Promise((resolve,reject)=>{
    const listener=net.createServer();
    listener.on('error',reject);
    listener.listen(0,'127.0.0.1',()=>{
      const value=listener.address().port;
      listener.close(()=>resolve(value));
    });
  });
}
async function boot(runtime,archive) {
  check(path.isAbsolute(runtime)&&path.dirname(archive)===process.cwd());
  const home=fs.mkdtempSync(path.join(process.cwd(),'paper-'));
  const java=process.env.CARDINAL_DRILL_JAVA||'java';
  const copy=name=>{
    const file=path.join(runtime,name);
    check(fs.lstatSync(file).isFile());
    fs.copyFileSync(file,path.join(home,name),fs.constants.COPYFILE_EXCL);
  };
  copy('server.jar');copy('eula.txt');
  const eula=fs.readFileSync(path.join(home,'eula.txt'),'utf8');
  check(/^eula=true\s*$/m.test(eula));
  // Prewarmed Paper dependencies are optional. Reject links into any host deployment.
  for(const name of ['cache','libraries','versions']) {
    const from=path.join(runtime,name);
    if(fs.existsSync(from)) fs.cpSync(from,path.join(home,name),{recursive:true,filter:file=>{
      const stat=fs.lstatSync(file);
      check(stat.isFile()||stat.isDirectory());
      return true;
    }});
  }
  await promisify(execFile)(java,[path.join(__dirname,'DrillWorld.java'),archive],{
    cwd:home,windowsHide:true,timeout:60000,maxBuffer:8192});
  const selected=await port();
  fs.writeFileSync(path.join(home,'server.properties'),[
    'server-ip=127.0.0.1','server-port='+selected,'online-mode=true','white-list=true',
    'enable-rcon=false','enable-query=false','enable-command-block=false','enable-status=true',
    'level-name=world','view-distance=2','simulation-distance=3','max-players=1','spawn-protection=16'
  ].join('\n'),{flag:'wx'});
  const start=performance.now();
  return new Promise((resolve,reject)=>{
    const server=spawn(java,['-Xms256M','-Xmx2G','-jar','server.jar','nogui'],{
      cwd:home,windowsHide:true,stdio:['pipe','pipe','ignore']});
    let bound=false,done=false,readyMs;
    const timeout=setTimeout(()=>server.kill('SIGKILL'),180000);
    server.once('error',reject);
    server.stdin.on('error',()=>server.kill('SIGKILL'));
    const lines=createInterface({input:server.stdout,crlfDelay:Infinity});
    lines.on('line',line=>{
      if(line.includes('127.0.0.1:'+selected)) bound=true;
      if(bound&&!done&&/Done \([^)]+\)!/.test(line)) {
        done=true;
        server.stdin.write('list\n');
      }
      if(done&&readyMs===undefined&&/There are 0 of a max of 1 players online/.test(line)) {
        readyMs=Math.ceil(performance.now()-start);
        server.stdin.write('stop\n');
      }
    });
    server.once('close',code=>{
      clearTimeout(timeout);
      if(code!==0||!readyMs) reject(Error('Server did not pass private rehearsal'));
      else resolve({playable:true,loopback:true,closed:true,readyMs});
    });
  });
}
if(require.main===module) boot(process.env.CARDINAL_DRILL_RUNTIME,process.argv[2])
  .then(result=>console.log(JSON.stringify(result))).catch(()=>{process.exitCode=1;});
module.exports={boot};
