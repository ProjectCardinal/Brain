'use strict';
const {randomUUID}=require('node:crypto');
const {withdraw,deliver}=require('./exchange');
const {ensure,num,key,keys,list,item,DAY}=require('./check');

// Augmenting paths, so a flexible volunteer can yield a scarce slot to a specialist.
function assign(members,roles,offers) {
  const seats=new Map();
  function place(uuid,seen) {
    for(const [i,role] of roles.entries()) {
      if (seen.has(i)||!offers[uuid]?.includes(role)) continue;
      seen.add(i);
      if (!seats.has(i)||place(seats.get(i),seen)) {seats.set(i,uuid);return true;}
    }
    return false;
  }
  if(members.length!==roles.length || !members.every(id=>place(id,new Set()))) return null;
  return roles.map((role,i)=>({role,uuid:seats.get(i)}));
}
function readiness(c,id,reserve) {
  const team=c.load('party',id);
  ensure(team.members.includes(c.actor),'Membership required',403);
  const rules=c.load('entry',team.destination);
  const roles=assign(team.members,rules.roles,team.offers);
  const problems=[];
  for(const uuid of team.members) {
    const p=c.player(uuid);
    if(p.currency<rules.cost) problems.push({uuid,reason:'cost'});
    if(p.floor<rules.floor||rules.skills.some(skill=>!p.skills.has(skill))) problems.push({uuid,reason:'prerequisites'});
    if(p.maxSlots-p.getUsedSlots()<rules.slots) problems.push({uuid,reason:'space'});
    if(reserve) {
      const session=c.online(uuid);
      ensure(session.node==='main'&&team.signatures[uuid]===session.proof,'Refresh volunteers',409);
      ensure(!(c.s.get('reservation',uuid)?.until>c.now),'Already reserved',409);
    }
  }
  const ready=!!roles&&!problems.length;
  if(reserve) {
    ensure(c.actor===team.members[0]&&ready,'Party not ready',409);
    const manifest=JSON.stringify([team.members,roles,rules]);
    for(const uuid of team.members) c.s.put('reservation',uuid,
      {id,destination:team.destination,until:c.now+15000,proof:c.online(uuid).proof,manifest});
    team.signatures={};
    c.s.put('party',id,team);
  }
  return {ready,roles,problems,reserved:reserve};
}
function draft(s,participants,dungeonId,now) {
  const members=[...participants].sort();
  const id=members.join(':');
  const turn=(s.get('turn',id)??0)%members.length;
  const order=members.slice(turn).concat(members.slice(0,turn));
  s.put('turn',id,(turn+1)%members.length);
  for(const uuid of members) s.mail(uuid,now,{type:'draft',order,dungeonId});
  return order;
}
function socialInvite(c,to,kind,body={}) {
  c.contact(c.actor,key(to));
  c.notify(to,kind,{from:c.actor,...body});
  return {sent:true};
}

