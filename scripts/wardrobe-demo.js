'use strict';
// Original cuboid models. Texture names resolve in the player's own game.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../SAODungeonServer/example-scene/Resources');
const ink='black_concrete', navy='blue_terracotta', cyan='light_blue_concrete', white='white_concrete', gold='gold_block', teal='cyan_concrete', red='red_concrete';
function box(color,x,y,z,w,h,d) {return {color,from:[x,y,z],to:[x+w,y+h,z+d]}}
function model(id,boxes){
 // Center tall apparitions and keep every corner in the allowed cube.
 if (id==='echo') for(const b of boxes) { b.from[1]+=6; b.to[1]+=6; }
 for(const b of boxes) if([...b.from,...b.to].some(n=>!Number.isFinite(n)||n < -16||n > 32)) throw Error(id+' outside bounds');
 const textures={particle:'minecraft:block/'+boxes[0].color};
 const elements=boxes.map(({color,from,to})=>{
   textures[color]='minecraft:block/'+color;
   const faces=Object.fromEntries(['north','south','east','west','up','down'].map(f=>[f,{texture:'#'+color}]));
   return {from,to,faces};
 });
 const display={gui:{rotation:[18,-32,0],scale:[.83,.83,.83]}};
 if(id==='tidecloak') display.gui={rotation:[10,152,0],translation:[0,4,0],scale:[.72,.72,.72]};
 fs.writeFileSync(path.join(root,'models/item/'+id+'.json'),JSON.stringify({textures,elements,display})+'\n');
 fs.writeFileSync(path.join(root,'items/'+id+'.json'),JSON.stringify({model:{type:'minecraft:model',model:'projectcardinal:item/'+id}})+'\n');
}
model('wayfarer',[box(ink,1,7,1,14,1,14),box(navy,3,8,3,10,2,10),box(teal,3,10,3,10,1,10),
 box(navy,4,11,4,8,2,8),box(navy,6,13,5,6,2,6),box(navy,9,15,6,4,2,4),
 box(gold,11,9,2,2,3,2),box(white,12,11,3,1,4,2),box(cyan,13,14,3,1,3,2)]);
const cloak=[box(navy,3,-9,7,10,17,1),box(ink,2,6,6.8,12,2,1.2),box(teal,3,-11,7,10,2,1),
 box(gold,3,-9,6.8,10,1,.2),box(gold,7,-6,6.7,2,9,.3),box(white,7,1,6.5,2,2,.3)];
for(const sign of [-1,1]){
 cloak.push(box(teal,sign<0?2:13,-11,7,1,17,1),box(navy,sign<0?3:10,-12,7,3,1,1));
 for(let i=0;i<4;i++)cloak.push(box(cyan,7.5+sign*(i+1),1-i,6.6,1,1,.4),box(cyan,7.5+sign*(i+1),-5+i,6.6,1,1,.4));
}
model('tidecloak',cloak);
model('sigil',[box(gold,6,6,7,4,4,2),box(teal,7,7,6.5,2,2,3)]);
model('crystal',[box(teal,5,5,5,6,6,6),box(cyan,6,2,6,4,12,4),box(white,7,0,7,2,16,2),
 box('diamond_block',4,6,6,8,4,4),box('diamond_block',6,6,4,4,4,8),box(white,6,9,4.8,2,2,1)]);
const arc=[];
for(let i=-7;i<=7;i++){
 const y=12-Math.round(.15*i*i);
 arc.push(box(cyan,i+7.5,y-1,7,1,2,1),box(white,i+7.5,y+1,7,1,1,1));
}
model('crescent',arc);
// The apparition faces away from the viewpoint. Shoulder-length hair, mantle and hem.
model('echo',[box(navy,5,1,5,6,6,6),box(ink,5,0,10,6,6,1),box(ink,4,-2,6,1,8,5),box(ink,11,-2,6,1,8,5),
 box(gold,5,1,11,6,1,1),box(white,5,-8,6,6,9,4),box(cyan,4,-5,5,8,1,6),
 box(white,4,-13,5,8,5,6),box(white,3,-15,4,10,2,8),box(teal,3,-16,4,10,1,8),
 box(white,3,-7,7,2,8,3),box(white,11,-7,7,2,8,3),box(navy,5,-20,7,2,4,3),box(navy,9,-20,7,2,4,3)]);
model('phantom',[box(navy,5,13,5,6,6,6),box(teal,5,14,4,6,1,1),box(ink,5,5,6,6,8,4),
 box(teal,5,6,5,6,1,6),box(navy,1,11,6,5,2,3),box(navy,11,9,6,6,3,3),
 box(gold,16,8,6,2,5,3),box(white,18,10,6,12,1,2),box(cyan,18,9,6,9,1,2),
 box(ink,4,1,6,3,5,3),box(ink,0,-2,6,6,3,3),box(ink,9,1,7,4,5,3),box(navy,11,-6,7,3,8,3),
 box(teal,0,10,10,8,3,1),box(cyan,-6,11,10,6,2,1),box(navy,-10,13,10,7,1,1)]);
model('reach',[box(navy,5,5,0,6,6,12),box(gold,5,5,12,6,6,1),box('terracotta',6,6,13,4,4,4),
 ...[0,1,2,3].map(i=>box('terracotta',6+i,9,17,1,1,2+(i%3)))]);
for(let j=0;j<3;j++) {
 const boxes=[];
 for(let i=0;i<27;i++){
   const a=i*.24,r=10+j*2;
   const x=(i-13)*1.03, y=(j===0?.62:j===1?-.72:.08)*x+Math.cos(a)*.7;
   boxes.push(box(i%4===1?cyan:white,8+x,8+y,8+Math.sin(a)*r*.18,1.3,.85,.65));
 }
 model('streak'+j,boxes);
}
model('ember',Array.from({length:38},(_,i)=>box(i%3?red:'redstone_block',8+Math.sin(i*6.76)*(i%11),8+Math.cos(i*7.92)*(i%9),8+Math.sin(i*.7)*4,1,1,1)));
