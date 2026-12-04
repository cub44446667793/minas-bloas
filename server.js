'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');
const PORT = Number(process.env.PORT || 10000);
const DEFAULT_NICK = process.env.DEFAULT_NICK || 'gg./sgbesty';
const players = new Map();
const tokens = new Map();
const rooms = new Map();
const matches = new Map();
const events = [];
const maps = ['level1_whirly','level2_tile','level3_ice','level4_pushy','level5_pivot','level6_hill','level7_moving','level8_honey','level9_seesaw','level10_soccer','level11_lava','level12_bomb','level13_gravity','level14_slide','level15_laser','level16_temple','level17_rocket','level18_jungle','level19_block','level20_paint','level21_pillar','level22_bot','level23_wheels','level24_streamtiles','level25_collectcarrots','level26_jungletemple','level27_orange','level28_ufo','level29_rollingtowers','level30_jumping'];
function id(p){return `${p}_${crypto.randomBytes(8).toString('hex')}`;}
function nick(v){const x=String(v||'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,24);return x||DEFAULT_NICK;}
function send(res,status,data){const body=JSON.stringify(data);res.writeHead(status,{'content-type':'application/json; charset=utf-8','access-control-allow-origin':'*','access-control-allow-headers':'content-type, authorization','access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS'});res.end(body);}
function body(req){return new Promise((ok,no)=>{let s='';req.on('data',c=>{s+=c;if(s.length>1e6)req.destroy()});req.on('end',()=>{try{ok(s?JSON.parse(s):{})}catch{no(Error('invalid_json'))}});req.on('error',no)})}
function auth(req){const h=req.headers.authorization||'';if(!h.startsWith('Bearer '))return null;return players.get(tokens.get(h.slice(7)))||null;}
function need(req,res){const p=auth(req);if(!p){send(res,401,{error:'unauthorized'});return null}return p;}
function event(type,data){events.push({id:id('evt'),type,data,at:new Date().toISOString()});if(events.length>1000)events.shift()}
function player(p){return {playerId:p.playerId,nick:p.nick,level:p.level,coins:p.coins,roomId:p.roomId,matchId:p.matchId,online:p.online}}
function route(req,res){
 if(req.method==='OPTIONS')return send(res,204,{});
 const u=new URL(req.url,`http://${req.headers.host||'localhost'}`), p=u.pathname.split('/').filter(Boolean), method=req.method;
 if(method==='GET'&&(u.pathname==='/'||u.pathname==='/health'))return send(res,200,{ok:true,service:'stumblebyte-independent-backend',players:[...players.values()].filter(x=>x.online).length,rooms:rooms.size,matches:matches.size});
 if(method==='GET'&&u.pathname==='/v1/config')return send(res,200,{apiVersion:'v1',defaultNick:DEFAULT_NICK,maps,features:{auth:true,rooms:true,matchmaking:true,rounds:true,websocket:true}});
 if(method==='GET'&&u.pathname==='/v1/maps')return send(res,200,{maps:maps.map((name,i)=>({id:name,index:i,enabled:true}))});
 if(method==='POST'&&u.pathname==='/v1/auth/anonymous')return body(req).then(b=>{const x={playerId:id('player'),nick:nick(b.nick||b.displayName),level:1,coins:0,roomId:null,matchId:null,online:true,createdAt:new Date().toISOString()};const t=crypto.randomBytes(24).toString('hex');players.set(x.playerId,x);tokens.set(t,x.playerId);event('player.created',{playerId:x.playerId});send(res,201,{player:x,accessToken:t,tokenType:'Bearer',defaultNickApplied:!b.nick&&!b.displayName})}).catch(e=>send(res,400,{error:e.message}));
 if(method==='POST'&&u.pathname==='/v1/auth/refresh'){const x=need(req,res);if(x){const t=crypto.randomBytes(24).toString('hex');tokens.set(t,x.playerId);send(res,200,{accessToken:t,tokenType:'Bearer'})}return}
 if(method==='POST'&&u.pathname==='/v1/auth/logout'){const x=need(req,res);if(x){x.online=false;send(res,200,{ok:true})}return}
 if(method==='GET'&&u.pathname==='/v1/player/me'){const x=need(req,res);if(x)send(res,200,{player:player(x)});return}
 if(method==='PUT'&&u.pathname==='/v1/player/me'){const x=need(req,res);if(!x)return;return body(req).then(b=>{if(b.nick!==undefined)x.nick=nick(b.nick);if(b.displayName!==undefined)x.nick=nick(b.displayName);event('player.updated',{playerId:x.playerId});send(res,200,{player:player(x)})}).catch(e=>send(res,400,{error:e.message}))}
 if(method==='GET'&&p[0]==='v1'&&p[1]==='player'&&p[2]){const x=players.get(p[2]);return x?send(res,200,{player:player(x)}):send(res,404,{error:'not_found'})}
 if(method==='GET'&&u.pathname==='/v1/rooms')return send(res,200,{rooms:[...rooms.values()].map(r=>({roomId:r.roomId,name:r.name,count:r.players.size,maxPlayers:r.maxPlayers}))});
 if(method==='POST'&&u.pathname==='/v1/rooms'){const x=need(req,res);if(!x)return;return body(req).then(b=>{const r={roomId:id('room'),name:String(b.name||'world').slice(0,32),maxPlayers:Math.min(Number(b.maxPlayers)||32,100),players:new Set()};rooms.set(r.roomId,r);send(res,201,{room:{roomId:r.roomId,name:r.name,maxPlayers:r.maxPlayers,count:0}})}).catch(e=>send(res,400,{error:e.message}))}
 if(method==='POST'&&u.pathname==='/v1/rooms/join'){const x=need(req,res);if(!x)return;return body(req).then(b=>{let r=rooms.get(b.roomId);if(!r){r={roomId:id('room'),name:String(b.name||'world'),maxPlayers:32,players:new Set()};rooms.set(r.roomId,r)}if(r.players.size>=r.maxPlayers)return send(res,409,{error:'room_full'});if(x.roomId){const old=rooms.get(x.roomId);old?.players.delete(x.playerId)}r.players.add(x.playerId);x.roomId=r.roomId;send(res,200,{room:{roomId:r.roomId,name:r.name,count:r.players.size,maxPlayers:r.maxPlayers}})}).catch(e=>send(res,400,{error:e.message}))}
 if(method==='POST'&&u.pathname==='/v1/rooms/leave'){const x=need(req,res);if(x){rooms.get(x.roomId)?.players.delete(x.playerId);x.roomId=null;send(res,200,{ok:true})}return}
 if(method==='POST'&&u.pathname==='/v1/matchmaking/queue'){const x=need(req,res);if(x){x.queueStatus='queued';event('matchmaking.queued',{playerId:x.playerId});send(res,202,{status:'queued',ticketId:id('ticket')})}return}
 if(method==='GET'&&u.pathname==='/v1/matchmaking/status'){const x=need(req,res);if(x)send(res,200,{status:x.queueStatus||'idle',matchId:x.matchId||null});return}
 if(method==='POST'&&u.pathname==='/v1/matches/create'){const x=need(req,res);if(x){const m={matchId:id('match'),status:'waiting',round:0,map:null,players:[x.playerId],createdAt:new Date().toISOString()};matches.set(m.matchId,m);x.matchId=m.matchId;send(res,201,{match:m})}return}
 if(method==='GET'&&p[0]==='v1'&&p[1]==='matches'&&p[2]){const m=matches.get(p[2]);return m?send(res,200,{match:m}):send(res,404,{error:'not_found'})}
 if(method==='POST'&&p[0]==='v1'&&p[1]==='matches'&&p[2]==='start'){const x=need(req,res);if(!x)return;const m=matches.get(p[2]);if(!m)return send(res,404,{error:'match_not_found'});m.status='running';m.round=1;m.map=maps[Math.floor(Math.random()*maps.length)];send(res,200,{match:m,round:{round:1,map:m.map,status:'running'}});return}
 if(method==='GET'&&p[0]==='v1'&&p[1]==='matches'&&p[2]==='rounds'){const m=matches.get(p[2]);return m?send(res,200,{rounds:m.round?[{round:m.round,map:m.map,status:m.status}]:[]}):send(res,404,{error:'match_not_found'})}
 if(method==='POST'&&p[0]==='v1'&&p[1]==='matches'&&p[2]==='result'){const x=need(req,res);if(!x)return;const m=matches.get(p[2]);if(!m)return send(res,404,{error:'match_not_found'});return body(req).then(b=>{m.status='finished';m.result={winnerId:b.winnerId||x.playerId,placements:b.placements||[]};send(res,200,{match:m,result:m.result})})}
 if(method==='POST'&&u.pathname==='/v1/events'){const x=need(req,res);if(!x)return;return body(req).then(b=>{event(b.type||'client.event',{playerId:x.playerId,payload:b.payload||{}});send(res,202,{accepted:true})})}
 if(method==='GET'&&u.pathname==='/v1/events'){const x=need(req,res);if(x)send(res,200,{events:events.slice(-100)}) ;return}
 send(res,404,{error:'not_found',path:u.pathname});
}
const server=http.createServer((q,s)=>Promise.resolve(route(q,s)).catch(e=>send(s,500,{error:'internal_error',message:e.message})));
const wss=new WebSocketServer({server});wss.on('connection',(ws,req)=>{const u=new URL(req.url||'/',`http://${req.headers.host||'localhost'}`),x={playerId:id('player'),nick:nick(u.searchParams.get('nick')),level:1,coins:0,roomId:null,matchId:null,online:true,ws};players.set(x.playerId,x);ws.send(JSON.stringify({type:'welcome',player:player(x),defaultNickApplied:!u.searchParams.get('nick')}));ws.on('message',raw=>{try{const m=JSON.parse(raw);if(m.type==='setnick'){x.nick=nick(m.nick);ws.send(JSON.stringify({type:'nick_set',player:player(x)}))}if(m.type==='ping')ws.send(JSON.stringify({type:'pong',at:Date.now()}))}catch{}});ws.on('close',()=>{x.online=false})});
server.listen(PORT,'0.0.0.0',()=>console.log(`Backend listening on ${PORT}`));
process.on('SIGTERM',()=>server.close(()=>process.exit(0)));process.on('SIGINT',()=>server.close(()=>process.exit(0)));
