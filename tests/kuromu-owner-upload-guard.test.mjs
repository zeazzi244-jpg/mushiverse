import test from 'node:test';
import assert from 'node:assert/strict';
import {kuromuOwnerMode,KUROMU_OWNER_BRANCH} from '../scripts/check-kuromu-owner-upload-guard.mjs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
const sha='a'.repeat(40);
const valid={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/'+KUROMU_OWNER_BRANCH,GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,KUROMU_OWNER_UPLOAD:'true',TESTFLIGHT_INTERNAL:'true',REVIEW_CANDIDATE:'false',REQUESTED_CANDIDATE_VERSION:'',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',KUROMU_OWNER_GUARD_SHA:sha};
test('owner-only Kuromu guard requires exact branch, first attempt, flags and proof',()=>{
 assert.equal(kuromuOwnerMode(valid,{proof:true}),true);assert.equal(signingRefAllowed(valid),true);
 for(const [key,value] of Object.entries({GITHUB_REPOSITORY:'other/repo',GITHUB_REF:'refs/heads/other',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'2',GITHUB_SHA:'bad',KUROMU_OWNER_UPLOAD:'false',TESTFLIGHT_INTERNAL:'false',REVIEW_CANDIDATE:'true',REQUESTED_CANDIDATE_VERSION:'1.0.13',NET_RECEIPT_INTERNAL:'true',SANDBOX_REFUND_INTERNAL:'true',KUROMU_OWNER_GUARD_SHA:'b'.repeat(40)})){
  assert.equal(kuromuOwnerMode({...valid,[key]:value},{proof:true}),false,key);
 }
 assert.equal(signingRefAllowed({...valid,KUROMU_OWNER_GUARD_SHA:undefined}),false);
});
