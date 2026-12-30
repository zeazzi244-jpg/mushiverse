import test from 'node:test';
import assert from 'node:assert/strict';
import {capOwnerMode,CAP_OWNER_BRANCH} from '../scripts/check-cap-owner-upload-guard.mjs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
const sha='a'.repeat(40);
const valid={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/'+CAP_OWNER_BRANCH,GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,CAP_OWNER_UPLOAD:'true',TESTFLIGHT_INTERNAL:'true',REVIEW_CANDIDATE:'false',REQUESTED_CANDIDATE_VERSION:'',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',CAP_OWNER_GUARD_SHA:sha};
test('owner-only cap guard requires exact branch, first attempt, flags and proof',()=>{
 assert.equal(capOwnerMode(valid,{proof:true}),true);assert.equal(signingRefAllowed(valid),true);
 for(const [key,value] of Object.entries({GITHUB_REPOSITORY:'other/repo',GITHUB_REF:'refs/heads/other',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'2',GITHUB_SHA:'bad',CAP_OWNER_UPLOAD:'false',TESTFLIGHT_INTERNAL:'false',REVIEW_CANDIDATE:'true',REQUESTED_CANDIDATE_VERSION:'1.0.13',NET_RECEIPT_INTERNAL:'true',SANDBOX_REFUND_INTERNAL:'true',CAP_OWNER_GUARD_SHA:'b'.repeat(40)})){
  assert.equal(capOwnerMode({...valid,[key]:value},{proof:true}),false,key);
 }
 assert.equal(signingRefAllowed({...valid,CAP_OWNER_GUARD_SHA:undefined}),false);
});
