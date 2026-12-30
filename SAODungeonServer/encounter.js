'use strict';
// Stage examples for the actor's approved connection. No game outcomes are decided here.
// Pass the game node's equipped definitions. Inventory ownership is checked before this projection.
function outfit(uuid,equipped,weapon) {
 const slots={};
 for(const {visual} of equipped) {
   if(!visual) continue;
   const {slot,model}=visual;
   if(!['head','back','chest','waist','left','right'].includes(slot) ||
      typeof model!=='string' || !/^[a-z0-9_-]{1,64}$/.test(model) || Object.hasOwn(slots,slot))
     throw new TypeError('Invalid or occupied cosmetic slot');
   slots[slot]=model;
 }
 return {uuid,slots,...(weapon ? {weapon} : {})};
}
const portrait=uuid=>outfit(uuid,[
 {visual:{slot:'head',model:'wayfarer'}},
 {visual:{slot:'back',model:'tidecloak'}},
 {visual:{slot:'chest',model:'sigil'}}
],'sword');
const camera=(tick,at,yaw,pitch,line='')=>({tick,at,yaw,pitch,line});
const key=(tick,...rotate)=>({tick,rotate});
function wardrobe(uuid) {
 const actor=portrait(uuid);
 actor.pose={right:[key(0,0,0,0),key(15,-28,0,8),key(29,-95,20,15),key(48,0,0,0)]};
 return {world:'minecraft:overworld',avatars:[actor],environment:{time:6000,weather:'clear'},
   panels:[
     {id:'wayfarers',title:'Wayfarer supplies',template:'shop',rows:[
       {label:'Warp crystal',model:'crystal',price:80,action:'buy_return'},
       {label:'Tide cloak',model:'tidecloak',price:310,action:'buy_cloak'},
       {label:'Felt hat',model:'wayfarer',price:150,action:'buy_hat'}]},
     {id:'errands',title:'Relay tasks',template:'quest',rows:[{label:'Repair the relay',percent:60}]},
     {id:'squad',title:'Companions',template:'party',rows:[{label:'Lumen',percent:82}]},
     {id:'keeper',title:'Keeper',template:'dialogue',rows:[{label:'The road is open.'},{label:'Where next?',action:'ask_road'}]}]};
}
// Use the target's feet as origin. Facing +Z in the sample encounter.
function finisher(uuid,[x,y,z],role='attacker') {
 const at=(a,b,c)=>[x+a,y+b,z+c];
 const actor=portrait(uuid);
 actor.pose={right:[key(0,0,0,0),key(8,-130,0,-40),key(14,-35,40,60),key(24,-95,-12,-50),key(36,0,0,0)]};
 const objects=[0,1,2,0,2,1].map((n,i)=>({id:'cut'+i,model:'streak'+n,at:at(0,.62+i%3*.34,-.45),scale:2.25,
   start:6+i*5,duration:7,particle:'spark',spin:i%2?-48:48}));
 for(let i=0;i<6;i++){
   const side=i%2===0?1:-1;
   objects.push({id:'dash'+i,model:'phantom',at:at(side*2,.68+.16*(i%3),.35),
     end:at(-side*2,1.28-.16*(i%3),-.35),period:10,scale:1.1,start:4+i*5,duration:6,particle:'soul'});
 }
 objects.push({id:'memory',model:'echo',at:at(0,1.08,3.15),scale:1.22,start:36,duration:40,particle:'petal'},
    {id:'arm',model:'reach',at:at(.43,.92,1.06),end:at(.24,1.33,1.65),period:50,scale:.62,start:49,duration:27},
    {id:'burst',model:'ember',at:at(0,1.1,0),scale:2.3,start:76,duration:14,spin:155,particle:'mist'});
 const shots=[camera(0,at(-2,1.7,-3),-34,10,'Winter requiem'),camera(15,at(1.4,1.2,-3),25,5),
   camera(29,at(2.6,1.9,-1.7),57,13),camera(36,at(0,1.61,.49),0,3),camera(72,at(0,1.52,.7),0,2),
   camera(76,at(0,1.62,-3.4),0,9),camera(94,at(0,1.62,-3.9),0,6)];
 if(role==='victim') shots.splice(0,3,camera(0,at(0,1.6,-.92),0,12),camera(28,at(0,1.6,-.95),0,8));
 return {world:'minecraft:overworld',environment:{time:13000,weather:'clear',fog:'#404a79',fogEnd:24},
    avatars:[actor],objects,camera:shots,cinematicObjects:true,ultimate:true};
}
// An introductory flyover for present() or presentTogether().
function citadel([x,y,z]) {
 const shot=(tick,a,b,c,pitch,line='')=>camera(tick,[x+a,y+b,z+c],Math.atan2(a,-c)*180/Math.PI,pitch,line);
 return {world:'minecraft:overworld',cinematic:{id:'citadel_gate_v1',skip:'after_first',protect:true},
   environment:{time:11900,weather:'clear'},
   camera:[shot(0,-24,20,-30,22,'The Citadel'),shot(65,-10,14,-28,16),
     shot(130,8,9,-21,10),shot(185,7,4,-12,0),shot(230,0,2,-6,-16,'The western gate')]};
}
module.exports={outfit,wardrobe,finisher,citadel};
