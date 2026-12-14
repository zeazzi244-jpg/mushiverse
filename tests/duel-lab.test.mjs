import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startLab} from '../scripts/duel-lab/server.mjs';
test('Two synthetic friends complete one loopback match. Invitation, moves and ranking are single use.',async()=>{
 const lab=await startLab();
 const post=(path,key)=>fetch(lab.url+path,{method:'POST',headers:key?{authorization:'Bearer '+key}:{}});
 try{
   const {key}=await (await post('/players')).json();
   const {key:guest}=await (await post('/players')).json();
   const {key:third}=await (await post('/players')).json();
   const {id,invite}=await (await post('/invite',key)).json();
   const path='/'+id;
   assert.equal((await post(path+'/join/'+invite,guest)).status,200);
   assert.equal((await post(path+'/join/'+invite,third)).status,403);
   for(let round=0;round<3;round++){
     const move=path+'/play/'+round+'-';
     assert.equal((await post(move+round,key)).status,200);
     assert.equal((await post(move+round,key)).status,409);
     const reconnect=await (await fetch(lab.url+path+'/state',{headers:{authorization:'Bearer '+guest}})).json();
     assert.equal(reconnect.history.length,round);
     assert.equal(reconnect.submitted,false);
     if(round)assert.deepEqual(reconnect.history[round-1].cards,[round-1,round%3]);
     assert.equal((await post(move+((round+1)%3),guest)).status,200);
   }
   assert.equal((await post(path+'/play/2-1',key)).status,409);
   const state=await (await fetch(lab.url+path+'/state',{headers:{authorization:'Bearer '+guest}})).json();
   const ranks=await (await fetch(lab.url+'/rank')).json();
   assert.equal(state.round,3);
   assert.equal(state.history.length,3);
   assert.equal(ranks.length,3);
   assert.ok(ranks.every(row=>Object.keys(row).sort().join()==='name,wins'));
   assert.equal(ranks.reduce((n,r)=>n+r.wins,0),Number(state.score[0]!==state.score[1]));
 }finally{await lab.stop()}
});
