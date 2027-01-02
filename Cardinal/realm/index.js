'use strict';
const {equal}=require('../node-auth');
const {log}=require('../util');
const {ensure,key}=require('./check');
const modules=[require('./community'),require('./exchange'),require('./workshop'),require('./publishing'),require('./archive')];
function routes(group) {
  const map=new Map();
  for(const module of modules) for(const [name,handler] of Object.entries(module[group]||{})) {
    if(map.has(name)) throw Error('Duplicate realm operation');
    map.set(name,handler);
  }
  return map;
}
const handlers={player:routes('player'),admin:routes('admin'),timer:routes('timer')};

function delta(before,after) {
  const changes=[];
  for(const id of new Set([...before.inventory.keys(),...after.inventory.keys()])) {
    const count=(after.inventory.get(id)||0)-(before.inventory.get(id)||0);
    if(count) changes.push({itemId:id,count});
  }
  return {uuid:before.uuid,currency:after.currency-before.currency,items:changes};
}

// Copy-on-write for all participants. A failed credit, constraint or save aborts the entire operation.
const {rules}=require('../floor-policy');
const social=new Set(['inbox','invite','proposeDuel','acceptDuel','beginDuel','volunteer','readiness','reserve',
  'consumeReservation','beneficiary','approveBequest','guildInvite','guildDuties','trade','confirmTrade','mandate','repair','ship']);
const publishing=new Set(['exhibit','museum','digest','release','bestiary']);
function service({db,registry,requirePlayer,clock,scenes}) {
  const s=db.realm;
  function run(group,op,args={},actor=null,token=null) {
    const handler=handlers[group].get(op);
    ensure(handler,'Unknown operation',404);
    ensure(args&&typeof args==='object'&&!Array.isArray(args));
    const now=clock(),pending=new Map();
    const player=id=>pending.get(key(id))||requirePlayer(id);
    const access=id=>scenes.get(id)?.access??rules(player(id).floor);
    const checkContact=id=>ensure(access(id).social,'Contact unavailable',403);
    if(group==='player') {
      if(social.has(op)) checkContact(actor);
      if(publishing.has(op)) ensure(access(actor).publishing,'Publishing unavailable',403);
    }
    function edit(id) {
      if (!pending.has(id)) {
        const p=player(id);
        pending.set(id,Object.assign(Object.create(Object.getPrototypeOf(p)),p,{
          inventory:new Map(p.inventory),equipment:{...p.equipment},
        }));
      }
      return pending.get(id);
    }
    function money(id,amount) {
      const p=edit(id);
      ensure(Number.isSafeInteger(p.currency+amount)&&p.currency+amount>=0,'Invalid balance',409);
      p.currency+=amount;
    }
    function take(id,item,count=1) {
      ensure(edit(id).removeItem(item,count),'Missing material',409);
    }
    function load(kind,id) {
      const record=s.get(kind,id);
      ensure(record,'Record unavailable',404);
      return record;
    }
    const liveAnnouncements=[];
    function notify(id,type,body) {
      s.mail(id,now,{type,...body});
      if(type==='announcement') liveAnnouncements.push([id,body.text]);
    }
    function online(id) {
      if(group==='player'&&social.has(op)) checkContact(id);
      const live=db.ownership.current(id,now);
      ensure(live&&!live.detached&&!live.target&&scenes.get(id)?.node===live.node,'Active session required',409);
      return live;
    }
    function contact(id,to) {
      ensure(id!==to&&player(to));
      checkContact(to);
      ensure(!s.get('block',id+':'+to)&&!s.get('block',to+':'+id),'Contact unavailable',403);
      const pair=id+':'+to;
      const last=(s.get('invites',pair)||[]).filter(ts=>ts>now-60000);
      ensure(last.length<3,'Invitation budget exhausted',429);
      s.put('invites',pair,[...last,now]);
    }
    const result=db.transaction(()=>{
      if(token!==null) ensure(s.claim(actor||'operator',token,now),'Repeated request',409);
      const reply=handler({db,s,actor,now,player,edit,money,take,load,notify,online,contact,registry},args);
      const changes=[];
      for(const p of pending.values()) {
        const change=delta(requirePlayer(p.uuid),p);
        if(change.currency||change.items.length) changes.push(change);
        p.bumpPanelRevision();
        ensure(!db.savePlayer(p).droppedItemIds.length,'Unavailable item',409);
      }
      if(changes.length) {
        const mutation=s.log(actor,op,now,changes);
        if(group==='admin') for(const change of changes) notify(change.uuid,'recovery',{mutation,change});
        reply.mutation=mutation;
      }
      if(group==='admin') db.logAudit({source:'admin',action:'realm.'+op,detail:{}});
      return reply;
    });
    // Only enqueue after the transaction commits. Durable inbox delivery remains independent.
    for(const [id,text] of liveAnnouncements) {
      const link=scenes.get(id);
      const line=text.replace(/[\p{C}\u00a7]/gu,' ').trim();
      if(!link||!line) continue;
      const queue=link.announcements??=[];
      if(queue.length>=4) queue.shift();
      queue.push(line);
    }
    for(const p of pending.values()) Object.assign(requirePlayer(p.uuid),p);
    return result;
  }
  function tick() {
    const now=clock();
    s.purge(now);
    for (const {kind,name} of s.due(now)) {
      try {run('timer',kind,{id:name});}
      catch(error) { log.failure('Realm timer failed for '+kind,error); }
    }
  }
  return {run,tick};
}

function install(app,ctx) {
  const {keys,approvalSecret,payload,source,clock,scenes,db}=ctx;
  const realm=service(ctx);
  for(const group of ['player','admin']) app.post('/internal/realm/'+group,(req,res)=>{
    const {uuid,nonce,op,args,requestId}=payload(req),node=source(req);
    ensure(keys,'Strict mode required',403);
    if(group==='admin') {
      ensure(node==='admin'&&equal(approvalSecret,req.get('x-cardinal-approval')),'Operator approval required',403);
    } else {
      ensure(['main','dungeon'].includes(node),'Game node required',403);
      db.ownership.check(key(uuid),node,req.get('x-cardinal-lease'),clock());
      const link=scenes.get(uuid);
      ensure(link?.node===node&&link.nonce===nonce&&!db.ownership.current(uuid,clock())?.target,'Link required',409);
      const now=clock();
      if(!(link.realmReset>now)) {link.realmReset=now+1000;link.realmCount=0;}
      ensure(++link.realmCount<=12,'Action budget exhausted',429);
    }
    ensure(key(requestId).length>=8,'Request ID required');
    ensure(Buffer.byteLength(JSON.stringify(args??{}))<=(group==='admin'?131072:8192),'Too large',413);
    res.json(realm.run(group,key(op),args,group==='player'?uuid:null,requestId));
  });
  return realm;
}
module.exports={install,service};
