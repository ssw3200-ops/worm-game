'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {WebSocketServer,WebSocket}=require('ws');
const {Arena,MAX,RULES_VERSION}=require('./arena.cjs');
const {performance}=require('node:perf_hooks');
const rooms=new Map(),clients=new Map(),MAX_ROOMS=4,MAX_CONNECTIONS=40;
const port=Number(process.env.PORT)||3000;
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,rules:RULES_VERSION,online:[...rooms.values()].reduce((n,r)=>n+r.humans(),0),rooms:rooms.size,capacity:MAX}))}
 if(u.pathname==='/'||u.pathname==='/index.html'||u.pathname==='/worm-game/'||u.pathname==='/worm-game'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});return fs.createReadStream(path.join(root,'index.html')).pipe(res)}
 if(u.pathname==='/online-config.js'||u.pathname==='/worm-game/online-config.js'){res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-cache'});return res.end('window.JELLYWORM_SERVER=location.origin;')}
 res.writeHead(404);res.end('Not found')
});
const wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
server.on('upgrade',(req,socket,head)=>{let origin=req.headers.origin;let valid=false;try{let u=new URL(origin);valid=u.origin==='https://ssw3200-ops.github.io'||u.host===req.headers.host||u.hostname==='localhost'||u.hostname==='127.0.0.1'}catch{}if(req.url!='/ws'||!valid||wss.clients.size>=MAX_CONNECTIONS){socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return}wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))});
function send(ws,m){if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<512000)ws.send(JSON.stringify(m))}
function createRoom(code){if(rooms.size>=MAX_ROOMS)return null;let a=new Arena(code);rooms.set(code,a);return a}
function randomCode(){let code;do{code=crypto.randomBytes(4).toString('hex').slice(0,6).toUpperCase()}while(rooms.has(code));return code}
function leave(ws){let c=clients.get(ws);if(c?.arena){c.arena.leave(c.id);c.arena.lastUse=Date.now();c.arena=null}clients.delete(ws)}
wss.on('connection',ws=>{let c={id:crypto.randomUUID(),arena:null,alive:true,rate:0,stamp:Date.now(),joined:false,v2:false,snapCount:0};clients.set(ws,c);ws.on('error',()=>{});ws.on('pong',()=>c.alive=true);ws.on('close',()=>leave(ws));ws.on('message',raw=>{let t=Date.now();if(t-c.stamp>=1000){c.stamp=t;c.rate=0}if(++c.rate>60){ws.close(1008,'rate limit');return}let m;try{m=JSON.parse(raw.toString())}catch{return}if(!m||typeof m!=='object')return;
 if(m.type==='join'&&!c.joined){let a;if(m.mode==='create'){a=createRoom(randomCode())}else if(m.mode==='friend'){let code=String(m.room||'').toUpperCase();if(!/^[A-F0-9]{6}$/.test(code)||!rooms.has(code)){send(ws,{type:'error',message:'존재하지 않는 방이에요.'});return}a=rooms.get(code)}else{a=[...rooms.values()].find(r=>r.code.startsWith('PUBLIC')&&r.humans()<MAX)||createRoom('PUBLIC'+randomCode())}if(!a||a.humans()>=MAX){send(ws,{type:'error',message:'경기장이 가득 찼어요. 잠시 후 다시 시도해 주세요.'});return}let s=a.join(c.id,m.name,m.skin);if(!s)return;c.arena=a;c.joined=true;c.v2=m.protocol===2;send(ws,{type:'joined',id:c.id,room:a.code,private:!a.code.startsWith('PUBLIC')});send(ws,a.snapshot(c.id));return}
 if(m.type==='input'&&c.arena)c.arena.input(c.id,m);if(m.type==='ping'&&Number.isFinite(m.t))send(ws,{type:'pong',t:m.t});
 });setTimeout(()=>{if(!c.joined&&ws.readyState===WebSocket.OPEN)ws.close(1008,'join timeout')},15000)});
const TICK_MS=1000/30;let ticks=0,nextTick=performance.now()+TICK_MS;
setInterval(()=>{let now=performance.now();if(now+2<nextTick)return;let steps=Math.min(2,Math.max(1,Math.floor((now-nextTick)/TICK_MS)+1));nextTick+=steps*TICK_MS;if(now-nextTick>TICK_MS*2)nextTick=now+TICK_MS;
let snapshotDue=Math.floor((ticks+steps)/2)>Math.floor(ticks/2),legacyDue=Math.floor((ticks+steps)/4)>Math.floor(ticks/4);ticks+=steps;
for(let [code,a] of rooms){if(!a.humans()){if(Date.now()-a.lastUse>60000)rooms.delete(code);continue}a.lastUse=Date.now();for(let i=0;i<steps;i++)a.tick();for(let e of a.events.splice(0)){for(let [ws,c] of clients){if(c.id===e.id&&c.arena===a){send(ws,e);c.arena=null;break}}}if(snapshotDue){for(let [ws,c] of clients){if(c.arena!==a||(!c.v2&&!legacyDue)||ws.bufferedAmount>32000)continue;let n=++c.snapCount,s=a.snapshot(c.id,c.v2?{food:n%3===0,ranks:n%5===0}:{});if(s)send(ws,s)}}}},TICK_MS);
setInterval(()=>{for(let [ws,c] of clients){if(!c.alive){ws.terminate();continue}c.alive=false;ws.ping()}},30000);
server.listen(port,'0.0.0.0',()=>console.log('Jellyworm multiplayer v2 listening on '+port));
