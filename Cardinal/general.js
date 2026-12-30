'use strict';
const {decorate} = require('./skill-appearance');

// Coordinates in tenths of a grid cell. Parents are one-based within the
// branch. Zero is the shared origin. Keep IDs stable across balance changes.
const wing = [
  [10,10,0],[10,21,1],[22,10,1],[22,21,2,3],[10,32,2],
  [34,21,4],[22,32,4,5],[34,32,6,7],[46,32,8],[46,43,9],
];
const arm = [
  [16,0,0],[29,0,1],[40,-10,2],[40,10,2],[52,-10,3],
  [52,10,4],[52,0,5,6],[65,0,7],[65,-13,8],[65,13,8],
];
const paths = [
  ['strength','Strength','+0.25 attack damage',-1,1,arm],
  ['agility','Agility','+1% movement speed',1,1,arm],
  ['vitality','Vitality','+1 max health',-1,-1,wing],
  ['dexterity','Dexterity','+2% attack speed',1,-1,wing],
  ['defence','Defence','+1 armour',-1,1,wing],
  ['stability','Stability','+2% knockback resistance',1,1,wing],
];
const branches = paths.map(([id,name,bonus,sx,sy,shape])=>({
  id,name,bonus,nodes:shape.map(([x,y,...parents])=>[x*sx,y*sy,...parents]),
}));
const key=(id,n)=>'general_'+id+'_'+n;
const count=branches.reduce((sum,b)=>sum+b.nodes.length,0);
const interval=15;

function generalSnapshot(player,trees) {
  const levels=trees.reduce((sum,t)=>sum+t.level,0);
  const earned=Math.min(count,1+Math.floor(levels/interval));
  let spent=0;
  const tracks=branches.map(b=>{
    const owned=[];
    for(let i=1;i<=b.nodes.length;i++) if(player.skills.has(key(b.id,i))) owned.push(i);
    spent+=owned.length;
    return decorate({...b,owned});
  });
  return {points:Math.max(0,earned-spent),next:earned===count?0:interval-levels%interval,tracks};
}

// Only called with a snapshot freshly derived from this player's authoritative rows.
function spendGeneral(player,view,upgrade) {
  if(!upgrade || typeof upgrade.id!=='string' || !Number.isSafeInteger(upgrade.node)) return false;
  const track=view.tracks.find(t=>t.id===upgrade.id);
  const slot=upgrade.node;
  if(!track || slot<1 || slot>track.nodes.length || view.points<1 || track.owned.includes(slot)) return false;
  if(!track.nodes[slot-1].slice(2).every(parent=>!parent || track.owned.includes(parent))) return false;
  player.skills.set(key(track.id,slot),{level:1,xp:0});
  return true;
}

module.exports={generalSnapshot,spendGeneral};
