import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
import {verifyReviewUploadValidation,reviewModeAllowed,REVIEW_UPLOAD_BRANCH as branch,OWNER_INTERNAL_BRANCH,REQUIRED,ALLOWED_GUARD_FILES} from '../scripts/check-review-upload-validation.mjs';
import {verifyReviewAudience} from '../scripts/check-review-upload-audience.mjs';

const sha='a'.repeat(40),ownerSha='b'.repeat(40),ref='refs/heads/'+branch;
const env={GITHUB_REF:ref,GITHUB_EVENT_NAME:'workflow_dispatch',REVIEW_CANDIDATE:'true',REQUESTED_CANDIDATE_VERSION:'1.0.11',TESTFLIGHT_INTERNAL:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',REVIEW_OWNER_SHA:ownerSha,REVIEW_OWNER_BUILD:'15741'};
const context={ref,sha,eventName:'workflow_dispatch',repo:{owner:'fixture',repo:'fixture'}};
const ownerRun={id:7,run_number:156,run_attempt:1,name:'iOS signed archive (manual)',path:'.github/workflows/ios-signed-archive.yml',head_sha:ownerSha,head_branch:OWNER_INTERNAL_BRANCH,event:'workflow_dispatch',created_at:'2026-12-26T00:00:00Z',status:'completed',conclusion:'success'};
const valRun={id:8,run_number:1,run_attempt:1,name:'Card rarity prototype validation',path:'.github/workflows/card-rarity-prototype.yml',head_sha:sha,head_branch:branch,event:'push',created_at:'2026-12-26T01:00:00Z',status:'completed',conclusion:'success'};
const makeJob=(name,run,steps)=>({name,run_id:run.id,run_attempt:run.run_attempt,head_sha:run.head_sha,status:'completed',conclusion:'success',steps:steps.map(name=>({name,status:'completed',conclusion:'success'}))});
const ownerJobs=[makeJob('signed-archive',ownerRun,['Require exact card rarity release and browser validation before signing','Verify the owner-only internal audience before signing','Verify TestFlight processing','Confirm the processed build is assigned only to the owner'])];
const valJobs=Object.entries(REQUIRED).map(([name,steps])=>makeJob(name,valRun,steps));
const diff={status:'ahead',merge_base_commit:{sha:ownerSha},behind_by:0,ahead_by:1,total_commits:1,commits:[{sha}],files:ALLOWED_GUARD_FILES.map(filename=>({filename,status:'modified'}))};
function githubFixture({mode=env,ctx=context,checkoutSha=sha,ownerRuns=[ownerRun],validationRuns=[valRun],priorJobs=ownerJobs,reviewJobs=valJobs,compare=diff,totalValidation=validationRuns.length}={}){
 const github={rest:{actions:{
   async listWorkflowRuns(args){if(args.workflow_id==='ios-signed-archive.yml'){assert.equal(args.branch,OWNER_INTERNAL_BRANCH);assert.equal(args.head_sha,ownerSha);return {data:{workflow_runs:ownerRuns,total_count:ownerRuns.length}};}
    assert.equal(args.workflow_id,'card-rarity-prototype.yml');assert.equal(args.branch,branch);assert.equal(args.head_sha,sha);return {data:{workflow_runs:validationRuns,total_count:totalValidation}};},
   async listJobsForWorkflowRun({run_id,filter}){assert.equal(filter,'latest');const jobs=run_id===ownerRun.id?priorJobs:reviewJobs;return {data:{jobs,total_count:jobs.length}};}
  },repos:{async compareCommitsWithBasehead(args){assert.equal(args.basehead,ownerSha+'...'+sha);return {data:compare};}}}};
 return ()=>verifyReviewUploadValidation({github,context:ctx,env:mode,checkoutSha});
}
test('new review-only lane must be manual, explicit exact version and prior owner-confirmed inputs',()=>{
 assert.equal(reviewModeAllowed(env),true);assert.equal(signingRefAllowed(env),true);
 for(const patch of [{GITHUB_REF:ref+'x'},{GITHUB_REF:'refs/tags/'+branch},{GITHUB_EVENT_NAME:'push'},{REVIEW_CANDIDATE:'false'},{REVIEW_CANDIDATE:undefined},{REQUESTED_CANDIDATE_VERSION:'1.0.10'},{REQUESTED_CANDIDATE_VERSION:''},{TESTFLIGHT_INTERNAL:'true'},{TESTFLIGHT_INTERNAL:undefined},{NET_RECEIPT_INTERNAL:'true'},{SANDBOX_REFUND_INTERNAL:'true'},{REVIEW_OWNER_SHA:''},{REVIEW_OWNER_SHA:'abcd'},{REVIEW_OWNER_BUILD:'0'},{REVIEW_OWNER_BUILD:'NaN'}]){
  assert.equal(reviewModeAllowed({...env,...patch}),false,JSON.stringify(patch));assert.equal(signingRefAllowed({...env,...patch}),false,JSON.stringify(patch));
 }
 assert.equal(signingRefAllowed({GITHUB_REF:'refs/heads/main'}),true);
 const old={GITHUB_REF:'refs/heads/'+OWNER_INTERNAL_BRANCH,GITHUB_EVENT_NAME:'workflow_dispatch',TESTFLIGHT_INTERNAL:'true',REVIEW_CANDIDATE:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',REQUESTED_CANDIDATE_VERSION:''};
 assert.equal(signingRefAllowed(old),true);assert.equal(signingRefAllowed({...old,REVIEW_CANDIDATE:'true'}),false);
});
test('exact prior internal signing + allowed product-equivalent diff + latest successful review CI all required',async()=>{
 assert.deepEqual(await githubFixture()(),{runId:8,ownerRunId:7,sha,ownerSha});
 for(const opts of [
  {checkoutSha:ownerSha},{ctx:{...context,eventName:'push'}},{mode:{...env,REVIEW_OWNER_BUILD:'15742'}},
  {ownerRuns:[]},{ownerRuns:[{...ownerRun,event:'push'}]},{ownerRuns:[{...ownerRun,run_attempt:2}]},{ownerRuns:[{...ownerRun,conclusion:'failure'}]},
  {priorJobs:[]},{priorJobs:[{...ownerJobs[0],steps:ownerJobs[0].steps.slice(0,-1)}]},
  {compare:{...diff,status:'diverged'}},{compare:{...diff,merge_base_commit:{sha:'c'.repeat(40)}}},
  {compare:{...diff,files:[...diff.files,{filename:'index.html',status:'modified'}]}},{compare:{...diff,files:[{filename:'js/battle-sfx.mjs',status:'modified'}]}},
  {compare:{...diff,total_commits:2}},{compare:{...diff,files:[{filename:ALLOWED_GUARD_FILES[0],status:'removed'}]}},
  {validationRuns:[]},{totalValidation:2},{validationRuns:[{...valRun,head_sha:ownerSha}]},{validationRuns:[{...valRun,head_branch:'main'}]},
  {validationRuns:[{...valRun,status:'queued',conclusion:null}]},{validationRuns:[valRun,{...valRun,id:9,created_at:'2026-12-26T02:00:00Z',conclusion:'failure'}]},
  {reviewJobs:valJobs.slice(0,1)},{reviewJobs:valJobs.map(j=>({...j,run_attempt:2}))},
  {reviewJobs:valJobs.map(j=>({...j,steps:j.steps.map(s=>({...s,conclusion:'skipped'}))}))},
  {reviewJobs:valJobs.map(j=>({...j,steps:j.steps.filter(s=>s.name!=='Real preparation soundtrack and exclusive audio transitions')}))}
 ])await assert.rejects(githubFixture(opts)(),undefined,JSON.stringify(opts));
});

const app='6826061606';const build=(id,version,audience)=>({id,type:'builds',attributes:{version,processingState:'VALID',expired:false,usesNonExemptEncryption:false,buildAudienceType:audience}});
function ascFixture(patch={}){
 const ownerGroup={id:'group',attributes:{isInternalGroup:true,hasAccessToAllBuilds:true,publicLinkEnabled:false}};
 const old=build('old','15741','INTERNAL_ONLY'),candidate=build('new','16141','APP_STORE_ELIGIBLE');
 const current={id:'live',attributes:{versionString:'1.0.9',appStoreState:'READY_FOR_SALE',releaseType:'MANUAL'}},held={id:'held',attributes:{versionString:'1.0.10',appStoreState:'PENDING_DEVELOPER_RELEASE',releaseType:'MANUAL'}};
 const calls=[];
 async function get(path,method='GET'){calls.push([path,method]);assert.equal(method,'GET');const u=new URL('https://fixture/'+path),p=u.pathname.slice(1),array=data=>({data,links:{}});
  if(p==='apps')return array([{id:app,attributes:{bundleId:'com.rikuto.mushiverse'}}]);
  if(p==='users')return array([{id:'owner',attributes:{username:'owner@example.invalid',roles:['ACCOUNT_HOLDER']}}]);
  if(p==='apps/'+app+'/betaGroups')return array(patch.groups??[ownerGroup]);
  if(p==='betaGroups/group/betaTesters')return array(patch.testers??[{id:'tester',attributes:{email:'owner@example.invalid',inviteType:'EMAIL'}}]);
  if(p==='apps/'+app+'/appStoreVersions')return array(patch.versions??[current,held]);
  if(p==='builds')return array(u.searchParams.get('filter[version]')==='15741'?[{...old,attributes:{...old.attributes,...patch.old}}]:[{...candidate,attributes:{...candidate.attributes,...patch.candidate}}]);
  if(p==='builds/old/preReleaseVersion'||p==='builds/new/preReleaseVersion')return {data:{attributes:{version:patch.train??'1.0.11',platform:'IOS'}}};
  if(p==='betaGroups/group/builds')return array(patch.links??[old,candidate]);
  if(p==='builds/old/individualTesters'||p==='builds/new/individualTesters')return array(patch.individuals??[]);
  if(p==='builds/old/buildBetaDetail')return {data:{attributes:{internalBuildState:'IN_BETA_TESTING',externalBuildState:'NOT_APPLICABLE',...patch.priorDetail}}};
  if(p==='builds/new/buildBetaDetail')return {data:{attributes:{externalBuildState:'READY_FOR_BETA_SUBMISSION',...patch.detail}}};
  if(p==='appStoreVersions/live/build'||p==='appStoreVersions/held/build')return {data:patch.attached?candidate:old};
  throw Error('Unexpected ASC GET '+p);
 }
 return {get,calls};
}
const postEnv={...env,SIGNED_MARKETING_VERSION:'1.0.11',SIGNED_BUILD_NUMBER:'16141'};
test('ASC owner preflight and post-upload checks use GET only, no audience/approval mutation',async()=>{
 const f=ascFixture();assert.equal(await verifyReviewAudience({env,get:f.get}),true);
 assert.equal(await verifyReviewAudience({env:postEnv,postUpload:true,get:f.get}),true);
 assert.ok(f.calls.every(([,method])=>method==='GET'));
 for(const patch of [
  {groups:[{id:'ext',attributes:{isInternalGroup:false,hasAccessToAllBuilds:false,publicLinkEnabled:true}}]},
  {groups:[{id:'group',attributes:{isInternalGroup:true,hasAccessToAllBuilds:true,publicLinkEnabled:true}}]},
  {testers:[{id:'other',attributes:{email:'other@example.invalid'}}]}, {links:[]}, {individuals:[{id:'any'}]},
  {old:{buildAudienceType:'APP_STORE_ELIGIBLE'}},{old:{expired:true}},{train:'1.0.10'},
  {priorDetail:{internalBuildState:'READY_FOR_BETA_TESTING'}},{candidate:{buildAudienceType:'INTERNAL_ONLY'}},
  {detail:{externalBuildState:'IN_BETA_TESTING'}},{detail:{externalBuildState:'IN_BETA_REVIEW'}},{attached:true},
  {versions:[{id:'held',attributes:{versionString:'1.0.10',appStoreState:'READY_FOR_SALE',releaseType:'MANUAL'}}]}
 ]){const q=ascFixture(patch);await assert.rejects(verifyReviewAudience({env:postEnv,postUpload:true,get:q.get}),undefined,JSON.stringify(patch));assert.ok(q.calls.every(c=>c[1]==='GET'));}
 await assert.rejects(verifyReviewAudience({env:{...postEnv,SIGNED_BUILD_NUMBER:'15741'},postUpload:true,get:ascFixture().get}));
});
test('workflow order: extra exact validation before secrets, audience before archive/upload, GET verification after processing; no main push broadening',()=>{
 const y=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 const step=name=>{const i=y.indexOf('- name: '+name);assert.ok(i>=0,name);return i;};
 assert.match(y,/push:\s*\n\s*branches: \[main\]\s*\n\s*paths:/);
 const first=step('Require exact review-only source and validation before signing'),pre=step('Verify owner-only audience for review-eligible upload before signing');
 assert.ok(first<pre&&pre<step('Guard signing configuration')&&pre<step('Restore encrypted development signing identity'));
 assert.ok(step('Recheck review-only audience immediately before upload')<step('Export signed IPA for App Store distribution'));
 assert.ok(step('Verify TestFlight processing')<step('Verify review upload did not attach or externally distribute the candidate'));
 assert.match(y,/Confirm the processed build is assigned only to the owner\s+if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs --assign/);
 assert.match(y,/Upload IPA to App Store Connect for TestFlight\s+if: env.TESTFLIGHT_INTERNAL != 'true' && env.REVIEW_CANDIDATE != 'true'/);
 assert.match(y,/without a review submission/);
 assert.doesNotMatch(y,/appStoreVersionReleaseRequests|reviewSubmissions|betaAppReviewSubmissions/);
});
