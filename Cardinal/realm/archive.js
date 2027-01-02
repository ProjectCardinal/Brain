'use strict';

const {randomUUID}=require('node:crypto');
const {ensure,key,keys,item}=require('./check');

const placeholders=[
  ['character.floor',1,'self'],
  ['character.currency',320,'self'],
  ['character.state','ALIVE','self'],
  ['inventory.slotsUsed',8,'self'],
  ['realm.floorUnlocked',1,'public'],
  ['market.reference',200,'public'],
  ['market.paused',false,'public'],
  ['ops.restoreMs',2500,'operator']
].map(([name,sample,privacy])=>({name,sample,privacy,type:typeof sample}));

function nextYear(now) {
  const date=new Date(now);
  date.setUTCFullYear(date.getUTCFullYear()+1);
  return date.getTime();
}

const player={
  exhibit(c,{itemId,title,caption}) {
    const owner=c.actor;
    ensure(c.player(owner).inventory.has(item(itemId)));
    const {mold,serial}=c.load('piece',owner+':'+itemId);
    const valid=(str,n)=>typeof str==='string'&&str.trim()&&str.length<=n&&!/[\p{C}<>§]/u.test(str);
    ensure(valid(title,64)&&valid(caption,300),'Plain title and caption required');
    const id=c.s.get('exhibitId',mold+':'+serial)||randomUUID();
    c.s.put('exhibitId',mold+':'+serial,id);
    c.s.put('exhibit',id,{owner,itemId,mold,serial,title,caption});
    return {id};
  },
  unpublish(c,{id}) {
    ensure(c.load('exhibit',key(id)).owner===c.actor,'Wrong custodian',403);
    c.s.remove('exhibit',id);
    return {removed:true};
  },
  museum(c,{after}) {
    const rows=c.s.entries('exhibit',after?key(after):'');
    const records=[];
    for(const {name,body} of rows) {
      const {owner,itemId,mold,serial,title,caption}=body;
      const piece=c.s.get('piece',owner+':'+itemId);
      if(piece?.mold===mold&&piece.serial===serial&&c.registry.getByUuid(owner)?.inventory.has(itemId))
        records.push({id:name,title,caption});
    }
    return {records,after:rows.length===50?rows.at(-1).name:null};
  },
  digest(c,{bosses}) {
    keys(bosses,32,0);
    if(!bosses.length) {
      c.s.remove('digest',c.actor);
      return {enabled:false};
    }
    const existing=c.s.get('digest',c.actor);
    const start=existing?.start??c.now,due=nextYear(start);
    c.s.put('digest',c.actor,{bosses,start},due);
    return {enabled:true,due};
  },
  placeholders:()=>({version:1,placeholders})
};
const timer={
  digest(c,{id}) {
    const {start,bosses}=c.load('digest',id);
    const end=nextYear(start);
    const milestones=c.s.annual(id,start,end).filter(row=>bosses.includes(row.boss_id));
    c.notify(id,'anniversary',{start,end,milestones});
    c.s.put('digest',id,{start:end,bosses},nextYear(end));
    return {sent:true};
  }
};
module.exports={player,timer};
