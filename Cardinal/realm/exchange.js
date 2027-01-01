'use strict';

const {randomUUID}=require('node:crypto');
const {ensure,key,num,item,DAY}=require('./check');
const {findItem}=require('../game');

function hold(c,id,amount) {
  const count=(c.s.get('escrow',id)||0)+amount;
  ensure(count>=0,'Deposit accounting mismatch',409);
  c.s.put('escrow',id,count);
}
function withdraw(c,owner,itemId,count=1) {
  c.take(owner,itemId,count);
  const mark=c.s.get('piece',owner+':'+itemId);
  if(mark) c.s.remove('piece',owner+':'+itemId);
  return {itemId,count,mark};
}
function deliver(c,owner,{itemId,count,mark}) {
  c.edit(owner).addItemById(itemId,count);
  if(mark) c.s.put('piece',owner+':'+itemId,mark);
}
// An offline or full winner can claim later without blocking anyone else's refund.
function locker(c,owner,goods) {
  const id=randomUUID();
  c.s.put('locker',id,{owner,goods});
  hold(c,owner,1);
  c.notify(owner,'delivery',{id,itemId:goods.itemId,count:goods.count});
}
function sales(c,id) {
  return (c.s.get('sales',id)||[]).filter(x=>x.ts>=c.now-30*DAY);
}
function sale(c,goods,price) {
  const id=goods.itemId;
  const {level=1,repairs=0,condition=100,enhancements=0}=goods.mark||{};
  c.s.put('sales',id,[...sales(c,id).slice(-199),{price,ts:c.now,level,repairs,condition,enhancements}]);
}
function range(rows) {
  const prices=rows.map(x=>x.price).sort((a,b)=>a-b);
  const at=f=>prices[Math.floor((prices.length-1)*f)]??null;
  return {samples:prices.length,low:at(.25),median:at(.5),high:at(.75)};
}
function checkPrice(c,id,price,accept) {
  const ref=range(sales(c,id));
  if(ref.samples&&Math.abs(price-ref.median)>ref.median*.5&&accept!==ref.median)
    return {warning:'Confirm market deviation',reference:ref};
}
function settle(c,{id}) {
  const lot=c.load('lot',id);
  ensure(lot.end<=c.now);
  const [winner,...losers]=lot.bids.sort((a,b)=>b.price-a.price);
  for(const {buyer,price} of losers) {
    c.money(buyer,price);
    hold(c,buyer,-1);
  }
  if(winner) {
    c.money(lot.seller,winner.price);
    hold(c,winner.buyer,-1);
    sale(c,lot.goods,winner.price);
  }
  locker(c,winner?.buyer||lot.seller,lot.goods);
  hold(c,lot.seller,-1);
  c.s.remove('lot',id);
  c.notify(lot.seller,'closed',{id,price:winner?.price||0});
  return {closed:true};
}

function concentration(c,id,book) {
  if(!book.critical) return;
  const counts=new Map();
  for(const ask of book.asks) counts.set(ask.owner,(counts.get(ask.owner)||0)+1);
  const topTwo=[...counts.values()].sort((a,b)=>b-a).slice(0,2).reduce((a,b)=>a+b,0);
  const high=book.asks.length>=4&&topTwo/book.asks.length>=.75;
  if(high&&!book.alert) c.notify('operators','concentration',{itemId:id,topTwo,total:book.asks.length});
  book.alert=high;
}
// Each order is a single unit. Stable price/time priority and a uniform marginal price on reopening.
function match(c,id,book,reopening=false) {
  book.asks.sort((a,b)=>a.price-b.price);
  book.bids.sort((a,b)=>b.price-a.price);
  let count=0;
  while(count<Math.min(book.asks.length,book.bids.length)&&book.asks[count].price<=book.bids[count].price) count++;
  const clearing=count?Math.floor((book.asks[count-1].price+book.bids[count-1].price)/2):0;
  for(let i=0;i<count;i++) {
    const bid=book.bids[0],ask=book.asks[0];
    const price=reopening?clearing:ask.price;
    if(!reopening&&Math.abs(price-book.reference)>book.reference*.3) {book.until=c.now+60000;break;}
    c.money(ask.owner,price);
    c.money(bid.owner,bid.price-price);
    hold(c,bid.owner,-1);
    hold(c,ask.owner,-1);
    locker(c,bid.owner,ask.goods);
    sale(c,ask.goods,price);
    book.reference=price;
    book.asks.shift();
    book.bids.shift();
  }
  concentration(c,id,book);
  c.s.put('book',id,book,book.until);
  return {reference:book.reference,pausedUntil:book.until,asks:book.asks.length,bids:book.bids.length};
}

