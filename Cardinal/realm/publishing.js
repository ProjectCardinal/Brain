'use strict';

const {createHash}=require('node:crypto');
const {ensure,num,key,keys,list,item}=require('./check');

function analyze({definitions,required,retire}) {
  const nodes=new Map();
  for(const entry of list(definitions,256)) {
    const {id,kind,needs=[],rewards=[],requiresCharacters=[],removesCharacters=[]}=entry;
    ensure(!nodes.has(key(id))&&['quest','drop','merchant'].includes(kind));
    nodes.set(id,{id,kind,needs:keys(needs,32,0),rewards:keys(rewards,32,0),
      requiresCharacters:keys(requiresCharacters,32,0),removesCharacters:keys(removesCharacters,32,0)});
  }
  // A definition may depend on another definition or an item that any producer awards.
  for(const n of nodes.values()) ensure(n.rewards.every(r=>!nodes.has(r)),'Items and definitions must have disjoint IDs');
  const available=new Set(),affected=new Set(retire?[key(retire)]:[]);
  const removals=new Map(),conflicts=[];
  let changed;
  do {
    changed=false;
    for(const n of nodes.values()) {
      if(!affected.has(n.id)&&n.needs.some(x=>affected.has(x))) {
        affected.add(n.id);
        n.rewards.forEach(x=>affected.add(x));
        changed=true;
      }
      if(!available.has(n.id)&&n.needs.every(x=>available.has(x))) {
        available.add(n.id);
        n.rewards.forEach(x=>available.add(x));
        changed=true;
      }
      const prior=new Set(n.needs.flatMap(x=>[...(removals.get(x)||[])]));
      for(const id of [n.id,...n.rewards]) {
        const known=removals.get(id)||new Set();
        const size=known.size;
        for(const x of prior) known.add(x);
        for(const x of n.removesCharacters) known.add(x);
        if(known.size!==size) changed=true;
        removals.set(id,known);
      }
    }
  } while(changed);
  for(const n of nodes.values()) {
    for(const character of n.requiresCharacters) {
      if(n.needs.some(id=>removals.get(id)?.has(character))) conflicts.push({quest:n.id,character});
    }
  }
  const unreachable=keys(required,256,0).filter(id=>!available.has(id));
  const blocked=[...nodes.keys()].filter(id=>!available.has(id));
  return {unreachable,blocked,conflicts,affected:[...nodes.keys()].filter(id=>affected.has(id)),
    publishable:!conflicts.length&&!unreachable.length&&!blocked.length};
}
function bundle(c,args) {
  const {version,definitions,translations,assets,required}=args;
  ensure(!c.s.get('release',key(version)),'Version exists',409);
  ensure(analyze(args).publishable,'Fix progression or story errors',409);
  ensure(translations&&typeof translations==='object'&&!Array.isArray(translations));
  const locales=keys(Object.keys(translations),20);
  for(const locale of locales) for(const {id} of definitions) {
    const label=translations[locale]?.[id];
    ensure(typeof label==='string'&&label.trim().length>0&&label.length<=256,'Missing translation');
  }
  const seen=new Set();
  for(const {id,data,sha256} of list(assets,64)) {
    ensure(!seen.has(key(id))&&typeof data==='string'&&data.length>0);
    const bytes=Buffer.from(data,'base64');
    ensure(bytes.toString('base64')===data&&createHash('sha256').update(bytes).digest('hex')===sha256,'Asset mismatch');
    seen.add(id);
  }
  for(const def of definitions) if(def.asset!==undefined) ensure(seen.has(def.asset),'Missing asset');
  c.s.put('release',version,{version,definitions,translations,assets,required});
  c.s.put('channel','active',version);
  return {published:version};
}

function preview(c,{mutation}) {
  const touched=new Set(),affected=[];
  const references=change=>[
    ...(change.currency?[change.uuid+':col']:[]),...change.items.map(it=>change.uuid+':'+it.itemId)
  ];
  for(const row of c.s.history(num(mutation,1,Number.MAX_SAFE_INTEGER))) {
    const resources=row.changes.flatMap(references);
    if(row.seq!==mutation&&!resources.some(x=>touched.has(x))) continue;
    resources.forEach(x=>touched.add(x));
    if(row.seq!==mutation) affected.push({mutation:row.seq,op:row.operation});
  }
  ensure(touched.size,'Unknown mutation',404);
  return {affected};
}

const admin={
  analyze:(_c,args)=>analyze(args),
  publish:bundle,
  preview,
  estimate(c,{objects}) {
    const chunks=new Set(),owners=new Set(),ids=new Set();
    for(const {id,x,z,world,owner} of list(objects,2048)) {
      ensure(!ids.has(key(id)),'Duplicate object');
      ids.add(id);
      const chunk=n=>Math.floor(num(n,-30000000,30000000)/16);
      chunks.add([key(world),chunk(x),chunk(z)].join(':'));
      if(owner) owners.add(key(owner));
    }
    return {objects:ids.size,chunks:chunks.size,owners:owners.size};
  },
  repairInventory(c,{corrections}) {
    for(const {uuid,currency=0,items=[]} of list(corrections,64)) {
      c.money(key(uuid),num(currency,-1e9,1e9));
      for(const {itemId,count} of list(items,54,0)) {
        num(count,-100000,100000);
        if(count>0) c.edit(uuid).addItemById(item(itemId),count);
        else if(count<0) c.take(uuid,item(itemId),-count);
      }
    }
    return {corrected:true};
  },
  observe(c,{mob,drops,event}) {
    ensure(!c.s.get('observation',key(event)),'Duplicate observation',409);
    const report=c.s.get('bestiary',key(mob))||{samples:0,counts:[]};
    for(const drop of keys(drops,64,0)) {
      const previous=report.counts.find(row=>row.drop===drop);
      if(previous) previous.count++;
      else report.counts.push({drop,count:1});
    }
    report.samples++;
    c.s.put('observation',event,true);
    return c.s.put('bestiary',mob,report);
  }
};
const player={
  release:(c,{version})=>c.load('release',version?key(version):c.load('channel','active')),
  bestiary:(c,{mob})=>c.load('bestiary',key(mob)),
};
module.exports={admin,player,analyze};
