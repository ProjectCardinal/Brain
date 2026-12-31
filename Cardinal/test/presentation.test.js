'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {stagePacket,stageStream}=require('../stage');
const {validateStyle}=require('../skill-appearance');
const {wardrobe,finisher}=require('../../SAODungeonServer/encounter');
const uuid='00000000-1234-4234-a000-000000000000';
test('cape equip, removal and socket conflicts',()=>{
 const {outfit}=require('../../SAODungeonServer/encounter');
 const hat={visual:{slot:'head',model:'wayfarer'}}, cape={visual:{slot:'back',model:'tidecloak'}};
 assert.deepEqual(outfit(uuid,[hat,cape]).slots,{head:'wayfarer',back:'tidecloak'});
 assert.deepEqual(outfit(uuid,[hat]).slots,{head:'wayfarer'});
 assert.throws(()=>outfit(uuid,[cape,cape]));
});
test('wardrobe does not allocate privileged actions',()=>{
 const s=stageStream();
 const a=s.sync(wardrobe(uuid));
 assert.equal(s.action({revision:a.revision,action:'wayfarer'}),null);
 assert.equal(s.action({revision:a.revision,action:'buy_hat'}).kind,'button');
 s.sync(finisher(uuid,[0,3,6]));
 assert.equal(s.action({revision:a.revision,action:'buy_hat'}),null);
});
test('all authored models stay inside Minecraft cuboid limits',()=>{
 const root='../../SAODungeonServer/example-scene/Resources/';
 const stage=wardrobe(uuid);
 const keys=new Set(['crescent',...Object.values(stage.avatars[0].slots),
    ...stage.panels[0].rows.map(r=>r.model),...finisher(uuid,[1,1,1]).objects.map(o=>o.model)]);
 for (const id of keys) {
   const item=require(root+'items/'+id+'.json');
   assert.equal(item.model.model,'projectcardinal:item/'+id);
   const model=require(root+'models/item/'+id+'.json');
   assert.ok(model.elements.length);
   for(const {from,to,faces} of model.elements) {
     for(let i=0;i<3;i++) assert.ok(from[i]>=-16 && to[i]<=32 && to[i]>from[i],id);
     for(const face of Object.values(faces)) assert.ok(model.textures[face.texture.slice(1)],id);
   }
 }
});
test('bad slots, model paths, prices and pose keys are rejected',()=>{
 for(const mutate of [s=>s.avatars.push(s.avatars[0]), s=>s.avatars[0].slots.back='../file',
   s=>s.avatars[0].slots.bad='cloak',s=>s.avatars[0].pose.right[1].tick=0,
   s=>s.avatars[0].pose.right[0].rotate[2]=181,s=>s.panels[0].template='command',
   s=>s.panels[0].rows[0].price=-1,s=>s.panels[1].rows[0].percent=101]) {
   const s=wardrobe(uuid); mutate(s); assert.throws(()=>stagePacket(s,1));
 }
 validateStyle({model:'crystal'});
 assert.throws(()=>validateStyle({model:'https://bad'}));
});
test('mandatory playback is bounded and opt-in',()=>{
 const camera=[{tick:0,at:[0,0,0]},{tick:200,at:[1,1,1]}];
 const stage={world:'minecraft:overworld',camera};
 assert.equal(stagePacket(stage,1).state.ultimate,undefined);
 assert.equal(stagePacket({...stage,ultimate:true},1).state.ultimate,true);
 for(const bad of [{ultimate:'true'},{camera:[]},{camera:camera.slice(1)},{camera:camera.slice(0,1)},
    {camera:[camera[0],{...camera[1],tick:2147483647}]}])
   assert.throws(()=>stagePacket({...stage,ultimate:true,...bad},1));
});
test('Brain resolves first viewing, cancellation and protected playback per revision',()=>{
 const seen=new Set(), stream=stageStream(id=>seen.has(id),id=>seen.add(id));
 const stage={world:'minecraft:overworld',camera:[{tick:0,at:[0,0,0]},{tick:6000,at:[96,10,0]}],
   cinematic:{id:'city',skip:'after_first',protect:true}};
 const read=()=>JSON.parse(Buffer.from(stream.sync(stage).frame,'base64')).cinematic;
 assert.deepEqual(read(),{id:'city',skippable:false,protect:true});
 assert.equal(read().skippable,false);
 assert.equal(stream.complete(1),false);
 assert.equal(stream.complete(2),true);
 assert.equal(stream.complete(2),false);
 assert.deepEqual(read(),{id:'city',skippable:true,protect:false});
 for(const bad of [{ultimate:true},{startGameTick:0},{cinematic:{...stage.cinematic,skip:'sometimes'}},
   {cinematic:{...stage.cinematic,protect:1}},{cinematic:{...stage.cinematic,skippable:true}}])
   assert.throws(()=>stagePacket({...stage,...bad},1));
 assert.equal(stagePacket({...stage,ultimate:true,cinematic:{id:'boss',skip:'never'}},1).state.cinematic.skippable,false);
});
test('both perspectives reference packaged models and end together',()=>{
 const scenes=['attacker','victim'].map(role=>stagePacket(finisher(uuid,[400,5,300],role),1).state);
 assert.notDeepEqual(scenes[0].camera[0],scenes[1].camera[0]);
 for(const s of scenes) {
   assert.equal(s.ultimate,true);
   assert.equal(s.camera.at(-1).tick,94);
   for (const o of s.objects) {
     assert.ok(o.start+o.duration<=94);
     const item=require('../../SAODungeonServer/example-scene/Resources/items/'+o.model+'.json');
     assert.equal(item.model.model,'projectcardinal:item/'+o.model);
   }
 }
});
