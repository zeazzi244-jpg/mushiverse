import test from 'node:test';
import assert from 'node:assert/strict';
import {onlineFixMode,verifyOnlineFix,ONLINE_FIX_BRANCH,PRODUCT_SHA,PRODUCT_RUN} from '../scripts/check-online-fix-upload-guard.mjs';
const current='a'.repeat(40),env={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/'+ONLINE_FIX_BRANCH,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:current,ONLINE_FIX_UPLOAD:'true',GENERAL_CANDIDATE:'false',REVIEW_CANDIDATE:'true',REQUESTED_CANDIDATE_VERSION:'1.0.13',TESTFLIGHT_INTERNAL:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',ONLINE_FIX_GUARD_SHA:current};
test('online upload guard accepts only exact manual first attempt and owner-selected upload lane',()=>{
 assert.equal(onlineFixMode(env,{proof:true}),true);
 for(const bad of [{GITHUB_REF:'refs/heads/main'},{GITHUB_RUN_ATTEMPT:'2'},{GENERAL_CANDIDATE:'true'},{TESTFLIGHT_INTERNAL:'true'},{REQUESTED_CANDIDATE_VERSION:'1.0.12'},{ONLINE_FIX_UPLOAD:'false'},{ONLINE_FIX_GUARD_SHA:'b'.repeat(40)}])assert.equal(onlineFixMode({...env,...bad},{proof:true}),false)
});
test('exact product compare rejects unexpected changed files before querying CI',async()=>{
 const github={rest:{git:{getRef:async()=>({data:{object:{sha:current}}})},repos:{compareCommitsWithBasehead:async()=>({data:{status:'ahead',behind_by:0,merge_base_commit:{sha:PRODUCT_SHA},commits:[{sha:current}],files:[{filename:'js/paid-gacha-wallet.js',status:'modified'}]}})}}};
 await assert.rejects(verifyOnlineFix({github,context:{repo:{owner:'zeazzi244-jpg',repo:'mushiverse'},sha:current,ref:env.GITHUB_REF,eventName:'workflow_dispatch'},checkoutSha:current,project:'MARKETING_VERSION = 1.0.13;\nMARKETING_VERSION = 1.0.13;',env}),/Unexpected product delta/);
});
