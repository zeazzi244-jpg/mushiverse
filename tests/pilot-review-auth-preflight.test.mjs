import test from 'node:test';
import assert from 'node:assert/strict';
import {selectExistingServerKey,getShippedPublicKey,probeAuth,provisionReviewCredential,PROJECT,ORIGIN} from '../scripts/pilot-review-auth-preflight.mjs';
const reply=(status,data)=>({status,json:async()=>data});
const key='sb_publishable_fixture',server='sb_secret_fixture';
test('no secret key retrieval or output; publishable shipped key only',()=>{
 assert.equal(selectExistingServerKey({SUPABASE_ACCESS_TOKEN:'not-auth-admin'}),null);
 assert.equal(selectExistingServerKey({SUPABASE_SERVICE_ROLE_KEY:server}),server);
 assert.equal(getShippedPublicKey("const SUPABASE_URL='"+ORIGIN+"'; const KEY='"+key+"';"),key);
 assert.throws(()=>getShippedPublicKey("const SUPABASE_URL='"+ORIGIN+"'; const KEY='"+server+"';"));
});
test('GET-only probe never calls list users or returns secrets/private account data',async()=>{
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push([url,opts.method]);assert.equal(opts.method,'GET');assert.ok(url.startsWith(ORIGIN));
  if(url.endsWith('/settings'))return reply(200,{external:{email:true}});
  assert.match(url,/\/admin\/users\/[0-9a-f-]{36}$/);return reply(404,{error_code:'user_not_found'});
 };
 const missing=await probeAuth({fetcher,publicKey:key});assert.equal(missing.authAdminVerified,false);
 const a=await probeAuth({fetcher,publicKey:key,serverKey:server});assert.equal(a.authAdminVerified,true);assert.equal(a.emailAuthEnabled,true);
 assert.ok(calls.every(([,m])=>m==='GET'));assert.doesNotMatch(JSON.stringify(a),/sb_secret|sb_publishable/);
});
const uid='11111111-1111-4111-8111-111111111111';
function fixture(options={}){
 const calls=[],protectedCalls=[];let user,credential;
 const fetcher=async(url,opts)=>{
  assert.ok(url.startsWith(ORIGIN));const path=url.slice(ORIGIN.length);calls.push([path,opts.method]);
  const data=opts.body?JSON.parse(opts.body):null;
  if(path==='/auth/v1/admin/users'){
   assert.equal(opts.method,'POST');assert.equal(opts.headers.apikey,server);
   assert.deepEqual(Object.keys(data).sort(),['app_metadata','email','email_confirm','password']);
   assert.match(data.email,/^mushiverse-review-18241-[a-f0-9]{24}@example\.com$/);assert.ok(data.password.length>=40);
   assert.deepEqual(data.app_metadata,{mushiverse_review_build:'18241',mushiverse_friends_eligible:false});
   assert.equal(data.email_confirm,true);credential={email:data.email,password:data.password};
   user={id:uid,email:data.email,role:'authenticated',is_anonymous:false,email_confirmed_at:'fixture',app_metadata:{...data.app_metadata},...options.user};
   return reply(200,user);
  }
  if(path==='/auth/v1/token?grant_type=password'){
   assert.deepEqual(data,credential);assert.equal(opts.headers.apikey,key);
   return reply(200,{access_token:'fixture-token',user});
  }
  if(path==='/auth/v1/user'){
   assert.equal(opts.headers.Authorization,'Bearer fixture-token');return reply(200,options.badVerify?{...user,id:'wrong'}:user);
  }
  if(path==='/auth/v1/logout?scope=local'){
   assert.equal(opts.headers.Authorization,'Bearer fixture-token');return reply(204,null);
  }
  throw Error('unexpected endpoint');
 };
 let handoff=false;
 const run=()=>provisionReviewCredential({approved:!options.denied,preflight:{project:PROJECT,authAdminVerified:!options.noAdmin,emailAuthEnabled:true},expectedProtected:'fixture-safe',
  assertProtected:async p=>{protectedCalls.push(p.phase);return p.phase!==options.changed},fetcher,serverKey:server,publicKey:key,
  registerAppleReviewCredential:async x=>{assert.equal(x.build,'18241');assert.deepEqual({email:x.email,password:x.password},credential);handoff=true;return true},
 });
 return {calls,protectedCalls,run,handoff:()=>handoff};
}
test('scope creates one ordinary confirmed dedicated user, verifies auth, revokes own session, transfers memory only',async()=>{
 const f=fixture();const r=await f.run();
 assert.deepEqual(f.calls,[['/auth/v1/admin/users','POST'],['/auth/v1/token?grant_type=password','POST'],['/auth/v1/user','GET'],['/auth/v1/logout?scope=local','POST']]);
 assert.deepEqual(f.protectedCalls,['before','after-create','after-signin']);assert.equal(f.handoff(),true);
 assert.doesNotMatch(JSON.stringify(r),/@example|fixture-token|password/);
});
test('denies missing approval/admin, protected changes, privileged user, wrong identity; never hands off credentials',async()=>{
 for(const opt of [{denied:true},{noAdmin:true},{changed:'before'},{changed:'after-create'},{changed:'after-signin'},{user:{role:'service_role'}},{user:{app_metadata:{mushiverse_review_build:'18241',mushiverse_friends_eligible:true}}},{badVerify:true}]){
  const f=fixture(opt);await assert.rejects(f.run());assert.equal(f.handoff(),false);
  if(opt.denied||opt.noAdmin||opt.changed==='before')assert.equal(f.calls.length,0);
  if(opt.badVerify)assert.equal(f.calls.at(-1)[0],'/auth/v1/logout?scope=local');
 }
});
