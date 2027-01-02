'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {stagePacket} = require('../Cardinal/stage');

function read(file) {
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size>8*1024*1024) throw Error('Choose a local JSON file under 8 MiB');
  return JSON.parse(fs.readFileSync(file,'utf8'));
}

// Blockbench locator names are slot:model. Coordinates use 16 pixels per block.
function equipment(model,uuid) {
  const slots={}, anchors={};
  if (!Array.isArray(model.elements)) throw Error('Missing model elements');
  for(const element of model.elements) {
    if(element.type!=='locator') continue;
    const match=/^(head|back|chest|waist|left|right):([a-z0-9_-]{1,64})$/.exec(element.name);
    if (!match) continue;
    const [,slot,item]=match;
    if (slots[slot]) throw Error('Duplicate socket '+slot);
    const point=element.position ?? element.origin;
    if (!Array.isArray(point) || point.length!==3 || point.some(v=>!Number.isFinite(v)||Math.abs(v)>64))
      throw Error('Unsupported locator position');
    slots[slot]=item;
    anchors[slot]=point.map(v=>v/16);
  }
  if (!Object.keys(slots).length) throw Error('Name a locator slot:model');
  return stagePacket({world:'minecraft:overworld',avatars:[{uuid,slots,anchors}]},1).state.avatars[0];
}

// Bundle the minimal, reproducible input and expected output, never a working tree or environment.
function issue(input,expected,output) {
  const fixture=read(input), want=read(expected);
  let actual;
  try { actual=stagePacket(fixture,1).state; } catch { actual={error:'Invalid Neuron stage'}; }
  if(require('node:util').isDeepStrictEqual(actual,want)) throw Error('Fixture already passes');
  const names=['fixture.json','expected.json','observed.json'];
  fs.mkdirSync(output);
  for(const [i,data] of [fixture,want,actual].entries())
    fs.writeFileSync(path.join(output,names[i]),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  fs.writeFileSync(path.join(output,'reproduce.cjs'),`const assert = require('node:assert/strict');
const {stagePacket}=require(require('node:path').resolve(process.argv[2],'Cardinal/stage'));
let got;
try { got=stagePacket(require('./fixture.json'),1).state; }
catch { got={error:'Invalid Neuron stage'}; }
assert.deepStrictEqual(got,require('./expected.json'));
`);
  fs.writeFileSync(path.join(output,'ISSUE.md'),`# Stage packet regression

With Node ${process.versions.node}, run \`node reproduce.cjs /path/to/Brain\` from this directory.
Compare expected.json and observed.json. Add a regression test beside Cardinal/test/party-vitals.test.js.
Review the fixtures for private information before sharing.
`);
}
if (require.main===module) {
  const [mode,a,b,c]=process.argv.slice(2);
  if (mode==='anchors') console.log(JSON.stringify(equipment(read(a),b),null,2));
  else if (mode==='issue') issue(a,b,c);
  else throw Error('Expected anchors <model> <uuid> or issue <fixture> <expected> <new dir>');
}
module.exports={equipment,issue};
