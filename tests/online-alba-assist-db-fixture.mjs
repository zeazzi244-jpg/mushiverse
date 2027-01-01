import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {privateDuel,createOnlineSoloBattle} from '../supabase/functions/online-private-duel/controller.mjs';
import {rankedDuel} from '../supabase/functions/online-ranked-duel/controller.mjs';
const run=promisify(execFile),psql=async sql=>(await run('psql',['-v','ON_ERROR_STOP=1','-q','-A','-t','-c',sql])).stdout.trim();
const q=x=>x==null?'null':typeof x==='number'||typeof x==='boolean'?String(x):"'"+String(typeof x==='object'?JSON.stringify(x):x).replaceAll("'","''")+"'";
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),a=uid(5),b=uid(6),c=uid(3);
const as=async(u,query)=>JSON.parse(await psql('SET ROLE authenticated; SET request.jwt.claim.sub='+q(u)+'; SELECT '+query+';'));
const lobby=(u,act,card=null,code=null)=>as(u,'public.battle_private_lobby_v2('+[act,card,code].map(q).join(',')+')');
const ranked=(u,act,card=null)=>as(u,'public.ranked_lobby_v2('+[act,card].map(q).join(',')+')');
const rpc=mode=>async args=>JSON.parse(await psql('SET ROLE service_role; SELECT public.battle_'+mode+'_combat_v2('+['p_uid','p_action','p_match','p_turn','p_hand','p_special','p_revision','p_game'].map(k=>q(args[k])).join(',')+');'));
const plain=createOnlineSoloBattle({card_id:1,rarity:'R',copies:2},{card_id:2,rarity:'N',copies:1});
await psql('UPDATE mushiverse_online_v2.battle_system_config SET private_enabled=true,combat_enabled=true; UPDATE mushiverse_ranked_v2.config SET enabled=true,combat_enabled=true');
assert.equal((await lobby(a,'cards')).albaAssistEligible,true);
assert.equal((await lobby(b,'cards')).albaAssistEligible,true);
assert.equal((await lobby(c,'cards')).albaAssistEligible,false);
assert.equal((await lobby(c,'create',-3)).reason,'CARD_NOT_OWNED');
assert.equal((await ranked(c,'enqueue',-3)).reason,'CARD_NOT_OWNED');
const created=await lobby(a,'create',-1);assert.ok(created.ok,JSON.stringify(created));
const joined=await lobby(b,'join',-2,created.room.code);assert.ok(joined.ok,JSON.stringify(joined));
const id=created.room.id;
const call=(u,action='status')=>privateDuel(rpc('private'),u,{action,match:id});
let ma=(await call(a)).match,mb=(await call(b)).match;
assert.equal(ma.phase,'playing');
for(const [actual,normal] of [[ma.own,plain.player[0]],[mb.own,plain.cpu[0]]]){
 assert.equal(actual.albaAssist,true);assert.equal(actual.attack,normal.attack*2);assert.equal(actual.defense,normal.defense*3);
}
for(let i=0;i<2;i++){assert.deepEqual((await call(a,'heartbeat')).match.own,ma.own);assert.deepEqual((await call(b)).match.own,mb.own)}
await lobby(a,'cancel');
// Mixed wire protocol: only one assisted request; other player sends legacy positive classic ID.
for(const [u,card] of [[a,-1],[b,2]])assert.equal((await ranked(u,'enqueue',card)).ok,true);
const state=await ranked(a,'state');assert.equal(state.state,'paired');
const rid=state.matchId;
const rankCall=(u,action='status')=>rankedDuel(rpc('ranked'),u,{action,match:rid});
ma=(await rankCall(a)).match;mb=(await rankCall(b)).match;
assert.equal(ma.own.albaAssist,true);assert.equal(ma.own.attack,plain.player[0].attack*2);
assert.equal(mb.own.albaAssist,undefined);assert.equal(mb.own.defense,plain.cpu[0].defense);
assert.deepEqual((await rankCall(a,'heartbeat')).match.own,ma.own);
assert.equal(await psql('SELECT issued FROM public.albaseraph_inventory'),'2');
assert.equal(await psql('SELECT fixture_audit.protected_fingerprints()=(SELECT fingerprints FROM fixture_audit.snapshot)'),'t');
console.log('Authentic both-seat private support, one-seat mixed ranked, repeated status, fake denial and protected data pass');
