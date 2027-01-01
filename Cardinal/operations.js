'use strict';

const {MAX_CLOCK_SKEW_MS}=require('./auth');

// Called only after the request is authenticated, so node names come from the configured key registry.
function clockWatch(log) {
  const warned=new Map();
  return (node,stamp,now)=>{
    const delta=Math.abs(stamp-now);
    if (delta<MAX_CLOCK_SKEW_MS*0.8 || delta>MAX_CLOCK_SKEW_MS || now<(warned.get(node)??0)) return;
    warned.set(node,now+60000);
    log('Check clock sync and transit latency for '+node+' (authenticated timestamp offset '+delta+' ms).','warn');
  };
}

// Only report pressure transitions. Never log a command line or environment dump.
function pressureWatch(log,read=()=>({heap:process.memoryUsage().heapUsed,limit:require('node:v8').getHeapStatistics().heap_size_limit})) {
  let hot=false;
  return ()=>{
    const {heap,limit}=read();
    if (!hot && heap>=0.85*limit) {
      hot=true;
      log('Brain heap above 85% of V8 limit ('+Math.round(heap/1048576)+' MiB).','warn');
    } else if (hot && heap<=0.7*limit) {
      hot=false;log('Brain heap recovered below 70% of V8 limit.');
    }
  };
}

module.exports={clockWatch,pressureWatch};
