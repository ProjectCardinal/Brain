'use strict';

// Include only controlled machine fields. Never copy log messages, request paths or player details.
const fs=require('node:fs');
const {createInterface}=require('node:readline');

function normalize(service,row) {
  const ts=Date.parse(row?.time);
  if(!Number.isFinite(ts)) throw Error('Invalid event timestamp');
  const message=typeof row.message==='string'?row.message:'';
  const deployment=/^Deployment ([a-f0-9]{7,40})$/i.exec(message)?.[1]||row.deployment;
  const pressure=message.startsWith('Brain heap above')?'high':
    message.startsWith('Brain heap recovered')?'normal':row.pressure;
  const incident=/^Request failed ([a-f0-9-]{36}) /i.exec(message)?.[1]||row.incident;
  const base={ts,service};
  if(typeof deployment==='string'&&/^[a-f0-9]{7,40}$/i.test(deployment)) return {...base,kind:'deploy',deployment};
  if(['high','normal'].includes(pressure)) return {...base,kind:'pressure',pressure};
  if(['ERROR','ALERT'].includes(row.level)) return {...base,kind:'error',
    ...(typeof incident==='string'&&/^[a-f0-9-]{36}$/i.test(incident)?{incident}:{})};
}

async function timeline(inputs) {
  if(!Array.isArray(inputs)||!inputs.length||inputs.length>24) throw Error('Choose 1 to 24 sources');
  const events=[];
  for(const [service,path] of inputs) {
    const stat=fs.lstatSync(path);
    if(!/^[a-z0-9_-]{1,32}$/.test(service)||!stat.isFile()||stat.size>16*1024*1024) throw Error('Invalid source');
    const stream=fs.createReadStream(path);
    try {
      for await(const line of createInterface({input:stream,crlfDelay:Infinity})) {
        if(!line.trim()) continue;
        const record=normalize(service,JSON.parse(line));
        if(record) events.push(record);
        if(events.length>100000) throw Error('Narrow the time range');
      }
    } finally {stream.destroy();}
  }
  const versions=new Map(),hot=new Set();
  events.sort((a,b)=>a.ts-b.ts);
  for(const row of events) {
    if(row.kind==='deploy') versions.set(row.service,row.deployment);
    if(row.kind==='pressure') row.pressure==='high'?hot.add(row.service):hot.delete(row.service);
    if(row.kind==='error') {
      row.deployments=Object.fromEntries(versions);
      row.saturated=[...hot];
    }
  }
  return events;
}
if(require.main===module) timeline(process.argv.slice(2).map(arg=>{
  const i=arg.indexOf('=');
  return [arg.slice(0,i),arg.slice(i+1)];
})).then(rows=>{for(const row of rows) console.log(JSON.stringify(row));}).catch(()=>{
  console.error('Expected service=path arguments and timestamped JSON lines.');
  process.exitCode=1;
});
module.exports={timeline};
