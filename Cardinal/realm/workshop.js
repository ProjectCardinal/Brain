'use strict';

const {randomUUID}=require('node:crypto');
const {ensure,key,num,item,materials,DAY}=require('./check');
const {findItem}=require('../game');
const {withdraw,deliver}=require('./exchange');

function piece(c,owner,itemId) {
  ensure(c.player(owner).inventory.has(item(itemId)),'No such piece',409);
  return c.load('piece',owner+':'+itemId);
}
function salvage(mark) {
  return mark.inputs.map(({itemId,count})=>({itemId,
    count:Math.floor(count*Math.min(80,mark.condition)/(100+mark.repairs*20))})).filter(x=>x.count>0);
}
function deadline(c,job) {
  let end=job.deadline;
  // Only disjoint, verified windows are stored. A later outage can intersect an extended deadline.
  for(const [a,b] of c.s.get('outages',job.node)||[]) {
    if(a>=end) break;
    end+=Math.max(0,b-Math.max(a,job.created));
  }
  return end;
}
const player={
  calibrate(c,{mode}) {
    ensure(['speed','precision'].includes(mode));
    const batch={mode,pieces:0,quality:0,seconds:0};
    return c.s.put('batch',c.actor,batch);
  },
  craft(c,{mold,sign=false}) {
    const recipe=c.load('mold',key(mold)),batch=c.load('batch',c.actor);
    ensure(!recipe.retired,'Mold retired',409);
    ensure(!(c.s.get('workUntil',c.actor)>c.now),'Workshop busy',409);
    for(const input of recipe.inputs) withdraw(c,c.actor,input.itemId,input.count);
    const precision=batch.mode==='precision',duration=precision?12:6;
    const quality=Math.min(100,recipe.base+(precision?10:0));
    const mark={mold,serial:++recipe.issued,edition:recipe.size,maker:sign===true?c.actor:null,
      quality,condition:100,level:1,enhancements:0,repairs:0,inputs:recipe.inputs};
    deliver(c,c.actor,{itemId:recipe.itemId,count:1,mark});
    recipe.retired=recipe.issued===recipe.size;
    c.s.put('mold',mold,recipe);
    c.s.put('workUntil',c.actor,c.now+1000*duration);
    batch.pieces++;batch.quality+=quality;batch.seconds+=duration;
    c.s.put('batch',c.actor,batch);
    return {mark,retired:recipe.retired,pieces:batch.pieces,seconds:batch.seconds,meanQuality:batch.quality/batch.pieces};
  },
  inspect(c,{itemId}) {
    const mark=piece(c,c.actor,itemId);
    return {mark,salvage:salvage(mark)};
  },
  salvage(c,{itemId}) {
    const goods=withdraw(c,c.actor,item(itemId));
    ensure(goods.mark,'No material history',409);
    const recovered=salvage(goods.mark);
    for(const {itemId,count} of recovered) c.edit(c.actor).addItemById(itemId,count);
    return {recovered};
  },
  mandate(c,{to,itemId}) {
    const mark=piece(c,c.actor,itemId);
    c.contact(c.actor,key(to));
    const id=randomUUID();
    c.s.put('mandate',id,{to,owner:c.actor,itemId,mold:mark.mold,serial:mark.serial,repairs:mark.repairs,until:c.now+DAY},c.now+DAY);
    c.notify(to,'repair',{id,itemId,from:c.actor});
    return {id};
  },
  repair(c,{id}) {
    const job=c.load('mandate',key(id));
    ensure(job.to===c.actor&&job.until>c.now,'Invalid or expired mandate',403);
    const mark=piece(c,job.owner,job.itemId);
    ensure(mark.mold===job.mold&&mark.serial===job.serial&&mark.condition<100&&mark.repairs===job.repairs,'Mandate no longer valid',409);
    c.take(c.actor,mark.inputs[0].itemId);
    mark.repairs++;mark.condition=100;
    c.s.put('piece',job.owner+':'+job.itemId,mark);
    c.s.advance(job.owner);
    c.s.remove('mandate',id);
    c.notify(job.owner,'repaired',{itemId:job.itemId});
    return {repairs:mark.repairs};
  },
  replace(c,{itemId}) {
    const recall=c.load('recall',item(itemId));
    const {count,mark}=withdraw(c,c.actor,itemId,c.player(c.actor).inventory.get(itemId));
    deliver(c,c.actor,{itemId:recall.replacement,count,mark});
    return {replaced:count,itemId:recall.replacement};
  },
  deadline(c,{id}) {
    const job=c.load('job',key(id));
    ensure(job.owner===c.actor,'Not your job',403);
    const due=deadline(c,job);
    return {due,late:c.now>due};
  }
};
const admin={
  mold(c,{id,itemId,inputs,size,base}) {
    ensure(!c.s.get('mold',key(id))&&findItem(item(itemId)).Unique,'New mold and unique output required');
    const costs=materials(inputs);
    ensure(costs.every(x=>x.itemId!==itemId&&!findItem(x.itemId).Unique));
    return c.s.put('mold',id,{itemId,inputs:costs,size:num(size),base:num(base,1,90),issued:0,retired:false});
  },
  condition(c,{uuid,itemId,condition,level,enhancements}) {
    const mark=piece(c,key(uuid),itemId);
    mark.condition=num(condition,0,mark.condition);
    if(level!==undefined) mark.level=num(level,mark.level,1000);
    if(enhancements!==undefined) mark.enhancements=num(enhancements,mark.enhancements);
    c.s.advance(uuid);
    return c.s.put('piece',uuid+':'+itemId,mark);
  },
  recall(c,{itemId,replacement}) {
    const old=findItem(item(itemId)),next=findItem(item(replacement));
    ensure(itemId!==replacement&&old.Unique===next.Unique&&old.Category===next.Category&&
      !c.s.get('recall',replacement)&&!c.s.get('recall',itemId));
    c.s.put('recall',itemId,{replacement});
    const owners=c.s.holderIds(itemId);
    for(const uuid of owners) c.notify(uuid,'recall',{itemId,replacement});
    return {owners};
  },
  job(c,{id,owner,node,minutes}) {
    c.player(key(owner));
    ensure(!c.s.get('job',key(id))&&['main','dungeon'].includes(node));
    return c.s.put('job',id,{owner,node,created:c.now,deadline:c.now+num(minutes)*60000});
  },
  outage(c,{node,start,end}) {
    ensure(['main','dungeon'].includes(node));
    num(start,1,c.now-1);num(end,start+1,c.now);
    const intervals=c.s.get('outages',node)||[];
    intervals.push([start,end]);
    const merged=[];
    for(const [a,b] of intervals.sort((x,y)=>x[0]-y[0])) {
      const last=merged.at(-1);
      if(last&&a<=last[1]) last[1]=Math.max(last[1],b);
      else merged.push([a,b]);
    }
    c.s.put('outages',node,merged);
    return {verified:true};
  },
  experiment(c,{guild,recipe,uuid,experiment,required}) {
    const group=c.load('guild',key(guild));
    ensure(group.members.includes(uuid));
    const id=guild+':'+key(recipe);
    const pool=c.s.get('discover',id)||{required:num(required,1,512),trials:[]};
    key(experiment);
    ensure(pool.required===required&&!pool.unlocked&&!pool.trials.some(x=>x.experiment===experiment),'Experiment already counted or pool closed',409);
    pool.trials.push({experiment,uuid});
    if(pool.trials.length>=pool.required) {
      pool.unlocked=true;
      pool.credit=[...new Set(pool.trials.map(x=>x.uuid))];
      for(const member of pool.credit) c.notify(member,'recipe',{recipe,guild});
    }
    return c.s.put('discover',id,pool);
  }
};
module.exports={player,admin,timer:{mandate:(c,{id})=>c.s.remove('mandate',id)}};
