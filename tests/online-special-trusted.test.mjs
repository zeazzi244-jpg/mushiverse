import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoloBattle,resolveSoloRound} from '../js/solo-battle.mjs';
import {privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
import {rankedDuel} from '../supabase/functions/online-ranked-duel/controller.mjs';
import {classicNames} from '../supabase/functions/friend-duel/catalogue.mjs';
const a='00000000-0000-4000-8000-000000000005',b='00000000-0000-4000-8000-000000000006',id='00000000-0000-4000-8000-000000000099';
const battle=()=>createSoloBattle({name:classicNames[0],rarity:'N',copies:1},{name:classicNames[1],rarity:'N',copies:1});
const charged=()=>{let g=battle();for(let i=0;i<10;i++)g=resolveSoloRound(g,'rock','rock');return g};
test('actual solver: a claimed special at low gauge cannot activate',()=>{
 const g=resolveSoloRound(battle(),'rock','scissors',{special:true});
 assert.equal(g.history.at(-1).skillUsed,false);assert.equal(g.player[0].gauge,34);
});
test('actual solver: tie and loss retain a charged special, victory consumes only the winning charge',()=>{
 let g=charged();assert.equal(g.player[0].gauge,100);assert.equal(g.cpu[0].gauge,100);
 g=resolveSoloRound(g,'rock','rock',{special:true,cpuSkill:true});assert.equal(g.history.at(-1).skillUsed,false);
 assert.equal(g.player[0].gauge,100);assert.equal(g.cpu[0].gauge,100);
 g=resolveSoloRound(g,'rock','paper',{special:true,cpuSkill:true});assert.equal(g.history.at(-1).skillUsed,true);
 assert.equal(g.history.at(-1).outcome,-1);assert.equal(g.player[0].gauge,100);assert.equal(g.cpu[0].gauge,0);
 g=resolveSoloRound(g,'rock','scissors',{special:true});assert.equal(g.history.at(-1).skillUsed,true);
 assert.equal(g.history.at(-1).outcome,1);assert.equal(g.player[0].gauge,0);assert.equal(g.cpu[0].gauge,15);
});
function bridge(g,ah,bh,as,bs){
 let m={id,a,b,status:'playing',attempt_no:g.turn+1,turn:g.turn,revision:8,round_deadline:'2026-12-30T00:00:10Z',reconnect_deadline:null,paused_for:null,game:g,a_hand:ah,b_hand:bh,a_special:as,b_special:bs};
 const calls=[];const rpc=async p=>{
  calls.push(p);
  if(p.p_action==='settle'){
   assert.equal(p.p_revision,m.revision);
   m={...m,game:p.p_game,attempt_no:m.attempt_no+1,turn:m.turn+1,revision:m.revision+1,a_hand:null,b_hand:null,a_special:false,b_special:false};
  }
  return {ok:true,match:m,server_now:'2026-12-30T00:00:00Z'}
 };
 return {rpc,calls};
}
for(const [label,controller] of [['private',privateDuel],['ranked',rankedDuel]])for(const seat of ['a','b']){
 test(label+' trusted controller special from '+seat+' wins and consumes only that seat',async()=>{
  const winsA=seat==='a';
  const {rpc,calls}=bridge(charged(),'rock',winsA?'scissors':'paper',true,true);
  const own=await controller(rpc,winsA?a:b,{action:'status',match:id});
  const opponent=await controller(rpc,winsA?b:a,{action:'status',match:id});
  assert.equal(own.ok,true);assert.equal(opponent.ok,true);
  assert.equal(own.match.mode,label);assert.equal(opponent.match.mode,label);
  assert.equal(own.match.own.gauge,0);assert.equal(own.match.opponent.gauge,100);
  assert.equal(opponent.match.own.gauge,100);assert.equal(opponent.match.opponent.gauge,0);
  assert.equal(own.match.lastRound.skillUsed,true);
  assert.deepEqual(own.match.lastRound,opponent.match.lastRound);
  assert.equal(calls.filter(p=>p.p_action==='settle').length,1);
 });
}
test('pending special arm and chosen hand stay private, fabricated game input rejected',async()=>{
 const {rpc,calls}=bridge(charged(),'rock',null,true,false);
 const other=await privateDuel(rpc,b,{action:'status',match:id});
 assert.equal(other.match.opponentSelected,true);
 assert.equal(other.match.lastRound.skillUsed,false);
 for(const key of ['a_hand','b_hand','a_special','b_special'])assert.equal(Object.hasOwn(other.match,key),false);
 const malicious=await privateDuel(rpc,b,{action:'hand',match:id,turn:10,hand:'paper',special:true,p_game:{winner:'player'}});
 assert.equal(malicious.reason,'invalid');assert.equal(calls.length,1);
});
