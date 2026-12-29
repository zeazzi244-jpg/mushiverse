import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {submitOnly,validSubmitDispatch} from '../scripts/submit-beta-review-only-18241.mjs';
import {GROUP_ID,GROUP_NAME,BASELINE,BRANCH,assertReadyForSubmission} from '../scripts/check-beta-submission-ready-18241.mjs';
import {BUILD_ID} from '../scripts/audit-beta-partial-18241.mjs';
const state={build:'18241',buildIdMatches:true,uploadVerified:true,reviewState:'READY_FOR_BETA_SUBMISSION',alreadySubmitted:false,
 autoNotify:false,ownerOnlyInternal:true,noIndividualAssignments:true,noCandidateAppStoreAttachment:true,exportComplianceKnown:true,contactComplete:true,contactsMatch:true,demoRequired:true,demoNameMatches:true,
 localizationsComplete:true,whatToTestComplete:true,appLocalizationCount:2,buildLocalizationCount:2,appLocales:['ja','en-US'],buildLocales:['ja','en-US'],protectedFingerprint:BASELINE,protectedVersionCount:11,protectedInternalGroupCount:1,externalGroupCount:1,externalTesterCount:0,
 externalGroups:[{id:GROUP_ID,name:GROUP_NAME,isInternalGroup:false,hasAccessToAllBuilds:null,publicLinkEnabled:false,publicLinkPresent:false,testerCount:0,otherBuildCount:0,buildCount:1,hasCandidate:true}]};
const submitted={...state,reviewState:'WAITING_FOR_BETA_REVIEW',alreadySubmitted:true};
const submissionId='review-fixture';
function fixture(options={}){
 const calls=[];let checks=0,relationPolls=0;
 const audit=async()=>checks++===0?{...state,...options.before}:{...submitted,...options.after};
 const request=async(path,method,body)=>{
  calls.push([path,method,body]);
  if(method==='POST'){
   assert.equal(path,'betaAppReviewSubmissions');assert.deepEqual(body,{data:{type:'betaAppReviewSubmissions',relationships:{build:{data:{type:'builds',id:BUILD_ID}}}}});
   if(options.postFailure)throw Error('network unknown');return {data:{id:submissionId,type:'betaAppReviewSubmissions'}};
  }
  assert.equal(method,'GET');
  if(path==='builds/'+BUILD_ID+'/relationships/betaAppReviewSubmission'){relationPolls++;return {data:options.noLink||relationPolls===1&&options.delayed?null:{id:options.wrongLink?'other':submissionId,type:'betaAppReviewSubmissions'}}}
  if(path.startsWith('betaAppReviewSubmissions/'+submissionId+'?'))return {data:{id:submissionId,attributes:{betaReviewState:options.badReviewState?'UNKNOWN':'WAITING_FOR_REVIEW'}}};
  if(path==='betaAppReviewSubmissions/'+submissionId+'/relationships/build')return {data:{id:options.wrongBuild?'other':BUILD_ID,type:'builds'}};
  throw Error('unexpected request');
 };
 const run=x=>submitOnly({approved:true,ownerCredentialRegistered:true,ordinaryDedicatedAccountVerified:true,uploadVerified:true,baseline:BASELINE,request,audit,wait:async()=>{},...x});
 return {calls,run};
}
test('exact one Beta App Review POST, GET-only follow-up; no invitation/public review and password unverified disclosed',async()=>{
 for(const delayed of [false,true]){
  const f=fixture({delayed}),r=await f.run();assert.equal(f.calls.filter(x=>x[1]==='POST').length,1);
  assert.equal(r.betaReviewState,'WAITING_FOR_REVIEW');assert.equal(r.inviteSent,false);assert.equal(r.appStoreReviewSubmitted,false);assert.equal(r.actualPasswordAuthVerified,false);
  assert.doesNotMatch(JSON.stringify(f.calls),/betaTesters|appStoreVersions|appStoreVersionReleaseRequests|demoAccountPassword/);
 }
});
test('preflight denies already-submitted review, changed username/contact/metadata, wrong group, loosening audience, missing approval',async()=>{
 const g=state.externalGroups[0];
 for(const before of [{alreadySubmitted:true},{reviewState:'WAITING_FOR_BETA_REVIEW'},{demoRequired:false},{demoNameMatches:false},{contactsMatch:false},{contactComplete:false},{protectedFingerprint:'changed'},{externalTesterCount:1},{autoNotify:true},{appLocales:['ja']},
  ...[{id:'other'},{publicLinkEnabled:true},{testerCount:1},{otherBuildCount:1},{buildCount:0,hasCandidate:false},{hasAccessToAllBuilds:true}].map(x=>({externalGroups:[{...g,...x}]}))]){
  const f=fixture({before});await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
 for(const patch of [{approved:false},{ownerCredentialRegistered:false},{ordinaryDedicatedAccountVerified:false},{baseline:'changed'}]){
  const f=fixture();await assert.rejects(f.run(patch));assert.equal(f.calls.length,0);
 }
});
test('ambiguous POST or postflight never retries POST; reject mismatched related build or changed protected state',async()=>{
 for(const opt of [{postFailure:true},{noLink:true},{wrongLink:true},{wrongBuild:true},{badReviewState:true},{after:{protectedFingerprint:'wrong'}},{after:{externalTesterCount:1}}]){
  const f=fixture(opt);await assert.rejects(f.run());assert.equal(f.calls.filter(x=>x[1]==='POST').length,1);
 }
});
test('exact manual branch SHA, CI proof, owner credential and dedicated account verification',()=>{
 const sha='a'.repeat(40),e={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/'+BRANCH,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:sha,
 PILOT_BETA_EXPECTED_SHA:sha,PILOT_BETA_CI_VERIFIED_SHA:sha,PILOT_BETA_SUBMIT_APPROVED:'true',PILOT_OWNER_CREDENTIAL_REGISTERED:'true',PILOT_DEDICATED_ACCOUNT_VERIFIED:'true',PILOT_UPLOAD_VERIFIED:'true',PILOT_APPLE_BASELINE:BASELINE};
 assert.equal(validSubmitDispatch(e),true);
 for(const patch of [{GITHUB_EVENT_NAME:'push'},{GITHUB_REF:'refs/heads/main'},{PILOT_BETA_CI_VERIFIED_SHA:'bad'},{PILOT_BETA_SUBMIT_APPROVED:'false'},{PILOT_OWNER_CREDENTIAL_REGISTERED:'false'},{PILOT_DEDICATED_ACCOUNT_VERIFIED:'false'},{PILOT_APPLE_BASELINE:'wrong'}])assert.equal(validSubmitDispatch({...e,...patch}),false);
 const y=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 const signed=y.match(/^  signed-archive:\n    if: (.+)$/m)?.[1];assert.ok(signed&&!signed.includes(BRANCH));
 const job=y.slice(y.indexOf('  beta-review-submit-only:'));assert.match(job,/github.event_name == 'workflow_dispatch'/);assert.match(job,/inputs.pilot_beta_expected_sha == github.sha/);
 assert.doesNotMatch(job,/xcodebuild|betaTesters|appStoreVersionReleaseRequests|--assign/);
});
