// Execute the actual bundled handlers without network permission or production keys.
import assert from 'node:assert/strict';
const uid='00000000-0000-4000-8000-000000000001';
const settings=['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','MUSHIVERSE_REFERRAL_OPEN_AT','MUSHIVERSE_REFERRAL_IDENTITY_KEY','MUSHIVERSE_MUTUAL_FRIENDS_ENABLED','MUSHIVERSE_FRIEND_DUEL_ENABLED'];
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
 if(url.pathname.endsWith('/referral_rewards_v1'))return json({ok:true,eligible:true,claimed:false,code:null,private:'must not leak'});
 if(url.pathname.endsWith('/mutual_friends_v1'))return json({ok:true,joined:false,code:null,count:0,pending:0,rows:[],private:'must not leak'});
 if(url.pathname.endsWith('/friend_duel_v1'))return json({ok:true,server_now:'2026-12-26T00:00:00Z',items:[],private:'must not leak'});
 throw Error('unexpected RPC');
};
function verified(extra={}){return {id:uid,aud:'authenticated',role:'authenticated',email:'fixture@example.invalid',email_confirmed_at:'2026-12-26T00:00:00Z',is_anonymous:false,app_metadata:{mushiverse_friends_eligible:true},user_metadata:{},created_at:'2026-12-26T00:00:00Z',...extra}}
async function call(body,token=true,method='POST'){
 const r=await handler(new Request('https://edge-fixture.invalid/function',{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer fixture-user'}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
 return {status:r.status,body:method==='OPTIONS'?null:await r.json()};
}
for(const [name,action,rpcName] of [['referral-rewards','status','referral_rewards_v1'],['mutual-friends','status','mutual_friends_v1'],['friend-duel','list','friend_duel_v1']]){
 for(const k of settings.slice(3))Deno.env.delete(k);
 handler=null;auth=[];rpc=[];user=verified();
 await import('./bundles/'+name+'.mjs');
 assert.equal(typeof handler,'function');
 assert.equal((await call({},false,'OPTIONS')).status,204);
 assert.equal((await call({},false,'GET')).status,405);
 assert.equal((await call({action})).body.ok,false,'default disabled');
 assert.equal(auth.length,0);assert.equal(rpc.length,0);
 if(name==='referral-rewards'){
  Deno.env.set('MUSHIVERSE_REFERRAL_OPEN_AT','2000-01-01T00:00:00Z');
  assert.equal((await call({action})).body.ok,false,'without dedicated HMAC');
  Deno.env.set('MUSHIVERSE_REFERRAL_IDENTITY_KEY','a'.repeat(64));
 }else if(name==='mutual-friends')Deno.env.set('MUSHIVERSE_MUTUAL_FRIENDS_ENABLED','true');
 else {
  Deno.env.set('MUSHIVERSE_FRIEND_DUEL_ENABLED','true');
  assert.equal((await call({action})).body.ok,false,'without mutual friends enablement');
  Deno.env.set('MUSHIVERSE_MUTUAL_FRIENDS_ENABLED','true');
 }
 assert.equal(auth.length,0,'disabled gate before Auth');
 assert.equal((await call({action},false)).body.ok,false);
 assert.equal(auth.length,0);
 user=null;assert.equal((await call({action})).body.ok,false);
 user=verified({is_anonymous:true});assert.equal((await call({action})).body.ok,false);
 user=verified({email_confirmed_at:null});assert.equal((await call({action})).body.ok,false);
 if(name!=='referral-rewards'){
   user=verified({app_metadata:{},user_metadata:{mushiverse_friends_eligible:true}});
   assert.equal((await call({action})).body.ok,false,'editable metadata cannot authorize');
 }
 user=verified();
 assert.equal((await call({action,user_id:'00000000-0000-4000-8000-000000000002',reward:1000})).body.ok,false);
 assert.equal(rpc.length,0,'untrusted inputs must not invoke privileged RPC');
 const result=await call({action});
 assert.equal(result.body.ok,true);
 assert.equal(rpc.length,1);
 assert.ok(rpc[0].path.endsWith('/'+rpcName));
 assert.equal(rpc[0].body.p_uid??rpc[0].body.p_user_id,uid);
 assert.equal(rpc[0].body.p_action,action);
 assert.equal(result.body.private,undefined);
 assert.ok(auth.every(h=>h==='Bearer fixture-user'));
 if(name==='referral-rewards'){
  assert.match(rpc[0].body.p_subject,/^[a-f0-9]{64}$/);
  assert.notEqual(rpc[0].body.p_subject,user.email);
 }
 console.log(name+': bundled entry passes OFF/auth/anonymous/email/argument spoof/output whitelist checks; privileged actor verified');
}
