'use strict';
const {randomUUID}=require('node:crypto');
const {loadAnchorsManifest}=require('./worldgen');
const manifest=loadAnchorsManifest();
const size=25, scopes=['floor','labyrinth','boss'];
const safe=new Set(['town','quest','labyrinth']);
const tactics=['Rally','Defend','Flank','Retreat','Shortcut'];
const policy=require('./floor-policy');
function check(ok) {
  if (!ok) throw Object.assign(new Error('Invalid map request.'),{status:400});
}
function valid({floor,scope}) {
  return Number.isInteger(floor) && manifest.byFloor.has(floor) && scopes.includes(scope);
}
function cell(x,z,{minX,minZ,width,depth}) {
  check(Number.isFinite(x) && Number.isFinite(z));
  const col=Math.floor((x-minX)*size/width), row=Math.floor((z-minZ)*size/depth);
  return col>=0 && col<size && row>=0 && row<size ? row*size+col : -1;
}

// Coordinates and point metadata stay on Brain. Never infer hostile sightings from terrain.
function catalog(floor,scope,extras) {
  const base=manifest.byFloor.get(floor);
  const extra=extras[floor+':'+scope] ?? {};
  const radius=scope==='floor'?base.halfExtent:scope==='labyrinth'?512:64;
  const bounds=extra.bounds ?? {minX:-radius,minZ:-radius,width:2*radius,depth:2*radius};
  check([bounds.minX,bounds.minZ,bounds.width,bounds.depth].every(Number.isSafeInteger)
    && bounds.width>0 && bounds.depth>0);
  const points=[...(scope==='floor'?base.anchors:[]),...(extra.points ?? [])];
  const ids=new Set();
  check(points.length<=48);
  const marks=points.map(p=>{
    const at=cell(p.x,p.z,bounds);
    check(at>=0 && typeof p.id==='string' && !ids.has(p.id) && p.id.length<=64
      && (safe.has(p.type) || ['boss','enemy','spawn'].includes(p.type))
      && typeof p.name==='string' && p.name.length>0 && p.name.length<=48
      && (!p.detail || typeof p.detail==='string' && p.detail.length<=80)
      && (p.level===undefined || Number.isInteger(p.level) && p.level>=1 && p.level<=100));
    ids.add(p.id);
    return {...p,at};
  });
  return {bounds,marks};
}
const empty=()=>({cells:[],ids:[],pins:[]});
function merge(a,b) {
  a.cells=[...new Set([...a.cells,...b.cells])];
  a.ids=[...new Set([...a.ids,...b.ids])];
  const pins=new Map([...a.pins,...b.pins].map(p=>[p.at,p]));
  a.pins=[...pins.values()].slice(-32);
}
function survey(own,marks,at,full=false) {
  const before=own.cells.length+own.ids.length;
  const cells=[];
  for(let i=0;i<size*size;i++) {
    if(full || (Math.abs(i%size-at%size)<=1 && Math.abs(Math.floor(i/size)-Math.floor(at/size))<=1))
      cells.push(i);
  }
  const ids=marks.filter(p=>full?safe.has(p.type):p.at===at).map(p=>p.id);
  merge(own,{cells,ids,pins:[]});
  return own.cells.length+own.ids.length>before;
}
function store(db,tx,extras=require('./map-sites.json')) {
  const charts=new Map();
  function chart(floor,scope) {
    const key=floor+':'+scope;
    if(!charts.has(key)) charts.set(key,catalog(floor,scope,extras));
    return charts.get(key);
  }
  const pending=db.prepare(`SELECT token,floor,scope,edition FROM map_items JOIN editions ON id=edition
    WHERE issuer=? AND pending=1`);
  const insert=db.prepare('INSERT INTO map_items(token,edition,issuer) VALUES(?,?,?)');
  const load=db.prepare('SELECT data FROM surveys WHERE uuid=? AND floor=? AND scope=?');
  const editionData=db.prepare('SELECT data FROM editions WHERE id=?');
  const save=db.prepare('INSERT OR REPLACE INTO surveys VALUES(?,?,?,?)');
  const levelOf=db.prepare('SELECT level FROM cartographers WHERE uuid=?');
  const library=db.prepare(`SELECT e.id,e.author,p.username FROM editions e LEFT JOIN players p ON p.uuid=e.author
    WHERE e.floor=? AND e.scope=? AND (e.author=? OR e.id IN (SELECT edition FROM map_items WHERE claimed=?))
    ORDER BY e.id DESC LIMIT 1 OFFSET ?`);
  return (uuid,{request:r,position,receipt,delivered},session,now)=>tx(()=>{
    if(delivered) {
      db.prepare('UPDATE map_items SET pending=0 WHERE issuer=? AND token=?').run(uuid,delivered);
      return {};
    }
    check(r?.v===1 && ['open','visit','publish','copy','claim','pin','study','stop'].includes(r.op));
    const op=r.op;
    if(position?.floor!==undefined) policy.checkMap(policy.rules(position.floor),op);
    if(r.floor!==undefined) policy.checkMap(policy.rules(r.floor),op);
    if(op!=='visit' && op!=='stop') {
      if(now<(session.nextMap ?? 0)) return {busy:true};
      session.nextMap=now+150;
    }
    let item;
    if(op==='claim') {
      check(typeof receipt==='string');
      item=db.prepare('SELECT e.* FROM map_items JOIN editions e ON e.id=edition WHERE token=? AND claimed IS NULL').get(receipt);
      if(!item) return {spent:true};
    }
    const target=item ?? (r.floor!==undefined ? r : position);
    check(target && valid(target));
    const {floor,scope}=target;
    policy.checkMap(policy.rules(floor),op);
    const {marks,bounds}=chart(floor,scope);
    const at=position?.floor===floor && position.scope===scope ? cell(position.x,position.z,bounds) : -1;
    db.prepare('INSERT OR IGNORE INTO cartographers(uuid) VALUES(?)').run(uuid);
    let level=levelOf.get(uuid).level;
    const row=load.get(uuid,floor,scope);
    const state=row?JSON.parse(row.data):{own:empty(),learned:empty(),fresh:false};
    const {own,learned}=state;
    const persist=()=>save.run(uuid,floor,scope,JSON.stringify(state));
    if(at>=0 && survey(own,marks,at)) { state.fresh=true; persist(); }
    if(op==='visit') return {};
    let notice='',elapsed=0;
    const page=r.page ?? 0;
    check(Number.isInteger(page) && page>=0 && page<=1000000);
    let edition=library.get(floor,scope,uuid,uuid,page);
    const required=edition?.author===uuid?30:50;
    const key=floor+':'+scope;
    if(op!=='study') delete session.study;
    if(op==='study') {
      if(level!==100 || !(own.cells.length || learned.cells.length)) notice='Study requires a known chart and level 100.';
      else {
        const old=session.study;
        if(!old || old.key!==key || now-old.last>2000 || now<old.last) session.study={key,start:now};
        session.study.last=now;
        elapsed=Math.min(30000,now-session.study.start);
        if(elapsed===30000) {
          if(survey(own,marks,-1,true)) state.fresh=true;
          delete session.study;
          notice='Survey complete. Hostiles require scouting.';
          persist();
        }
      }
    } else if(op==='claim') {
      merge(learned,JSON.parse(item.data));
      db.prepare('UPDATE map_items SET claimed=?,pending=0 WHERE token=?').run(uuid,receipt);
      persist();
      notice='F'+floor+' '+scope+' chart added to your atlas.';
    } else if(op==='pin') {
      check(Number.isInteger(r.at) && tactics.includes(r.label));
      if(level<=70) notice='Strategy pins unlock at level 71.';
      else if(!own.cells.includes(r.at)) notice='Survey the site yourself first.';
      else {
        const same=own.pins.some(p=>p.at===r.at && p.name===r.label);
        if(!own.pins.some(p=>p.at===r.at) && own.pins.length>=16) notice='Remove a pin first. Limit 16.';
        else {
          own.pins=own.pins.filter(p=>p.at!==r.at);
          if(!same) own.pins.push({at:r.at,name:r.label,type:'pin'});
          state.annotated=JSON.stringify(own.pins)!==JSON.stringify(state.printedPins ?? []);
          persist();
          notice=same?'Pin removed.':'Strategy marked.';
        }
      }
    } else if(op==='publish' || op==='copy') {
      if(pending.get(uuid)) notice='Collect your pending item first.';
      else if(op==='copy') {
        if(!edition || edition.id!==r.id) notice='Check the selected edition.';
        else if(level<required) notice='Copying requires level '+required+'.';
        else { insert.run(randomUUID(),edition.id,uuid); notice='Copy ready.'; }
      } else if(!state.fresh && !state.annotated) notice='Survey new ground to publish.';
      else {
        const id=db.prepare('INSERT INTO editions(author,floor,scope,data) VALUES(?,?,?,?)')
          .run(uuid,floor,scope,JSON.stringify(own)).lastInsertRowid;
        insert.run(randomUUID(),id,uuid);
        if(state.fresh) db.prepare('UPDATE cartographers SET level=MIN(100,level+1) WHERE uuid=?').run(uuid);
        level=levelOf.get(uuid).level;
        state.printedPins=own.pins;
        state.annotated=false;
        state.fresh=false;
        persist();
        notice='Original ready. Share it by trading.';
      }
    }
    const known=empty();
    merge(known,learned);
    merge(known,own);
    const visible=marks.filter(p=>known.ids.includes(p.id)).map(p=>{
      const {at,type,name}=p;
      const detail=level<(p.level ?? 1)?'More at level '+p.level:p.detail || 'X '+p.x+'   Z '+p.z;
      return {at,type,name,detail};
    });
    let index=op==='publish'||op==='claim'?0:page;
    edition=library.get(floor,scope,uuid,uuid,index);
    if(!edition && index) {index=0; edition=library.get(floor,scope,uuid,uuid,index);}
    const view={v:1,floor,scope,at,level,elapsed,notice,fresh:state.fresh || !!state.annotated,
      cells:known.cells,marks:[...visible,...known.pins],page:index,
      older:!!library.get(floor,scope,uuid,uuid,index+1)};
    if(edition) {
      view.edition={id:edition.id,author:edition.username ?? 'Unknown',required:edition.author===uuid?30:50};
      const previous=JSON.parse(editionData.get(edition.id).data);
      const oldCells=new Set(previous.cells);
      const before=new Map(previous.pins.map(p=>[p.at,p.name]));
      const current=new Map(known.pins.map(p=>[p.at,p.name]));
      view.changes=known.cells.filter(at=>!oldCells.has(at) || before.get(at)!==current.get(at));
    }
    view.width=bounds.width;
    view.depth=bounds.depth;
    const local=new Set(own.cells);
    view.borrowed=known.cells.filter(at=>!local.has(at));
    if(Buffer.byteLength(JSON.stringify(view))>30000) { delete view.changes; delete view.borrowed; }
    const frame=Buffer.from(JSON.stringify(view));
    check(frame.length<=30000);
    const delivery=pending.get(uuid);
    return {frame:frame.toString('base64'),delivery:delivery&&policy.rules(delivery.floor).atlas?delivery:undefined,consumed:!!item,notice};
  });
}
module.exports={store,catalog};