const player={
  claim(c,{id}) {
    const claim=c.load('locker',key(id));
    ensure(claim.owner===c.actor,'Wrong owner',403);
    deliver(c,c.actor,claim.goods);
    c.s.remove('locker',id);
    hold(c,c.actor,-1);
    return {received:claim.goods};
  },
  prices(c,{itemId,level=1,condition=100,enhancements=0}) {
    num(level,1,1000);num(condition,0,100);num(enhancements,0);
    return range(sales(c,item(itemId)).filter(x=>Math.abs(level-x.level)<=2&&
      Math.abs(condition-x.condition)<=10&&Math.abs(enhancements-x.enhancements)<=1));
  },
  auction(c,{itemId,reserve,minutes}) {
    const id=randomUUID(),end=c.now+num(minutes,1,10080)*60000;
    const goods=withdraw(c,c.actor,item(itemId));
    hold(c,c.actor,1);
    c.s.put('lot',id,{seller:c.actor,goods,reserve:num(reserve,1,1e9),end,bids:[]},end);
    return {id,end,reserve,itemId};
  },
  lot(c,{id}) {
    const {end,reserve,goods}=c.load('lot',key(id));
    return {end,reserve,itemId:goods.itemId};
  },
  bid(c,{id,price,accept}) {
    const lot=c.load('lot',key(id));
    ensure(lot.end>c.now&&lot.seller!==c.actor&&lot.bids.length<64&&!lot.bids.some(x=>x.buyer===c.actor),'Bid unavailable',409);
    num(price,lot.reserve,1e9);
    const warning=checkPrice(c,lot.goods.itemId,price,accept);
    if(warning) return warning;
    c.money(c.actor,-price);
    hold(c,c.actor,1);
    lot.bids.push({buyer:c.actor,price});
    c.s.put('lot',id,lot,lot.end);
    return {reserved:price};
  },
  order(c,{itemId,price,side,accept}) {
    const book=c.load('book',item(itemId));
    num(price,1,1e9);
    const warning=checkPrice(c,itemId,price,accept);
    if(warning) return warning;
    ensure(side==='sell'||side==='buy');
    const sell=side==='sell',queue=sell?book.asks:book.bids;
    ensure(queue.length<64&&!(sell?book.bids:book.asks).some(x=>x.owner===c.actor),'Order unavailable',409);
    const order={id:randomUUID(),owner:c.actor,price};
    if(sell) order.goods=withdraw(c,c.actor,itemId);
    else c.money(c.actor,-price);
    hold(c,c.actor,1);
    queue.push(order);
    if(book.until) {
      concentration(c,itemId,book);
      c.s.put('book',itemId,book,book.until);
      return {id:order.id,pausedUntil:book.until};
    }
    return {id:order.id,...match(c,itemId,book)};
  },
  cancelOrder(c,{itemId,id}) {
    const book=c.load('book',item(itemId));
    for(const queue of [book.asks,book.bids]) {
      const i=queue.findIndex(x=>x.id===id&&x.owner===c.actor);
      if(i<0) continue;
      const [order]=queue.splice(i,1);
      if(order.goods) locker(c,c.actor,order.goods);
      else c.money(c.actor,order.price);
      hold(c,c.actor,-1);
      concentration(c,itemId,book);
      c.s.put('book',itemId,book,book.until);
      return {cancelled:true};
    }
    ensure(false,'Missing order',404);
  },
  trade(c,{to,itemId,price,accept}) {
    const seller=c.actor,id=randomUUID(),buyer=key(to);
    ensure(c.player(seller).inventory.has(item(itemId)));
    num(price,1,1e9);
    const warning=checkPrice(c,itemId,price,accept);
    if(warning) return warning;
    c.contact(seller,buyer);
    const proof=[seller,buyer].map(uuid=>[c.online(uuid).proof,c.s.revision(uuid)]);
    c.s.put('trade',id,{seller,buyer,itemId,price,proof,until:c.now+60000},c.now+60000);
    c.notify(buyer,'trade',{seller,id,itemId,price});
    return {id};
  },
  confirmTrade(c,{id,accept}) {
    const {seller,buyer,itemId,price,proof,until}=c.load('trade',key(id));
    ensure(buyer===c.actor,'Wrong buyer',403);
    ensure(c.now<until&&[seller,buyer].every((uuid,i)=>proof[i][0]===c.online(uuid).proof&&
      proof[i][1]===c.s.revision(uuid))&&!c.s.get('block',seller+':'+buyer)&&!c.s.get('block',buyer+':'+seller),'Trade void',409);
    const warning=checkPrice(c,itemId,price,accept);
    if(warning) return warning;
    const goods=withdraw(c,seller,itemId);
    deliver(c,buyer,goods);
    c.money(buyer,-price);c.money(seller,price);
    sale(c,goods,price);
    c.s.remove('trade',id);
    return {completed:true};
  },
  ship(c,{depot,itemId,count}) {
    const batch=c.s.get('depot',key(depot))||[];
    ensure(batch.length<128);
    const parcel={id:randomUUID(),owner:c.actor,goods:withdraw(c,c.actor,item(itemId),num(count))};
    hold(c,c.actor,1);
    batch.push(parcel);
    c.s.put('depot',depot,batch);
    return {receipt:parcel.id};
  },
};
const admin={
  market(c,{itemId,reference,critical=false}) {
    ensure(!findItem(item(itemId)).Unique&&!c.s.get('book',itemId));
    c.s.put('book',itemId,{reference:num(reference,1,1e9),critical:critical===true,asks:[],bids:[],until:null});
    return {opened:true};
  },
  alerts:(c,{after=0})=>({messages:c.s.inbox('operators',num(after,0,Number.MAX_SAFE_INTEGER))}),
  deliver(c,{depot}) {
    const parcels=c.load('depot',key(depot));
    const shipment=randomUUID();
    for(const {owner,goods,id} of parcels) {
      locker(c,owner,goods);
      hold(c,owner,-1);
      c.notify(owner,'receipt',{depot,shipment,receipt:id});
    }
    c.s.remove('depot',depot);
    return {shipment,delivered:parcels.length};
  }
};
const timer={lot:settle,trade:(c,{id})=>c.s.remove('trade',id),book(c,{id}) {
  const book=c.load('book',id);
  book.until=null;
  return match(c,Number(id),book,true);
}};
module.exports={player,admin,timer,withdraw,deliver};
