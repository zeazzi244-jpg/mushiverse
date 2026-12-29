import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attachOnly,assertResumeState,validResumeDispatch,GROUP_ID,GROUP_NAME,BASELINE,BRANCH} from '../scripts/resume-beta-attach-18241.mjs';
import {BUILD_ID} from '../scripts/audit-beta-partial-18241.mjs';
const state={build:'18241',buildIdMatches:true,uploadVerified:true,reviewState:'READY_FOR_BETA_SUBMISSION',alreadySubmitted:false,
 autoNotify:false,ownerOnlyInternal:true,noIndividualAssignments:true,noCandidateAppStoreAttachment:true,exportComplianceKnown:true,contactComplete:true,localizationsComplete:true,whatToTestComplete:true,
 appLocalizationCount:2,buildLocalizationCount:2,appLocales:['ja','en-US'],buildLocales:['ja','en-US'],protectedFingerprint:BASELINE,protectedVersionCount:11,protectedInternalGroupCount:1,externalGroupCount:1,externalTesterCount:0,
 externalGroups:[{id:GROUP_ID,name:GROUP_NAME,isInternalGroup:false,hasAccessToAllBuilds:null,publicLinkEnabled:false,publicLinkPresent:false,testerCount:0,otherBuildCount:0,buildCount:0,hasCandidate:false}]};
const attached={...state,externalGroups:[{...state.externalGroups[0],buildCount:1,hasCandidate:true}]};
function fixture(patch={},post=attached){
 const calls=[];let checks=0;
 const audit=async()=>checks++===0?{...state,...patch}:post;
 const request=async(path,method,body)=>{calls.push([path,method,body]);return null};
 const run=x=>attachOnly({approved:true,uploadVerified:true,expectedGroup:GROUP_ID,baseline:BASELINE,request,audit,...x});
 return {calls,run};
}
test('only existing exact group relation POST; observed external null allowed, no submit or invite',async()=>{
 const f=fixture(),r=await f.run();
 assert.deepEqual(f.calls,[['betaGroups/'+GROUP_ID+'/relationships/builds','POST',{data:[{type:'builds',id:BUILD_ID}]}]]);
 assert.equal(r.reviewSubmitted,false);assert.equal(r.inviteSent,false);assert.equal(r.groupCreated,false);assert.equal(r.metadataRewritten,false);
});
test('deny duplicate/already attached, foreign group, public link, wrong build, tester, changed metadata or protected state before write',async()=>{
 const g=state.externalGroups[0];
 for(const patch of [{alreadySubmitted:true},{autoNotify:true},{protectedFingerprint:'changed'},{externalGroupCount:2},{externalTesterCount:1},{contactComplete:false},{appLocales:['ja']},
  ...[{id:'other'},{name:'wrong'},{hasAccessToAllBuilds:true},{hasAccessToAllBuilds:false},{publicLinkEnabled:true},{publicLinkPresent:true},{testerCount:1},{otherBuildCount:1},{buildCount:1,hasCandidate:true}].map(x=>({externalGroups:[{...g,...x}]}))]){
   const f=fixture(patch);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
 const f=fixture();await assert.rejects(f.run({approved:false}));assert.equal(f.calls.length,0);
});
test('after one POST verify exact resulting relationship and stop on unexpected postcondition, never retry',async()=>{
 const f=fixture({},state);await assert.rejects(f.run());assert.equal(f.calls.length,1);
 const g=fixture({}, {...attached,protectedFingerprint:'changed'});await assert.rejects(g.run());assert.equal(g.calls.length,1);
});
test('manual dispatch identity exact branch, SHA, group and old fingerprint',()=>{
 const sha='a'.repeat(40),e={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/'+BRANCH,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:sha,PILOT_RESUME_EXPECTED_SHA:sha,PILOT_RESUME_CI_VERIFIED_SHA:sha,PILOT_RESUME_APPROVED:'true',PILOT_UPLOAD_VERIFIED:'true',PILOT_RESUME_GROUP:GROUP_ID,PILOT_APPLE_BASELINE:BASELINE};
 assert.equal(validResumeDispatch(e),true);
 for(const patch of [{GITHUB_EVENT_NAME:'push'},{GITHUB_REF:'refs/heads/main'},{PILOT_RESUME_CI_VERIFIED_SHA:'bad'},{PILOT_RESUME_GROUP:'other'},{PILOT_RESUME_APPROVED:'false'},{PILOT_APPLE_BASELINE:'wrong'}])assert.equal(validResumeDispatch({...e,...patch}),false);
});

test('resume job only explicit manual mode, not signing, and exact single relationship command',()=>{
 const y=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 const signed=y.match(/^  signed-archive:\n    if: (.+)$/m)?.[1];assert.ok(signed&&!signed.includes('review-beta-partial-audit'));
 const job=y.slice(y.indexOf('  beta-attach-resume-only:'));
 assert.match(job,/github.event_name == 'workflow_dispatch'/);
 assert.match(job,/inputs.pilot_resume_expected_sha == github.sha/);
 assert.match(job,/inputs.review_candidate_upload != true/);assert.match(job,/inputs.online_pilot_external_upload != true/);
 assert.ok(job.indexOf('Verify exact resume-only CI')<job.indexOf('run: node scripts/resume-beta-attach-18241.mjs'));
 assert.doesNotMatch(job,/xcodebuild|betaAppReviewSubmissions|betaTesters|appStoreVersionReleaseRequests|--assign/);
});
