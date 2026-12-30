const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const test=require('node:test'), assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const js=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const {weapon,enhance,earn,reforge,need,power,quote}=vm.runInNewContext(js('rules')+'\n;({weapon,enhance,earn,reforge,need,power,quote})');
test('120/100 becomes 20/120',()=>{
 const w=weapon(); enhance(w,true); assert.deepEqual([w.level,w.xp,need(w.level),w.col,w.paid],[2,20,120,4992,3]);
});
test('large surplus spends one level at a time',()=>{
 const w=weapon(1,false,1,500); enhance(w,false); assert.equal(w.xp,400); enhance(w,false); assert.equal(w.xp,280);
});
test('insufficient XP or funds changes nothing',()=>{
 for(const params of [{xp:99},{col:7}]) {
  const w=Object.assign(weapon(),params), before=JSON.stringify(w);
  enhance(w,true); assert.equal(JSON.stringify(w),before);
 }
});
test('fees balance and both smiths produce equal levels',()=>{
 for(let l=1;l<30;l++) {
  const a=weapon(1,false,l,need(l)), b=weapon(1,false,l,need(l));
  a.cap=b.cap=30; enhance(a,true); enhance(b,false);
  assert.equal(a.level,l+1); assert.equal(b.level,a.level);
  assert.equal(a.col+a.paid+quote(l,true).sink,5000); assert.equal(b.col,5000-10*l);
 }
});
test('cap banks one bar, demands higher material and grants no free level',()=>{
 const w=weapon(1,false,10,265,5);
 earn(w,60); earn(w,40); enhance(w,false); reforge(w);
 assert.deepEqual([w.xp,w.cap,w.level,w.cores,w.col],[280,10,10,4,5000]);
 w.floor=6; reforge(w); reforge(w);
 assert.deepEqual([w.xp,w.cap,w.level,w.cores],[280,15,10,3]);
 enhance(w,true); assert.equal(w.level,11); assert.equal(w.xp,0);
});
test('entering a cap never erases overflow',()=>{
 const w=weapon(1,false,9,1000); enhance(w,true); earn(w,50);
 assert.equal(w.xp,740);
});
test('full progression uses four cores, stops at 30',()=>{
 const w=weapon(1,false,1,0,21);
 for(let i=1;i<30;i++){ if(w.level===w.cap) reforge(w); earn(w,need(i)); enhance(w,false) }
 assert.deepEqual([w.level,w.cap,w.cores,w.col],[30,30,0,650]);
 const before=JSON.stringify(w); reforge(w); earn(w,10); enhance(w,true); assert.equal(JSON.stringify(w),before);
});
test('starter loses to Floor 10 at level 10, and to Floor 21 at level 30',()=>{
 const p=(f,l)=>power(f,false,l,2,25);
 assert.ok(p(1,10)>p(9,1) && p(1,10)<p(10,1) && p(1,30)<p(21,1));
});
test('Floor 50 rare remains competitive, but Floor 75 wins after investment',()=>{
 const rare=l=>power(50,true,l,2,25), fresh=l=>power(75,false,l,2,25);
 assert.ok(rare(25)>fresh(1) && rare(25)<fresh(2));
 assert.ok(rare(30)>fresh(3) && rare(30)<fresh(4));
 console.log('Floor 75 common level 1 = 100. Rare level 25, rare level 30, common level 4:',[rare(25),rare(30),fresh(4)].map(n=>(100*n/fresh(1)).toFixed(1)));
});
test('simulated controls select all three scenarios and recompute comparisons',()=>{
 const nodes=Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(m=>[m[1],{style:{}}]));
 const buttons=[0,1,2].map(i=>({dataset:{i},setAttribute(){}}));
 vm.runInNewContext(js('rules')+'\n'+js('ui'),{document:{getElementById:id=>nodes[id],querySelectorAll:()=>buttons}});
 nodes.upgrade.onclick(); assert.equal(nodes.numbers.textContent,'20 / 120 XP');
 buttons[1].onclick(); nodes.raise.onclick(); nodes.upgrade.onclick(); assert.equal(nodes.rank.textContent,'LV 11 / 15');
 buttons[2].onclick(); assert.match(nodes.compare.textContent,/stronger/);
 nodes.newlevel.value=2; nodes.newlevel.oninput(); assert.match(nodes.compare.textContent,/weaker/);
});
