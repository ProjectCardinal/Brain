'use strict';

const {loadAnchorsManifest,buildAnchorPlan}=require('./worldgen');
const {byFloor}=loadAnchorsManifest();
const config=require('./arrivals.json');
function title(value) {
  if(typeof value!=='string'||!value.trim()||value.length>80||/[\p{C}§]/u.test(value))
    throw Error('Invalid arrival name');
  return value.trim();
}
function level(value) {
  if(value!==undefined && (!Number.isInteger(value)||value<1||value>999999))
    throw Error('Invalid recommended level');
  return value;
}
function area({name,min,max,recommended}) {
  for(const vector of [min,max])
    if(!Array.isArray(vector)||vector.length!==3||!vector.every(n=>Number.isInteger(n)&&Math.abs(n)<=30000000))
      throw Error('Invalid POI bounds');
  if(min.some((n,i)=>n>max[i])) throw Error('Reversed POI bounds');
  return {name:title(name),min,max,recommended:level(recommended)};
}
// Author-defined 3D volumes take precedence over generated horizontal footprints.
const custom=new Map(Object.entries(config.worlds).map(([world,rows])=>{
  if(!Array.isArray(rows)||rows.length>128) throw Error('Invalid POI list');
  return [world,rows.map(area)];
}));
const floors=new Map();
const ids=new Set();
for(const [id,plan] of byFloor) {
  const overrides=config.floors[id]??{};
  const name=title(overrides.name??plan.canonTitle.replace(/^Floor \d+\s*[—-]\s*/,''));
  const areas=plan.anchors.map(a=>{
    ids.add(a.id);
    const {x0,x1,z0,z1}=buildAnchorPlan(a).footprint;
    return area({name:a.name,min:[x0,-30000000,z0],max:[x1-1,30000000,z1-1],
      recommended:config.recommended[a.id]});
  });
  floors.set(id,{name,recommended:level(overrides.recommended),areas:overrides.anchors===false?[]:areas});
}
for(const key of Object.keys(config.recommended)) if(!ids.has(key)) throw Error('Unknown POI '+key);

function guide(floor,world,scope) {
  const info=floors.get(floor);
  return {...info,areas:[...(custom.get(world)??[]),...(scope==='floor'?info.areas:[])]};
}
module.exports={guide};
