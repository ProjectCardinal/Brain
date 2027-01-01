'use strict';
const {findItem}=require('../game');

function ensure(value,message='Invalid input',status=400) {
  if (!value) throw Object.assign(new Error(message),{status});
  return value;
}
function num(value,min=1,max=100000) {
  ensure(Number.isSafeInteger(value)&&value>=min&&value<=max,'Invalid integer');
  return value;
}
function key(value) {
  ensure(typeof value==='string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(value),'Invalid identifier');
  return value;
}
function list(value,max=32,min=1) {
  ensure(Array.isArray(value)&&value.length>=min&&value.length<=max,'Invalid list');
  return value;
}
function keys(value,max=32,min=1) {
  const entries=list(value,max,min).map(key);
  ensure(new Set(entries).size===entries.length,'Duplicate identifier');
  return entries;
}
function item(value) {
  const record=findItem(num(value,1,2147483647));
  ensure(record&&!record.Destroyed,'Invalid item');
  return value;
}
function materials(entries) {
  const result=list(entries,16).map(({itemId,count})=>({itemId:item(itemId),count:num(count)}));
  ensure(new Set(result.map(x=>x.itemId)).size===result.length,'Duplicate material');
  return result;
}
const DAY=86400000;
module.exports={ensure,num,key,list,keys,item,materials,DAY};
