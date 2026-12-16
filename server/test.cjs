'use strict';
const assert=require('node:assert/strict');
const {Arena,MAX,RADIUS,WORLD,geometry,growthLevel,levelStart,dropPlan,findContactDeaths,headContact,body,RULES_VERSION}=require('./arena.cjs');
const a=new Arena('PUBLIC_TEST'),b=new Arena('ABC123');
let p=a.join('p','도깨비',3),q=a.join('q','해골',4);
assert.equal(a.humans(),2);assert.equal(a.worms.size,32);assert.equal(b.humans(),0);assert.equal(a.join('p','duplicate',0),null);
assert.equal(a.input('p',{angle:Infinity,boost:true}),false);assert.equal(a.input('p',{angle:0,boost:true,score:999999}),true);assert.equal(p.score,10);
p.growth=30;geometry(p);p.inv=2;q.inv=2;p.x=WORLD/2;p.y=WORLD/2;p.a=p.target=0;
for(let i=0;i<15;i++)a.advance(p);
assert.equal(p.growth,29);q.x=p.x+300;q.y=p.y;a.input('p',{angle:0,boost:false,seq:42});assert.equal(a.snapshot('p').ack,42);let compact=a.snapshot('p',{food:false,ranks:false});assert(!('food' in compact));assert(!('ranks' in compact));assert(a.snapshot('p').worms.some(s=>s.id==='p'));assert.equal(a.snapshot('p').humans,2);assert.equal(a.snapshot('p').worms.find(s=>s.id==='p').target,0);assert.strictEqual(a.snapshot('p').worms.find(s=>s.id==='p'),a.snapshot('q').worms.find(s=>s.id==='p'));let cached=a.snapshotCache;a.tick();assert.notEqual(a.snapshotCache,cached);
p.x=WORLD/2+RADIUS-1;p.y=WORLD/2;p.a=p.target=0;p.inv=0;a.tick();
assert(!a.worms.has('p'));assert(a.events.some(e=>e.id==='p'&&e.reason==='wall'));
assert.equal(a.humans(),1);a.leave('q');assert.equal(a.humans(),0);
for(let i=0;i<MAX;i++)assert(b.join('client'+i,'friend',i%12));
assert.equal(b.join('extra','extra',0),null);assert.equal(b.worms.size,32);
console.log('Arena simulation, isolation, validation, boosting, death and capacity passed');

// Directional hit regression: a rear or side impact never automatically kills both worms.
function demo(id,x,y,a,n=8,r=10){return {id,x,y,a,r,n,inv:0,prevX:x,prevY:y,prevA:a,trail:Array.from({length:180},(_,i)=>({x:x-Math.cos(a)*i*5,y:y-Math.sin(a)*i*5}))}}
function hits(...worms){return findContactDeaths(worms,body)}
let defender=demo('defender',2600,2600,0,16),attacker=demo('attacker',2540,2585,Math.PI/2);
let death=hits(defender,attacker);assert.equal(death.size,1);assert.equal(death.get(attacker).killer,defender);assert.equal(death.get(attacker).reason,'body');
attacker=demo('side-head',2600,2584,Math.PI/2);death=hits(defender,attacker);assert.equal(death.size,1);assert(death.has(attacker));assert(!death.has(defender));
defender.prevX=2596;attacker=demo('moving-side',2600,2588,Math.PI/2);death=hits(defender,attacker);assert(death.has(attacker)&&!death.has(defender),'side impact on a moving head is one-way');defender.prevX=2600;
attacker=demo('head-on',2618,2600,Math.PI);death=hits(defender,attacker);assert(death.has(attacker)&&death.has(defender));
attacker=demo('parallel',2600,2618,0);assert.equal(hits(defender,attacker).size,0);
attacker=demo('swept',2540,2611,Math.PI/2);attacker.prevY=2587;assert(hits(defender,attacker).has(attacker),'swept nose catches a fast crossing');
attacker.inv=1;assert.equal(hits(defender,attacker).size,0);assert.equal(hits(defender).size,0);
assert.equal(growthLevel(12),1);assert.equal(growthLevel(29),1);assert.equal(growthLevel(30),2);assert.equal(growthLevel(67),2);assert.equal(growthLevel(68),3);
for(let level=1;level<150;level++)assert.equal(growthLevel(levelStart(level)),level);
const small={growth:30,maxLevel:1},large={growth:150,maxLevel:1};geometry(small);geometry(large);assert(small.n<25&&small.r<10);assert(large.n>small.n&&large.r>small.r);assert(dropPlan(large).length>dropPlan(small).length);assert.equal(dropPlan(large).reduce((a,b)=>a+b,0),Math.round(150*.68)+3);
let testArena=new Arena('DROP_TEST');let victim=testArena.join('victim','victim',2);victim.growth=150;geometry(victim);let before=testArena.food.length;testArena.kill(victim,null,'body');const drops=testArena.food.slice(before);assert(drops.length===dropPlan(victim).length&&drops.every(f=>f.drop));assert.equal(drops.reduce((a,b)=>a+b.value,0),105);
assert.equal(testArena.snapshot([...testArena.worms.keys()][0]).rules,RULES_VERSION);
console.log('Directional head/body, head-on, parallel, swept, immunity, slower growth and round drop mass passed');
