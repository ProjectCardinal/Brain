'use strict';

const {worlds,floors}=require('./floor-rules.json');
const defaults={atlas:true,chat:true,social:true,publishing:true,shader:'none'};
const valid=f=>Number.isInteger(f)&&f>=1&&f<=100;
for(const [id,rule] of Object.entries(floors)) {
  if(!valid(Number(id))||String(Number(id))!==id||!rule||
    Object.keys(rule).some(k=>!Object.hasOwn(defaults,k))||
    Object.keys(defaults).some(k=>k==='shader'?!['none','greyscale','black_white'].includes(rule[k]):typeof rule[k]!=='boolean'))
    throw new Error('Invalid floor rule '+id);
}
for(const [name,f] of Object.entries(worlds))
  if(!name||!valid(f)) throw new Error('Invalid world mapping '+name);

function rules(floor) {
  if(!valid(floor)) throw Object.assign(new Error('Invalid floor'),{status:400});
  return Object.freeze({v:1,floor,...(floors[floor]??defaults)});
}
function resolve({world,floor},fallback) {
  if(typeof world!=='string'||!world.length||world.length>256)
    throw Object.assign(new Error('World required'),{status:400});
  const mapped=Object.hasOwn(worlds,world)?worlds[world]:undefined;
  if(mapped!==undefined&&floor!==undefined&&mapped!==floor)
    throw Object.assign(new Error('Inconsistent floor mapping'),{status:409});
  return rules(mapped??floor??fallback);
}
function checkMap(access,op) {
  if(!access.atlas||(!access.publishing&&['publish','copy','pin'].includes(op)))
    throw Object.assign(new Error('Chart operation disabled here'),{status:403});
}
const waiting=Object.freeze({atlas:false,chat:false,social:false,publishing:false});
module.exports={rules,resolve,checkMap,waiting};
