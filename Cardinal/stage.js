'use strict';

// Per approved connection. A presentation grants no gameplay or administrative privileges.
const ID = /^[a-z0-9_-]{1,64}$/;
function check(ok) { if (!ok) throw new TypeError('Invalid Neuron stage'); }
function id(s) { check(typeof s === 'string' && ID.test(s)); return s; }
function text(s) { check(typeof s === 'string' && s.length <= 128 && !/[\x00-\x1f§]/.test(s)); }
function point(p) { check(Array.isArray(p) && p.length === 3 && p.every(v=>Number.isFinite(v) && Math.abs(v)<=3e7)); }
function rows(o,key,max) {
  const a = o[key] === undefined ? [] : o[key];
  check(Array.isArray(a) && a.length <= max && a.every(e=>e && typeof e === 'object' && !Array.isArray(e)));
  return a;
}
function fields(o,keys,validate) {
  for (const k of keys.split(' ')) if (Object.hasOwn(o,k)) validate(o[k]);
}
function numeric(n) { check(Number.isFinite(n)); }
function environment(e) {
  check(e && typeof e==='object' && !Array.isArray(e));
  fields(e,'shader sky weather music ambience underwater sound particles bloom distortion',id);
  fields(e,'light skyColor water fog',s=>check(typeof s==='string' && /^#[a-f0-9]{6}$/i.test(s)));
  fields(e,'priority brightness time fogEnd intensity volume',numeric);
  fields(e,'lock',n=>check(n===0 || n===1));
}
function stagePacket(definition,revision,seen=()=>false) {
  check(definition && typeof definition==='object' && typeof definition.world==='string' &&
    /^[a-z0-9_.-]{1,32}:[a-z0-9_./-]{1,96}$/.test(definition.world));
  const state = structuredClone({...definition,v:1,revision});
  const actions = new Map();
  const players = new Set();
  for(const a of rows(state,'avatars',32)) {
    check(typeof a.uuid==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(a.uuid) && !players.has(a.uuid));
    players.add(a.uuid);
    fields(a,'weapon',s=>check(['sword','axe','claymore','thrust'].includes(s)));
    fields(a,'backAccessory',v=>check(typeof v==='boolean' && (!v || !!a.slots?.back)));
    fields(a,'anchors',o=>{
      check(o && typeof o==='object' && !Array.isArray(o));
      for(const [slot,offset] of Object.entries(o)){
        check(Object.hasOwn(a.slots||{},slot));
        point(offset); check(offset.every(v=>Math.abs(v)<=4));
      }
    });
    fields(a,'slots pose',o=>check(o && typeof o==='object' && !Array.isArray(o)));
    for(const [slot,model] of Object.entries(a.slots || {})) {
      check(['head','back','chest','waist','left','right'].includes(slot));
      id(model);
    }
    for(const bone of Object.keys(a.pose || {})) {
      check(['head','chest','left','right','left_leg','right_leg'].includes(bone));
      const keys=rows(a.pose,bone,32);
      check(keys.length>=2);
      let prev=-1;
      for(const f of keys) {
        check(Number.isInteger(f.tick) && f.tick>prev && f.tick<=2400);
        prev=f.tick;
        point(f.rotate);
        check(f.rotate.every(n=>Math.abs(n)<=180));
      }
    }
  }
  function grant(action,kind) {
    check(!actions.has(id(action)));
    actions.set(action,{kind});
  }
  // Old templates cannot introduce a second identity or a role selector.
  for (const key of ['characters','choose','character']) delete state[key];
  fields(state,'floor title quest notice open trail impact', text);
  fields(state,'cinematicObjects ultimate',value=>check(typeof value==='boolean'));
  fields(state,'lock combat safe stamina shake',numeric);
  fields(state,'environment',environment);
  const zones = new Set(), objects = new Set();
  for (const z of rows(state,'zones',64)) {
    check(!zones.has(id(z.id))); zones.add(z.id);
    point(z.from); point(z.to); environment(z);
    check(z.from.every((v,i)=>v<z.to[i]));
  }
  for (const obj of rows(state,'objects',128)) {
    check(!objects.has(id(obj.id))); objects.add(obj.id);
    point(obj.at); fields(obj,'end',point);
    if (obj.model) id(obj.model); else { text(obj.text); check(obj.text.trim()); }
    fields(obj,'sound particle lod fallback material',id);
    fields(obj,'cloth',n=>check(n===0 || n===1));
    fields(obj,'period radius scale spin start duration follow bob opacity billboard',numeric);
    for(const f of rows(obj,'frames',16)) id(f.model);
    if (obj.action) grant(obj.action,'object');
  }
  // Only the bridge can schedule a validated packet on its world clock.
  check(!Object.hasOwn(state,'startGameTick'));
  let last = -1;
  for(const key of rows(state,'camera',64)) {
    check(Number.isInteger(key.tick) && key.tick>last && key.tick<=2147483646);
    last=key.tick; point(key.at); fields(key,'yaw pitch',numeric);
    fields(key,'line',text); fields(key,'sound',id);
  }
  if (state.ultimate || state.cinematic!==undefined) check(last>0 && state.camera[0].tick===0);
  if (state.cinematic!==undefined) {
    const c=state.cinematic;
    check(c && typeof c==='object' && Object.keys(c).every(k=>['id','skip','protect'].includes(k)));
    id(c.id);
    check(['always','never','after_first'].includes(c.skip) && (!state.ultimate || c.skip==='never'));
    fields(c,'protect',value=>check(typeof value==='boolean'));
    const skippable=c.skip==='always' || (c.skip==='after_first' && seen(c.id));
    state.cinematic={id:c.id,skippable,protect:!skippable && c.protect===true};
  }
  const names = new Set(['system','character','characters','mastery','logout','equipment','inventory','diagnostics','skills']);
  for(const panel of rows(state,'panels',16)) {
    check(!names.has(id(panel.id))); names.add(panel.id);
    text(panel.title);
    fields(panel,'template',k=>check(['shop','quest','party','dialogue'].includes(k)));
    for(const row of rows(panel,'rows',48)) {
      if (panel.template) {
        fields(row,'model',id);
        if(panel.template==='shop') check(Number.isInteger(row.price) && row.price>=0 && row.price<=999999999);
        if(['quest','party'].includes(panel.template)) check(Number.isInteger(row.percent) && row.percent>=0 && row.percent<=100);
      }
      text(row.label); fields(row,'slot',numeric);
      for (const reward of rows(row,'rewards',32)) {
        id(reward.item);
        check(Number.isInteger(reward.count) && reward.count>=1 && reward.count<=4096);
      }
      if (row.action) grant(row.action,'button');
    }
  }
  for (const member of rows(state,'party',8)) { text(member.name); numeric(member.hp); fields(member,"maxHp",numeric); }
  for (const skill of rows(state,'skills',8)) {
    text(skill.name); fields(skill,'cooldown',numeric); grant(skill.id,'skill');
    fields(skill,'cooldownGroup',id);
  }
  // A receipt can explain an existing action, never introduce one.
  fields(state,'receipt',receipt=>{
    check(receipt && typeof receipt==='object' && !Array.isArray(receipt));
    check(actions.has(id(receipt.action)));
    text(receipt.reason);
    check(receipt.reason.trim() && receipt.reason.length<=96);
  });
  const raw = Buffer.from(JSON.stringify(state));
  // Paper appends a world-clock start tick after terrain preflight.
  check(raw.length<=(state.cinematic ? 29960 : 30000));
  return {state,actions,frame:raw.toString('base64')};
}

function stageStream(seen=()=>false,record=()=>{}) {
  let current, revision=0, last=-Infinity;
  function sync(definition) {
    const next = stagePacket(definition,revision+1,seen);
    current=next; revision++;
    if(definition.cinematic?.skip==='after_first' && !next.state.cinematic.skippable)
      current.pending=next.state.cinematic.id;
    return {channel:'projectcardinal:stage',frame:next.frame,revision};
  }
  function action(request,now=Date.now()) {
    if (!current || request?.revision!==revision || now-last<175) return null;
    const item=current.actions.get(request.action);
    if (!item) return null;
    last=now;
    return {kind:item.kind,action:request.action};
  }
  function complete(number) {
    if (!current?.pending || number!==revision) return false;
    record(current.pending);
    delete current.pending;
    return true;
  }
  return {sync,action,complete,invalidateActions:()=>current?.actions.clear()};
}
// Complete time/party/marker refresh, independent of floor and camera state.
function vitalsPacket(input) {
  check(input && typeof input==='object' && !Array.isArray(input));
  const out={v:1};
  if ('feedback' in input) {
    const f=input.feedback;
    check(f && typeof f==='object' && !Array.isArray(f));
    out.feedback={};
    for (const [key,min,max] of [['id',1,2147483647],['ticks',1,40],['left',0,100],['right',0,100],['pulseMs',0,200]]) {
      check(Number.isInteger(f[key]) && f[key]>=min && f[key]<=max);
      out.feedback[key]=f[key];
    }
  }
  function health(s) {
    const maxHp=s.maxHp ?? 1;
    check(Number.isFinite(maxHp) && maxHp>=0.001 && maxHp<=999999999);
    check(Number.isFinite(s.hp) && s.hp>=0 && s.hp<=maxHp);
    return {hp:s.hp,maxHp};
  }
  if ('hp' in input || 'maxHp' in input) Object.assign(out,health(input));
  for (const [key,max] of [['level',999999],['xp',2147483647],['clock',23999],['stunTicks',72000]]) {
    if (key in input) {
      check(Number.isInteger(input[key]) && input[key]>=0 && input[key]<=max);
      out[key]=input[key];
    }
  }
  if ('party' in input) out.party=rows(input,'party',8).map(m=>{
    text(m.name);
    check(m.name.trim() && m.name.length<=32);
    const member={name:m.name,...health(m)};
    for (const key of ['floor','instance']) if (key in m) {
      text(m[key]);
      check(m[key].length<=32 && m[key].trim());
      member[key]=m[key];
    }
    for (const key of ['guest','leader','online']) if (key in m) {
      check(typeof m[key]==='boolean');
      member[key]=m[key];
    }
    return member;
  });
  if (out.party) {
    check(out.party.filter(m=>m.leader).length<=1);
    check(new Set(out.party.map(m=>m.name)).size===out.party.length);
  }
  if ('cursors' in input) out.cursors=rows(input,'cursors',128).map(({uuid,kind})=>{
    check(typeof uuid==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(uuid));
    check(['player','criminal','npc','monster','boss'].includes(kind));
    return {uuid,kind};
  });
  const raw=Buffer.from(JSON.stringify(out));
  check(raw.length<=16384);
  return {channel:'projectcardinal:vitals',frame:raw.toString('base64')};
}

module.exports={stagePacket,stageStream,vitalsPacket};
