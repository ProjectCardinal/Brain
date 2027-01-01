'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {MIGRATIONS}=require('../db');
const {store,catalog}=require('../cartography');
const sites=require('../../ClientMod/floor-test/atlas-sites.json');

function setup(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec("CREATE TABLE players(uuid TEXT PRIMARY KEY,username TEXT); INSERT INTO players VALUES('a','Alice'),('b','Bob'),('c','Carol')");
  MIGRATIONS.find(m=>m.version===9).up(db);
  const run=store(db,fn=>fn(),sites);
  let time=100,session={};
  const position={floor:1,scope:'floor',x:0,z:0};
  const call=(id,op,r={},pos=position,receipt,delta=200)=>{
    const result=run(id,{request:{v:1,op,...r},position:pos,receipt},session,time+=delta);
    return {...result,...(result.frame?JSON.parse(Buffer.from(result.frame,'base64')):{})};
  };
  function level(id,n) {
    db.prepare('INSERT INTO cartographers VALUES(?,?) ON CONFLICT(uuid) DO UPDATE SET level=excluded.level').run(id,n);
  }
  const ack=(id,d)=>run(id,{delivered:d.token},session,time);
  return {position,level,call,ack,reconnect(){session={};}};
}

test('all floors project into separate grids',()=>{
  for(let f=1;f<=100;f++) assert.ok(catalog(f,'floor',sites).marks.every(p=>p.at>=0 && p.at<625));
});
test('one original per new survey, immutable claims, no laundering or cross-scope bleed',t=>{
  const {call,position,ack}=setup(t);
  const p=call('a','publish');
  assert.deepEqual(p.changes,[]);
  assert.ok(p.width>0 && p.depth>0);
  ack('a',p.delivery);
  assert.equal(call('a','publish').delivery,undefined);
  call('a','visit',{}, {...position,x:9664,z:1312});
  const b=call('b','claim',{}, {...position,scope:'boss'},p.delivery.token);
  assert.deepEqual(b.borrowed,b.cells);
  assert.ok(call('a','open',{},position).changes.length>0);
  assert.equal(b.marks.length,1);
  assert.equal(b.marks[0].name,'Town of Beginnings');
  assert.equal(call('b','publish',{floor:1,scope:'floor'},null).delivery,undefined);
  for(const scope of ['boss','labyrinth']) {
    const chart=call('b','open',{floor:1,scope},null);
    assert.deepEqual(chart.cells,[]);
  }
  assert.throws(()=>call('a','open',{floor:101,scope:'floor'}));
  assert.throws(()=>call('a','open',{floor:2,scope:'city'}));
  assert.throws(()=>call('a','visit',{}, {...position,x:NaN}));
});
test('copy boundaries follow original authorship across multiple generations',t=>{
  const {call,level,ack,position}=setup(t);
  level('a',28);
  const first=call('a','publish');
  ack('a',first.delivery);
  const id=first.edition.id;
  assert.ok(!call('a','copy',{id}).delivery);
  level('a',30);
  const own=call('a','copy',{id});
  assert.equal(own.level,30);
  assert.notEqual(own.delivery.token,first.delivery.token);
  level('b',49);
  assert.ok(!call('b','copy',{id}).delivery);
  call('b','claim',{},position,own.delivery.token);
  assert.ok(!call('b','copy',{id}).delivery);
  level('b',50);
  const copy=call('b','copy',{id});
  assert.equal(copy.level,50);
  const last=call('c','claim',{},position,copy.delivery.token);
  assert.equal(last.edition.author,'Alice');
  assert.equal(last.edition.required,50);
  assert.equal(call('a','claim',{},position,copy.delivery.token).spent,true);
});
test('tactics are scoped to personal surveys strictly above 70 and survive trade',t=>{
  const {call,level,position,ack}=setup(t);
  const pin={at:312,label:'Rally'};
  level('a',70);
  assert.equal(call('a','pin',pin).marks.length,1);
  level('a',71);
  assert.equal(call('a','pin',{...pin,at:0}).marks.length,1);
  assert.equal(call('a','pin',pin).marks.length,2);
  assert.equal(call('a','pin',pin).marks.length,1);
  call('a','pin',pin);
  const item=call('a','publish');
  ack('a',item.delivery);
  assert.ok(call('a','pin',{...pin,label:'Retreat'}).fresh);
  const annotated=call('a','publish');
  assert.ok(annotated.delivery);
  assert.equal(annotated.level,item.level);
  assert.ok(call('b','claim',{},position,item.delivery.token).marks.some(p=>p.type==='pin'));
  assert.throws(()=>call('b','pin',{...pin,label:'arbitrary'}));
});
test('study requires 30 continuous seconds at level 100 and never reveals unseen threats',t=>{
  const {call,level,position,reconnect}=setup(t);
  level('a',99);
  const pulse=(delta=1000)=>call('a','study',{},position,undefined,delta);
  pulse();
  assert.equal(pulse().elapsed,0);
  level('a',100);
  assert.equal(pulse().elapsed,0);
  assert.equal(pulse().elapsed,1000);
  call('a','stop');
  assert.equal(pulse().elapsed,0);
  assert.equal(pulse(2001).elapsed,0);
  reconnect();
  assert.equal(pulse().elapsed,0);
  for(let i=1;i<30;i++) assert.equal(pulse().cells.length,9);
  const full=pulse();
  assert.equal(full.elapsed,30000);
  assert.equal(full.cells.length,625);
  assert.equal(full.marks.filter(p=>p.type==='quest').length,8);
  assert.ok(full.marks.some(p=>p.type==='labyrinth'));
  assert.ok(full.marks.every(p=>['town','quest','labyrinth'].includes(p.type)));
  const original=call('a','publish');
  assert.equal(original.level,100);
  const received=call('b','claim',{},position,original.delivery.token);
  assert.equal(received.marks.length,full.marks.length);
  const ridge={...position,x:2000,z:-8000};
  assert.equal(call('b','open',{},ridge).marks.at(-1).detail,'More at level 50');
  level('b',50);
  assert.equal(call('b','open',{},ridge).marks.at(-1).detail,'Approach from the east');
});
