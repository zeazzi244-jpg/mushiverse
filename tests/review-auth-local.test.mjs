import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyDedicatedReviewPassword,AUTH_ORIGIN} from '../review-tools/auth-local/review-auth-core.mjs';
const email='mushiverse-review-18241-fixture@example.com',uid='11111111-1111-4111-8111-111111111111';
const user={id:uid,email,role:'authenticated',is_anonymous:false,email_confirmed_at:'fixture',app_metadata:{provider:'email'}};
const response=(status,data)=>({status,json:async()=>data});
function fixture(options={}){
 const calls=[];
 const fetcher=async(url,opts)=>{
  assert.ok(url.startsWith(AUTH_ORIGIN));const path=url.slice(AUTH_ORIGIN.length);calls.push([path,opts.method]);
  assert.equal(opts.credentials,'omit');assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
  if(path==='/auth/v1/token?grant_type=password'){assert.equal(opts.method,'POST');assert.deepEqual(JSON.parse(opts.body),{email,password:'fixture-only'});return options.badPassword?response(400,{}):response(200,{access_token:'fixture-token',user:options.wrongUser?{...user,id:'wrong'}:user})}
  if(path==='/auth/v1/user'){assert.equal(opts.headers.Authorization,'Bearer fixture-token');return response(200,options.privileged?{...user,app_metadata:{mushiverse_free_coin_grant_v2:1}}:user)}
  if(path==='/auth/v1/logout?scope=local'){assert.equal(opts.headers.Authorization,'Bearer fixture-token');return response(options.logoutFails?500:204,{})}
  throw Error('unexpected network');
 };
 return {calls,run:patch=>verifyDedicatedReviewPassword({email,password:'fixture-only',expectedUid:uid,publicKey:'sb_publishable_fixture',fetcher,...patch})};
}
test('official password auth only, exact UID, local session logout, boolean result with no secrets',async()=>{
 const f=fixture(),r=await f.run();assert.deepEqual(r,{ok:true,reason:'verified'});
 assert.deepEqual(f.calls,[['/auth/v1/token?grant_type=password','POST'],['/auth/v1/user','GET'],['/auth/v1/logout?scope=local','POST']]);
 assert.doesNotMatch(JSON.stringify(r),/@|fixture-token|fixture-only|11111111/);
});
test('reject incorrect password, wrong identity, metadata grants, failed logout, and other destinations',async()=>{
 for(const o of [{badPassword:true},{wrongUser:true},{privileged:true},{logoutFails:true}]){
  const f=fixture(o);assert.equal((await f.run()).ok,false);
  if(!o.badPassword)assert.equal(f.calls.at(-1)[0],'/auth/v1/logout?scope=local');
 }
 const f=fixture();assert.equal((await f.run({email:'owner@example.invalid'})).ok,false);assert.equal(f.calls.length,0);
});
test('loopback form and server do not submit, store, print or copy password',()=>{
 const html=readFileSync('review-tools/auth-local/index.html','utf8'),page=readFileSync('review-tools/auth-local/review-auth-page.mjs','utf8'),server=readFileSync('scripts/serve-review-auth-local.mjs','utf8');
 assert.match(html,/type="password" autocomplete="off"/);assert.match(html,/form-action 'none'/);
 assert.doesNotMatch(html,/\<form\b|name="password"/i);
 assert.doesNotMatch(page,/localStorage|sessionStorage|clipboard|console\.|location\./);
 assert.match(page,/clear\(\);/);assert.match(server,/listen\(0,'127\.0\.0\.1'/);
 assert.match(server,/Cache-Control':'no-store'/);assert.doesNotMatch(server,/pilot-review-auth-preflight|restore-ios-signing|apple\(/);assert.match(server,/connect-src https:\/\/jhowxtdemlsmetcwhekr\.supabase\.co/);
});
