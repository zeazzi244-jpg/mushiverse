// Loopback-only two-client integration lab. All identities and rankings expire on restart.
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const window={};
runInNewContext(readFileSync(new URL('../../js/card-battle.js',import.meta.url),'utf8'),{window});
const battle=window.mushiverseBattle;

const cards=['Forest scout','Sky guard','Pond runner'].map(name=>({name,stats:battle.ratings(name)}));
export async function startLab(){
  const rooms=new Map();
  const players=new Map();
  const server=http.createServer((req,res)=>{
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    if(req.headers.origin || req.headers.host!=='127.0.0.1:'+server.address().port) return send(403,{});
    const token=req.headers.authorization?.replace(/^Bearer /,'');
    if(req.method==='POST'&&req.url==='/players'){
      if(players.size>=64)return send(429,{});
      const key=randomUUID(), name='Player '+(players.size+1);
      players.set(key,{name,wins:0});
      return send(201,{key,name});
    }
    if(req.method==='GET'&&req.url==='/rank')return send(200,[...players.values()].sort((a,b)=>b.wins-a.wins || a.name.localeCompare(b.name)));
    if(!players.has(token))return send(403,{});
    if(req.method==='POST' && req.url==='/invite'){
      if(rooms.size>=32)return send(429,{});
      const room={id:randomUUID(),invite:randomUUID(),keys:[token,null],history:[],used:[[],[]],score:[0,0],pending:[null,null],round:0};
      rooms.set(room.id,room);
      return send(201,{id:room.id,invite:room.invite,key:room.keys[0]});
    }
    const [,id,action,arg]=req.url.split('/');
    const room=rooms.get(id);
    if(!room)return send(404,{});
    if(req.method==='POST' && action==='join' && arg===room.invite && token!==room.keys[0]){
      room.keys[1]=token;room.invite=null;
      return send(200,{key:room.keys[1]});
    }
    const seat=room.keys.indexOf(token);
    if(!token||seat<0)return send(403,{});
    if(req.method==='GET'&&action==='state')return send(200,{round:room.round,score:room.score,history:room.history,ready:!!room.keys[1],submitted:room.pending[seat]!==null,used:room.used[seat]});
    if(req.method!=='POST'||action!=='play'||!/^\d-[0-2]$/.test(arg||''))return send(400,{});
    const [round,card]=arg.split('-').map(Number);
    if(!room.keys[1]||round!==room.round||round>=3||room.used[seat].includes(card)||room.pending[seat]!==null)return send(409,{});
    room.pending[seat]=card;
    if(room.pending.every(n=>n!==null)){
      const [a,b]=room.pending.map(i=>cards[i]);
      const power=[battle.power(a,b,round,false).total,battle.power(b,a,round,false).total];
      const diff=power[0]-power[1];
      room.history.push({round,cards:room.pending.slice(),power});
      if(diff)room.score[diff>0?0:1]++;
      room.pending.forEach((n,i)=>room.used[i].push(n));
      room.pending=[null,null];room.round++;
      if(room.round===3 && room.score[0]!==room.score[1])players.get(room.keys[room.score[0]>room.score[1]?0:1]).wins++;
    }
    send(200,{round:room.round});
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
  return {url:'http://127.0.0.1:'+server.address().port,stop:()=>new Promise(ok=>server.close(ok))};
}
