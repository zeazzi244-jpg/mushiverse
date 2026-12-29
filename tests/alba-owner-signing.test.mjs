import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
import {checkAlbaOwner} from '../scripts/check-alba-owner-only.mjs';
const sha='a'.repeat(40);
const env={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/dev/rikuto2-alba-owner-testflight-20261229',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',TESTFLIGHT_INTERNAL:'true',REVIEW_CANDIDATE:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',REQUESTED_CANDIDATE_VERSION:'',GITHUB_SHA:sha,ALBA_OWNER_GUARD_SHA:sha};
test('new signed lane requires exact first manual owner proof and rejects every alternative flag',async()=>{
 assert.equal(signingRefAllowed(env),true);
 for(const [key,value] of Object.entries({GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'2',TESTFLIGHT_INTERNAL:'false',REVIEW_CANDIDATE:'true',NET_RECEIPT_INTERNAL:'true',SANDBOX_REFUND_INTERNAL:'true',REQUESTED_CANDIDATE_VERSION:'1.0.12',ALBA_OWNER_GUARD_SHA:'b'.repeat(40)})){
  assert.equal(signingRefAllowed({...env,[key]:value}),false);
  await assert.rejects(()=>checkAlbaOwner({env:{...env,[key]:value},build:'19541',get:()=>{throw Error('unexpected read')}}),/EXACT_MANUAL_OWNER_MODE_REQUIRED/);
 }
});
test('protect existing general build association before any new build read',async()=>{
 let reads=0;
 await assert.rejects(()=>checkAlbaOwner({env,build:'19541',get:(path,method)=>{assert.equal(method,'GET');reads++;return path.includes('relationships/build')?{data:{id:'wrong'}}:{data:{id:'ad159757-29ff-4e8d-8d7e-cce53e4ab776',attributes:{versionString:'1.0.12',platform:'IOS',releaseType:'MANUAL'}}};}}),/GENERAL_ASSOCIATION_CHANGED/);
 assert.equal(reads,2);
});
test('new owner lane retains existing exact signing, audience and release gates',()=>{
 const wf=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 assert.match(wf,/alba-assist-history-qa.yml/);assert.match(wf,/52512115539/);
 assert.match(wf,/check-alba-owner-only.mjs --before/);assert.match(wf,/check-alba-owner-only.mjs --after/);
 assert.match(wf,/testFlightInternalTestingOnly bool true/);
});
