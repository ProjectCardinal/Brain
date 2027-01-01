'use strict';

function budget(gib,cpus,players) {
  if(![gib,cpus,players].every(Number.isSafeInteger)||gib<8||gib>4096||cpus<2||cpus>1024||players<1||players>10000)
    throw RangeError('Expected RAM in GiB (8–4096), logical cores (2–1024) and concurrent players (1–10000).');
  // Preserve room for OS, SQLite page cache, JVM native memory, backups and short bursts.
  const reserved=Math.max(3,Math.ceil(gib*0.30));
  const available=(gib-reserved)*1024;
  const brain=Math.min(4096,512+Math.ceil(players/100)*256);
  const proxy=Math.min(2048,256+Math.ceil(players/100)*128);
  const paper=available-brain-proxy;
  const workers=Math.max(1,Math.min(8,Math.floor((cpus-2)/2)));
  const heap=Math.floor(paper/2/128)*128;
  return {reservedGiB:reserved,brainOldSpaceMiB:brain,proxyHeapMiB:proxy,
    perPaperHeapMiB:Math.max(0,heap),workerBudgetPerPaper:workers,
    warning:cpus<6||heap<2048+players*24?'Reduce population or split nodes before testing.':'Profile both Paper nodes under peak load.'};
}
if (require.main===module) {
  try {console.log(JSON.stringify(budget(...process.argv.slice(2).map(Number)),null,2));}
  catch(err){console.error(err.message);process.exitCode=1;}
}
module.exports={budget};
