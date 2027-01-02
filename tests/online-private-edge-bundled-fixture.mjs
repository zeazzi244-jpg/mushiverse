// Execute the actual bundled handlers without network permission or production keys.
import assert from 'node:assert/strict';
const uid='00000000-0000-4000-8000-000000000001';
const match='00000000-0000-4000-8000-000000000005';
const settings=['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','MUSHIVERSE_ONLINE_PRIVATE_ENABLED'];
for(const k of settings)Deno.env.delete(k);
Deno.env.set('SUPABASE_URL','https://edge-fixture.invalid');
Deno.env.set('SUPABASE_ANON_KEY','fixture-public');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','fixture-service');
let handler=null,auth=[],rpc=[],user=null;
Deno.serve=(...args)=>{handler=args.at(-1);return {finished:Promise.resolve()}};
const json=x=>new Response(JSON.stringify(x),{status:200,headers:{'content-type':'application/json'}});
globalThis.fetch=async(input,init)=>{
 const req=new Request(input,init);
 const url=new URL(req.url);
 assert.equal(url.origin,'https://edge-fixture.invalid');
 if(url.pathname==='/auth/v1/user'){
   auth.push(req.headers.get('authorization'));return user?json(user):new Response(JSON.stringify({message:'invalid jwt',code:'bad_jwt'}),{status:401,headers:{'content-type':'application/json'}});
 }
 assert.match(url.pathname,/^\/rest\/v1\/rpc\//);
 assert.equal(req.headers.get('authorization'),'Bearer fixture-service');
 const body=await req.json();rpc.push({path:url.pathname,body});
 if(url.pathname.endsWith('/general_friend_combat_v1'))return json({ok:true,server_now:'2026-12-26T00:00:00Z',match:{id:match,a:uid,b:'00000000-0000-4000-8000-000000000002',status:'playing',attempt_no:1,turn:0,revision:1,round_deadline:'2026-12-26T00:00:30Z',paused_for:null,a_hand:null,b_hand:'rock',game:null,private:'must not leak'}});
 throw Error('unexpected RPC');
};
function verified(extra={}){return {id:uid,aud:'authenticated',role:'authenticated',email:'fixture@example.invalid',email_confirmed_at:'2026-12-26T00:00:00Z',is_anonymous:false,app_metadata:{mushiverse_friends_eligible:true},user_metadata:{},created_at:'2026-12-26T00:00:00Z',...extra}}
async function call(body,token=true,method='POST'){
 const r=await handler(new Request('https://edge-fixture.invalid/function',{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer fixture-user'}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
 return {status:r.status,body:method==='OPTIONS'?null:await r.json()};
}
await import('./bundles/online-private-duel.mjs');
assert.equal(typeof handler,'function');
assert.equal((await call({},false,'OPTIONS')).status,204);
assert.equal((await call({},false,'GET')).status,405);
const request={action:'status',match};
assert.equal((await call(request)).body.ok,false,'default disabled');
assert.equal(auth.length,0);assert.equal(rpc.length,0);
Deno.env.set('MUSHIVERSE_ONLINE_PRIVATE_ENABLED','true');
assert.equal((await call(request,false)).body.ok,false);
assert.equal(auth.length,0);
user=null;assert.equal((await call(request)).body.ok,false);
user=verified({is_anonymous:true});assert.equal((await call(request)).body.ok,false);
user=verified({email_confirmed_at:null});assert.equal((await call(request)).body.ok,false);
user=verified({app_metadata:{},user_metadata:{mushiverse_friends_eligible:true}});
assert.equal((await call(request)).body.ok,false,'editable metadata cannot authorize');
user=verified();assert.equal((await call({...request,user_id:'00000000-0000-4000-8000-000000000002',hp:999})).body.ok,false);
assert.equal(rpc.length,0);
const result=await call(request);
assert.equal(result.body.ok,true);
assert.equal(Date.parse(result.body.match.deadline)-Date.parse(result.body.serverNow),30000);
assert.equal(rpc.length,1);assert.ok(rpc[0].path.endsWith('/general_friend_combat_v1'));
assert.equal(rpc[0].body.p_uid,uid);assert.equal(rpc[0].body.p_action,'status');
assert.equal(result.body.match.opponentSelected,true);assert.equal(result.body.match.seat,'a');
assert.ok(!JSON.stringify(result.body).includes('rock'));assert.ok(!JSON.stringify(result.body).includes('must not leak'));
assert.ok(auth.every(h=>h==='Bearer fixture-user'));
console.log('online-private-duel bundled handler: OFF gate, token/verified identity, spoof rejection, sanitized pending-choice result');
