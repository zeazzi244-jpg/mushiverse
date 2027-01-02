// Private phase2 actual PostgreSQL + trusted solo-engine adapter. No production keys.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
const run=promisify(execFile);
const psql=async sql=>(await run('psql',['-v','ON_ERROR_STOP=1','-q','-A','-t','-c',sql])).stdout.trim();
const q=x=>x==null?'null':typeof x==='number'||typeof x==='boolean'?String(x):"'"+String(typeof x==='object'?JSON.stringify(x):x).replaceAll("'","''")+"'";
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [a,b,c]=[uid(5),uid(6),uid(3)];
const lobby=async (u,act,card=null,code=null)=>JSON.parse(await psql(
 'SET ROLE authenticated; SET request.jwt.claim.sub='+q(u)+'; SELECT public.battle_private_lobby_v2('+[act,card,code].map(q).join(',')+');'));
const rpc=async args=>JSON.parse(await psql('SET ROLE service_role; SELECT public.general_friend_combat_v1('+['p_uid','p_action','p_match','p_turn','p_hand','p_special','p_revision','p_game'].map(k=>q(args[k])).join(',')+');'));
const call=(uid,input,fn=rpc)=>privateDuel(fn,uid,input,{readyHandshake:true,extendedRoster:true});
const take=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r.match};
const status=(u,match)=>call(u,{action:'status',match});
const hand=(u,match,turn,hand,special=false)=>call(u,{action:'hand',match,turn,hand,special});
const count=async (table,id)=>Number(await psql('select count(*) from mushiverse_online_v2.'+table+' where match_id='+q(id)));

// This transaction adds fixture receipts only; rollback restores the exact starting assets.
const {readFileSync}=await import('node:fs');
const {runInNewContext}=await import('node:vm');
const window={};
for(const kind of ['classic','original','archived']){
 runInNewContext(readFileSync(new URL('../js/gacha-'+kind+'-cards.js',import.meta.url),'utf8'),{window,URL,document:{baseURI:'https://fixture.invalid/'}});
}
const all=Array.from({length:400},(_,i)=>window.mushiverseClassicCard('mv-classic-'+String(i+1).padStart(3,'0')));
const inserts=all.map((card,i)=>'insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values('+[q('ownership-'+i),q(i%2?a:b),1,50,q([{card_id:card.id,rarity:card.rarity}])].join(',')+')');
const query='select jsonb_agg(jsonb_build_array(card_id,copies) order by card_id) from mushiverse_online_v2.private_roster';
for(const [owner,parity] of [[a,1],[b,0]]){
 const rows=JSON.parse(await psql(['begin',...inserts,query+'('+q(owner)+')','rollback'].join(';')));
 const base=new Map(JSON.parse(await psql(query+'('+q(owner)+')')));
 const expected=new Map(base);
 all.forEach((_,i)=>{if(i%2===parity)expected.set(i+1,Math.min(100,(base.get(i+1)||0)+1));});
 assert.deepEqual(rows,[...expected].sort((x,y)=>x[0]-y[0]));
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
await psql("update mushiverse_online_v2.battle_system_config set private_enabled=true,combat_enabled=true,passphrase_enabled=true");
for(const [user,card,rarity] of [[a,101,'N'],[b,400,'SSR']]){
 await psql('insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values('+[q('regular-'+card),q(user),1,50,q([{card_id:card,rarity}])].join(',')+')');
}
const {createHash}=await import('node:crypto');
const code='v3:'+createHash('sha256').update('森のフレンド勝負').digest('hex');
async function enter(){
 const created=await lobby(a,'create',101,code);
 assert.ok(created.ok,JSON.stringify(created));
 const joined=await lobby(b,'join',400,code);
 assert.ok(joined.ok,JSON.stringify(joined));
 assert.equal(joined.room.id,created.room.id);
 return created.room.id;
}
assert.equal((await lobby(a,'create',400,code)).ok,false);
const id=await enter();
assert.equal(take(await call(a,{action:'ready',match:id})).readyCheck.opponentReady,false);
const second=await call(b,{action:'ready',match:id});
const starts=Date.parse(take(second).readyCheck.startsAt);
const countdown=starts-Date.parse(second.serverNow);
assert.ok(countdown>2750 && countdown<=3001);
await pause(Math.max(0,starts-Date.now()+20));
let state=take(await status(a,id));
assert.equal(state.phase,'playing');
assert.equal(Date.parse(state.deadline)-Date.parse(state.roundStartsAt),30000);
for(let i=0;i<100 && state.phase==='playing';i++){
 await pause(Math.max(0,Date.parse(state.roundStartsAt)-Date.now()+20));
 const turn=state.turn;
 assert.equal(take(await hand(a,id,turn,'rock')).selected,true);
 state=take(await hand(b,id,turn,'scissors'));
 const peer=take(await status(a,id));
 assert.equal(peer.own.hp,state.opponent.hp);
 assert.equal(peer.opponent.hp,state.own.hp);
 if(state.phase==='playing'){
  const remaining=Date.parse(state.roundStartsAt)-Date.now();
  assert.ok(remaining>2000 && remaining<=3000);
  assert.equal(Date.parse(state.deadline)-Date.parse(state.roundStartsAt),30000);
 }
}
assert.equal(state.phase,'finished');
assert.equal(state.finishReason,'ko');
const timeoutMatch=await enter();
assert.notEqual(timeoutMatch,id);
await call(a,{action:'ready',match:timeoutMatch});
const timeoutStart=Date.parse(take(await call(b,{action:'ready',match:timeoutMatch})).readyCheck.startsAt);
await pause(Math.max(0,timeoutStart-Date.now()+20));
const first=take(await status(a,timeoutMatch));
assert.equal(take(await hand(a,timeoutMatch,first.turn,'rock')).selected,true);
while(Date.now()<Date.parse(first.deadline)){
 await Promise.all([status(a,timeoutMatch),status(b,timeoutMatch)]);
 await pause(500);
}
const expired=take(await status(b,timeoutMatch));
assert.equal(expired.phase,'expired');
assert.equal(expired.winner,null);
assert.equal(await count('battle_round_results',timeoutMatch),0);
console.log('PASS timed general friend RPC: countdown ms',countdown,'KO turns',state.resolvedTurns,'new private match admitted');
