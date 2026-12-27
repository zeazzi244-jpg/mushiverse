import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
import {verifyCardRarityValidation,CARD_RARITY_INTERNAL_BRANCH as branch,CARD_RARITY_VALIDATION_WORKFLOW as workflow} from '../scripts/check-card-rarity-validation.mjs';

const sha='a'.repeat(40),other='b'.repeat(40),ref='refs/heads/'+branch;
const env={GITHUB_REF:ref,GITHUB_EVENT_NAME:'workflow_dispatch',TESTFLIGHT_INTERNAL:'true',
 REVIEW_CANDIDATE:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',REQUESTED_CANDIDATE_VERSION:''};
const context={ref,sha,eventName:'workflow_dispatch',repo:{owner:'fixture',repo:'fixture'}};
const run={id:42,run_attempt:1,name:'Card rarity prototype validation',head_sha:sha,head_branch:branch,event:'push',
 path:'.github/workflows/'+workflow,created_at:'2026-12-25T00:00:00Z',status:'completed',conclusion:'success'};
const names={
 release:['Build offline iPhone web bundle','Complete release regression suite','Native identity and safety gates'],
 browser:['Build offline iPhone web bundle','Rarity art in real battle screen and LR assist','Actual owner-safe card battle and contact integrity',
 'Approved boss soundtrack decode and lifecycle','Actual close duel recording with real 3-second pressure','Existing battle mobile smoke (320,390,428)',
 'Existing wallet isolation and balances','Actual gacha role on local and server confirmed results',
 'Existing gacha mobile and mechanical control regressions','Actual SSR and LR role with approved gacha audio recording',
 'Actual Guitar × EDM V4 and card BGM lifecycle at three resolutions'],
 'card-front':['All 400 approved card faces, exact artwork, mobile zoom and settled duplicates']
};
const baseJobs=()=>Object.entries(names).map(([name,steps])=>({name,run_id:run.id,run_attempt:run.run_attempt,head_sha:sha,status:'completed',conclusion:'success',
 steps:steps.map(name=>({name,status:'completed',conclusion:'success'}))}));
function fixture({runs=[run],jobs=baseJobs(),totalRuns=runs.length,totalJobs=jobs.length,ctx=context,mode=env,checkoutSha=sha}={}){
 let calls=[];
 const github={rest:{actions:{
  async listWorkflowRuns(args){calls.push(args);return {data:{workflow_runs:runs,total_count:totalRuns}};},
  async listJobsForWorkflowRun(args){calls.push(args);return {data:{jobs,total_count:totalJobs}};}
 }}};
 return {calls,verify:()=>verifyCardRarityValidation({github,context:ctx,env:mode,checkoutSha})};
}
test('dedicated lane permits only manual battle-internal owner workflow, not other branches or upload modes',()=>{
 assert.equal(signingRefAllowed(env),true);
 for(const patch of [{GITHUB_REF:ref+'-other'},{GITHUB_EVENT_NAME:'push'},{TESTFLIGHT_INTERNAL:'false'},{REVIEW_CANDIDATE:'true'},{NET_RECEIPT_INTERNAL:'true'},
 {SANDBOX_REFUND_INTERNAL:'true'},{REQUESTED_CANDIDATE_VERSION:'1.0.11'},{REVIEW_CANDIDATE:undefined},{REQUESTED_CANDIDATE_VERSION:undefined}]){
  assert.equal(signingRefAllowed({...env,...patch}),false,JSON.stringify(patch));
 }
 // Existing sanctioned lanes are not broadened or disabled.
 assert.equal(signingRefAllowed({GITHUB_REF:'refs/heads/main'}),true);
 assert.equal(signingRefAllowed({...env,GITHUB_REF:'refs/heads/dev/rikuto2-wallet-emergency-internal-20261225'}),true);
 assert.equal(signingRefAllowed({...env,GITHUB_REF:'refs/heads/dev/rikuto2-wallet-emergency-internal-20261225',GITHUB_EVENT_NAME:'push'}),false);
});
test('requires exact branch, checkout SHA, latest successful validation run and all three real jobs',async()=>{
 const f=fixture();assert.deepEqual(await f.verify(),{runId:42,sha});
 assert.deepEqual(f.calls[0],{...context.repo,workflow_id:workflow,branch,head_sha:sha,per_page:100});
 assert.deepEqual(f.calls[1],{...context.repo,run_id:42,filter:'latest',per_page:100});
 for(const opts of [
 {ctx:{...context,ref:'refs/heads/main'}},{ctx:{...context,eventName:'push'}},{checkoutSha:other},
 {mode:{...env,REVIEW_CANDIDATE:'true'}},{mode:{...env,NET_RECEIPT_INTERNAL:'true'}},{mode:{...env,SANDBOX_REFUND_INTERNAL:'true'}},
 {mode:{...env,TESTFLIGHT_INTERNAL:'false'}},{mode:{...env,REQUESTED_CANDIDATE_VERSION:'1.0.11'}},
 {runs:[]},{totalRuns:101},{runs:[{...run,head_sha:other}]},{runs:[{...run,head_branch:'main'}]},
 {runs:[{...run,path:'.github/workflows/other.yml'}]},{runs:[{...run,name:'Other'}]},
 {runs:[{...run,status:'in_progress',conclusion:null}]},{runs:[{...run,conclusion:'failure'}]},
 {runs:[run,{...run,id:43,created_at:'2026-12-25T01:00:00Z',status:'queued',conclusion:null}]},
 {jobs:[]},{totalJobs:4},{jobs:baseJobs().slice(0,1)},{jobs:baseJobs().filter(j=>j.name!=='card-front')},
 {jobs:baseJobs().map(j=>({...j,steps:j.steps.filter(s=>s.name!=='Actual Guitar × EDM V4 and card BGM lifecycle at three resolutions')}))},
 {jobs:baseJobs().map(j=>({...j,head_sha:other}))},{jobs:baseJobs().map(j=>({...j,run_attempt:2}))},
 {jobs:baseJobs().map(j=>({...j,run_id:43}))},{jobs:baseJobs().map(j=>({...j,conclusion:'failure'}))},
 {jobs:baseJobs().map(j=>({...j,steps:j.steps.map(s=>({...s,conclusion:'skipped'}))}))},
 {jobs:baseJobs().map(j=>({...j,steps:j.steps.slice(1)}))}
 ])await assert.rejects(fixture(opts).verify(),undefined,JSON.stringify(opts));
});
test('signing workflow gates private branch before credentials, with owner audience checked before signing and upload and after processing',()=>{
 const y=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 const step=text=>{const n=y.indexOf('- name: '+text);assert.ok(n>=0,text);return n;};
 assert.match(y,/push:\s*\n\s*branches: \[main\]/);
 assert.ok(y.includes("github.ref == '"+ref+"'"));
 assert.ok(y.includes("context.ref === '"+ref+"'"));
 const gate=step('Require exact card rarity release and browser validation before signing');
 assert.ok(gate<step('Verify the owner-only internal audience before signing'));
 assert.ok(gate<step('Guard signing configuration'));
 assert.ok(gate<step('Restore encrypted development signing identity'));
 assert.ok(step('Recheck internal distribution immediately before upload')<step('Export signed IPA for App Store distribution'));
 assert.match(y,/testFlightInternalTestingOnly bool true/);
 assert.ok(step('Verify TestFlight processing')<step('Confirm the processed build is assigned only to the owner'));
 assert.match(y,/node scripts\/check-owner-testflight\.mjs --assign/);
});
