import test from 'node:test';
import assert from 'node:assert/strict';
import {nextGeneralMode,NEXT_GENERAL_BRANCH} from '../scripts/check-next-general-upload-guard.mjs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
const sha='a'.repeat(40);
const valid={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/'+NEXT_GENERAL_BRANCH,GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,NEXT_GENERAL_UPLOAD:'true',TESTFLIGHT_INTERNAL:'false',REVIEW_CANDIDATE:'true',REQUESTED_CANDIDATE_VERSION:'1.0.15',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',NEXT_GENERAL_GUARD_SHA:sha};
test('next general guard requires exact branch, first attempt, flags and proof',()=>{
 assert.equal(nextGeneralMode(valid,{proof:true}),true);assert.equal(signingRefAllowed(valid),true);
 for(const [key,value] of Object.entries({GITHUB_REPOSITORY:'other/repo',GITHUB_REF:'refs/heads/other',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'2',GITHUB_SHA:'bad',NEXT_GENERAL_UPLOAD:'false',TESTFLIGHT_INTERNAL:'true',REVIEW_CANDIDATE:'false',REQUESTED_CANDIDATE_VERSION:'1.0.12',NET_RECEIPT_INTERNAL:'true',SANDBOX_REFUND_INTERNAL:'true',NEXT_GENERAL_GUARD_SHA:'b'.repeat(40)})){
  assert.equal(nextGeneralMode({...valid,[key]:value},{proof:true}),false,key);
 }
 assert.equal(signingRefAllowed({...valid,NEXT_GENERAL_GUARD_SHA:undefined}),false);
});