const player={
  inbox:({s,actor},{after=0})=>({messages:s.inbox(actor,num(after,0,Number.MAX_SAFE_INTEGER))}),
  block({player,s,actor},{to,enabled}) {
    ensure(to!==actor&&player(key(to))&&typeof enabled==='boolean');
    if(enabled) s.put('block',actor+':'+to,true);
    else s.remove('block',actor+':'+to);
    return {enabled};
  },
  invite(c,{to,kind}) {
    ensure(['trade','guild','party'].includes(kind));
    return socialInvite(c,to,kind);
  },
  quiet({actor,s},{enabled}) {
    ensure(typeof enabled==='boolean');
    s.put('quiet',actor,enabled);
    return {enabled};
  },
  sanctuaryArrival({actor,s,online,load},{sanctuary}) {
    ensure(online(actor).node==='main'&&load('extraction',actor).sanctuary===key(sanctuary));
    s.remove('extraction',actor);
    return {arrived:true};
  },
  proposeDuel(c,{to,equipment,radius,arena,stake}) {
    const id=randomUUID();
    const terms={equipment:list(equipment,8).map(item),radius:num(radius,1,100),arena:key(arena),stake:num(stake,0)};
    ensure(c.player(c.actor).currency>=stake);
    c.s.put('duel',id,{from:c.actor,to,terms,until:c.now+60000});
    socialInvite(c,to,'duel',{id,terms});
    return {id,terms};
  },
  acceptDuel(c,{id,terms}) {
    const duel=c.load('duel',key(id));
    ensure(c.actor===duel.to&&duel.until>c.now&&JSON.stringify(terms)===JSON.stringify(duel.terms),'Duel terms changed',409);
    ensure(!c.s.get('block',duel.from+':'+duel.to)&&!c.s.get('block',duel.to+':'+duel.from),'Blocked',403);
    ensure(c.online(duel.from).node===c.online(duel.to).node);
    for (const id of [duel.from,duel.to]) {
      const p=c.player(id);
      ensure(p.currency>=terms.stake&&Object.values(p.equipment).every(x=>x===null||terms.equipment.includes(x)),'Invalid loadout',409);
    }
    const players=[duel.from,duel.to];
    for(const uuid of players) {
      const active=c.s.get('approvedDuel',uuid);
      ensure(!active || active.until<=c.now,'Duel already pending',409);
      c.s.put('approvedDuel',uuid,{id,players,terms:duel.terms,until:c.now+30000,proof:c.online(uuid).proof});
    }
    c.s.remove('duel',id);
    c.notify(duel.from,'duelApproved',{id,terms});
    return {id,approved:true,terms};
  },
  beginDuel(c,{id,opponent,arena}) {
    const permit=c.load('approvedDuel',c.actor);
    ensure(permit.id===key(id)&&permit.players.includes(key(opponent))&&opponent!==c.actor);
    const {terms}=permit;
    ensure(terms.arena===key(arena),'Arena changed',409);
    ensure(!c.s.get('block',opponent+':'+c.actor)&&!c.s.get('block',c.actor+':'+opponent),'Blocked',403);
    const node=c.online(c.actor).node;
    for(const uuid of permit.players) {
      const saved=c.load('approvedDuel',uuid),session=c.online(uuid),p=c.player(uuid);
      ensure(saved.id===id&&saved.until>c.now&&session.node===node&&session.proof===saved.proof,'Expired consent',409);
      ensure(p.currency>=terms.stake&&Object.values(p.equipment).every(x=>x===null||terms.equipment.includes(x)),'Loadout or stake changed',409);
    }
    for(const uuid of permit.players) c.s.remove('approvedDuel',uuid);
    return {id,players:permit.players,terms,approved:true};
  },
  volunteer(c,{id,roles}) {
    const team=c.load('party',key(id));
    ensure(team.members.includes(c.actor),'Membership required',403);
    team.offers[c.actor]=keys(roles,12);
    team.signatures[c.actor]=c.online(c.actor).proof;
    c.s.put('party',id,team);
    return {accepted:true};
  },
  readiness:(c,{id})=>readiness(c,key(id),false),
  reserve:(c,{id})=>readiness(c,key(id),true),
  consumeReservation(c,{id}) {
    const team=c.load('party',key(id));
    ensure(team.members[0]===c.actor,'Party lead required',403);
    const {ready,roles}=readiness(c,id,false);
    ensure(ready,'Party no longer ready',409);
    const manifest=JSON.stringify([team.members,roles,c.load('entry',team.destination)]);
    for(const uuid of team.members) {
      const saved=c.load('reservation',uuid),session=c.online(uuid);
      ensure(saved.id===id&&saved.until>c.now&&saved.proof===session.proof&&session.node==='main'&&
        saved.manifest===manifest&&saved.destination===team.destination,'Stale reservation',409);
    }
    for(const uuid of team.members) c.s.remove('reservation',uuid);
    return {id,destination:team.destination,roles};
  },
  beneficiary(c,{to,itemId}) {
    ensure(c.s.get('canon','enabled')===true&&c.player(c.actor).state==='ALIVE');
    ensure(c.player(c.actor).inventory.has(item(itemId))&&c.load('eligible',itemId).allow);
    const id=randomUUID();
    c.s.put('bequest',id,{from:c.actor,to,itemId,approved:false});
    socialInvite(c,to,'bequest',{id,itemId});
    return {id};
  },
  approveBequest(c,{id}) {
    const will=c.load('bequest',key(id));
    ensure(will.to===c.actor&&c.player(will.from).state==='ALIVE');
    will.approved=true;
    c.s.put('bequest',id,will);
    return {approved:true};
  },
  archive({s,actor,player}) {
    const p=player(actor);
    return {version:1,floor:p.floor,currency:p.currency,inventory:[...p.inventory],
      skills:[...p.skills].map(([id,{level,xp}])=>({id,level,xp})),milestones:s.milestones(actor)};
  },
  requestDeletion({s,actor,now}) {
    const pending=s.get('deletion',actor)||{after:now+7*DAY};
    return s.put('deletion',actor,pending);
  },
  cancelDeletion({s,actor}) {
    s.remove('deletion',actor);
    return {cancelled:true};
  },
  guildDuties(c,{id}) {
    const guild=c.load('guild',key(id));
    ensure(guild.members.includes(c.actor),'Membership required',403);
    const last=Math.max(c.s.lastLogin(guild.leader)||0,guild.created);
    const inactive=!c.db.ownership.current(guild.leader,c.now)&&last+guild.days*DAY<=c.now;
    return {leader:guild.leader,acting:inactive?guild.deputy:guild.leader,duties:['invite','expedition']};
  },
  guildInvite(c,{id,to}) {
    ensure(player.guildDuties(c,{id}).acting===c.actor,'Guild duty required',403);
    return socialInvite(c,to,'guild',{id});
  },
};
const admin={
  guild(c,{id,members,leader,deputy,days}) {
    keys(members,100).forEach(c.player);
    ensure(members.includes(leader)&&members.includes(deputy)&&leader!==deputy);
    return c.s.put('guild',key(id),{leader,deputy,members,days:num(days,1,365),created:c.now});
  },
  party(c,{id,members,destination}) {
    keys(members,20).forEach(c.player);
    c.load('entry',key(destination));
    return c.s.put('party',key(id),{members,destination,offers:{},signatures:{}});
  },
  entry(c,{destination,roles,cost,slots,floor,skills=[]}) {
    return c.s.put('entry',key(destination),{roles:list(roles,20).map(key),cost:num(cost,0),
      slots:num(slots,0,54),floor:num(floor,1,100),skills:keys(skills,20,0)});
  },
  canon(c,{enabled,eligible}) {
    ensure(typeof enabled==='boolean');
    c.s.put('canon','enabled',enabled);
    for(const itemId of c.s.get('canon','eligible')||[]) c.s.remove('eligible',itemId);
    const allowed=list(eligible,100,0).map(item);
    for(const itemId of allowed) c.s.put('eligible',itemId,{allow:true});
    c.s.put('canon','eligible',allowed);
    return {enabled};
  },
  inherit(c,{id}) {
    const will=c.load('bequest',key(id));
    ensure(c.s.get('canon','enabled')&&will.approved&&c.player(will.from).state==='DEAD'&&c.load('eligible',will.itemId).allow);
    deliver(c,will.to,withdraw(c,will.from,will.itemId));
    c.s.remove('bequest',id);
    return {inherited:true};
  },
  extract(c,{uuid,sanctuary}) {
    const p=c.edit(key(uuid));
    const lease=c.db.ownership.current(uuid,c.now);
    ensure(lease?.node==='dungeon'||(!lease&&p.ownerNode!=='main'),'Dungeon extraction only',409);
    c.db.ownership.extract(uuid,c.now);
    p.ownerNode='offline';
    p.floor=1;
    return c.s.put('extraction',uuid,{sanctuary:key(sanctuary),floor:1});
  },
  announce(c,{recipients,floor,text,quest}) {
    ensure(typeof text==='string'&&text.length<=300);
    num(floor,1,100);
    let delivered=0;
    for(const uuid of keys(recipients,256)) {
      const p=c.player(uuid);
      if(p.floor<floor || (quest&&!c.s.get('questDone',uuid+':'+key(quest)))) continue;
      c.notify(uuid,'announcement',{text});
      delivered++;
    }
    return {delivered};
  },
  questDone(c,{uuid,quest}) {
    c.player(key(uuid));
    return {recorded:c.s.put('questDone',uuid+':'+key(quest),true)};
  },
};
module.exports={player,admin,draft,assign};
