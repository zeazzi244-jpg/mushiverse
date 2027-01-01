import assert from 'node:assert/strict';
import test from 'node:test';
import {createOnlineSoloBattle,privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
import {resolveSoloRound} from '../js/solo-battle.mjs';
const a={card_id:1,rarity:'R',copies:2},b={card_id:2,rarity:'N',copies:1};
const assisted=x=>({...x,alba_assist:true});
const plain=createOnlineSoloBattle(a,b);
test('server proof applies CPU-identical multipliers to either seat with unchanged HP',()=>{
 const g=createOnlineSoloBattle(assisted(a),assisted(b));
 for(const side of ['player','cpu']) assert.deepEqual(g[side][0],{...plain[side][0],attack:plain[side][0].attack*2,defense:plain[side][0].defense*3,albaAssist:true});
 assert.deepEqual(createOnlineSoloBattle(a,assisted(b)).player,plain.player);
 assert.deepEqual(createOnlineSoloBattle({...a,alba_assist:'true'},b),plain);
 assert.throws(()=>createOnlineSoloBattle({...a,card_id:101,rarity:'LR'},b),/invalid proof/);
 const round=resolveSoloRound(g,'rock','scissors');
 assert.equal(round.player[0].attack,g.player[0].attack);
 assert.equal(round.cpu[0].defense,g.cpu[0].defense);
});
test('forged client assist is rejected and repeated status never re-applies',async()=>{
 const uid='00000000-0000-4000-8000-000000000005',other='00000000-0000-4000-8000-000000000006',id='00000000-0000-4000-8000-000000000001';
 let inits=0,calls=0;
 let m={id,a:uid,b:other,a_card:assisted(a),b_card:b,status:'ready',revision:1,attempt_no:1,turn:0,paused_for:null};
 const rpc=async args=>{calls++;if(args.p_action==='initialize'){assert.equal(++inits,1);m={...m,game:args.p_game,status:'playing',revision:2}}return {ok:true,match:m,server_now:new Date().toISOString()}};
 assert.equal((await privateDuel(rpc,uid,{action:'status',match:id,albaAssist:true})).reason,'invalid');
 assert.equal(calls,0);
 const first=await privateDuel(rpc,uid,{action:'status',match:id});
 assert.equal(first.match.own.attack,plain.player[0].attack*2);
 for(const action of ['heartbeat','status']){
  assert.deepEqual((await privateDuel(rpc,uid,{action,match:id})).match.own,first.match.own);
  assert.deepEqual((await privateDuel(rpc,other,{action,match:id})).match.opponent,first.match.own);
 }
 assert.equal(inits,1);
});
