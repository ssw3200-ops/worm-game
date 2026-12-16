'use strict';
// Exercises the actual browser movement code with lightweight DOM/canvas stubs and a real Arena.
// It is a logic regression, not a browser rendering or production-network benchmark.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const {Arena,geometry,DT}=require('./arena.cjs');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function updateOnline'));
let time=0,queue=[],inputQueue=[],outputs=[];
const gradient={addColorStop(){}};
const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,measureText:()=>({width:30}),createPattern:()=>({})}, {get:(o,k)=>k in o?o[k]:()=>{}});
function el(){return {hidden:false,textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},setAttribute(){},addEventListener(){},getBoundingClientRect(){return {width:390,height:844,left:0,top:0}},getContext(){return ctx},querySelector:()=>el(),replaceChildren(){},appendChild(){},blur(){}}}
const elements=new Map(),doc={getElementById(id){if(!elements.has(id))elements.set(id,el());return elements.get(id)},createElement:()=>el(),querySelector:()=>el(),querySelectorAll:()=>[],addEventListener(){}};
const sandbox={document:doc,performance:{now:()=>time},localStorage:{getItem:()=>null,setItem(){}},addEventListener(){},requestAnimationFrame(){},clearInterval(){},clearTimeout(){},setInterval(){},setTimeout(){},location:{href:'http://localhost/',search:''},URL,URLSearchParams,console,fetch:async()=>({ok:true,json:async()=>({ok:true,online:2})}),AbortSignal,AbortController,matchMedia:()=>({matches:false})};
sandbox.window=sandbox;vm.createContext(sandbox);
vm.runInContext(script.replace('home();checkOnline();','window.probe={net,applySnapshot,updateOnline,start,home,update,keys,get player(){return player},get bots(){return bots},get mode(){return mode},bodyPoints};home();checkOnline();'),sandbox);
const c=sandbox.probe,arena=new Arena('PUBLIC_TEST');
let p=arena.join('local','tester',0),peer=arena.join('peer','friend',1);
for(let [s,x] of [[p,2600],[peer,2770]]){s.x=x;s.y=2600;s.a=s.target=0;s.inv=60;s.growth=35;geometry(s);s.trail=Array.from({length:180},(_,i)=>({x:s.x-i*5,y:s.y}))}
arena.snapshotCache=null;c.net.id='local';c.net.connected=true;c.net.ws={readyState:1,bufferedAmount:0,send(raw){let m=JSON.parse(raw);if(m.type==='input')inputQueue.push({due:time+50,m});outputs.push(m)},close(){}};
c.applySnapshot(arena.snapshot('local'));assert(c.net.active);assert(c.player.trail.length>=180);assert(c.bots.some(s=>s.id==='peer'));
let n=0,lastDue=0,localMaxStep=0,peerMaxStep=0,gapMotion=0;
for(let f=1;f<=360;f++){
 time=f*1000/60;
 if(f===50)c.keys.add('ArrowDown');if(f===100)c.keys.delete('ArrowDown');
 if(f===149)c.keys.add('ArrowRight');if(f===180)c.keys.delete('ArrowRight');
 while(inputQueue.length&&inputQueue[0].due<=time)arena.input('local',inputQueue.shift().m);
 if(f%2===0){arena.input('peer',{angle:Math.sin(f*.01),boost:false});arena.tick()}
 if(f%4===0&&!(f>=140&&f<=168)){let m=arena.snapshot('local',{food:++n%3===0,ranks:n%5===0});assert(m);let due=Math.max(lastDue+1,time+45+(n%4===0?95:15));lastDue=due;queue.push({due,m})}
 while(queue.length&&queue[0].due<=time)c.applySnapshot(queue.shift().m);
 let x=c.player.x,y=c.player.y,other=c.bots.find(s=>s.id==='peer'),ox=other?.x,oy=other?.y;
 c.updateOnline(1/60);
 let step=Math.hypot(c.player.x-x,c.player.y-y);localMaxStep=Math.max(localMaxStep,step);
 if(f>=140&&f<=168)gapMotion+=step;
 other=c.bots.find(s=>s.id==='peer');if(other&&Number.isFinite(ox))peerMaxStep=Math.max(peerMaxStep,Math.hypot(other.x-ox,other.y-oy));
 assert(c.bodyPoints(c.player).every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.r)));
 assert(c.bots.every(s=>Number.isFinite(s.x)&&Number.isFinite(s.y)&&s.netBody.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))));
 if(f===75)assert(c.player.y>2610,'local input must immediately turn the worm');
 if(f>20)assert(c.net.playTime<=c.net.serverTime+.076);
}
assert(gapMotion>25,'movement during 480ms gap');assert(localMaxStep<8,'local prediction step should stay smooth');assert(peerMaxStep<15,'remote interpolation should avoid large jumps');assert(c.net.inputs.length<=90);assert(outputs.filter(m=>m.type==='input').length>70);assert(time-c.net.lastState<300);
console.log('Client movement passed: irregular 15Hz snapshots, 100ms RTT, 480ms snapshot gap, input and recovery. Max frame steps:',localMaxStep.toFixed(2),peerMaxStep.toFixed(2));
c.home();c.start();c.keys.add('ArrowRight');for(let i=0;i<20;i++)c.update(DT);assert.equal(c.mode,'play');assert(!c.net.active);assert(c.player.trail.length>=180);console.log('Solo mode regression passed');
