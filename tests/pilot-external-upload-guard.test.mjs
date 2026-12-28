import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pilotExternalMode,verifyPilotExternal,PILOT_EXTERNAL_BRANCH as branch,PILOT_INTERNAL_BRANCH as internalBranch} from '../scripts/check-pilot-external-guard.mjs';
import {verifyPilotExternalASC} from '../scripts/check-pilot-external-asc.mjs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
const base='ee41a668380603b2280aea65f49a99a4ba43bad4',head='b'.repeat(40),ref='refs/heads/'+branch;
const repo={owner:'zeazzi244-jpg',repo:'mushiverse'};
const project=readFileSync('ios/App/App.xcodeproj/project.pbxproj','utf8');
const env={GITHUB_REF:ref,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:head,
 PILOT_EXTERNAL_UPLOAD:'true',REVIEW_CANDIDATE:'true',TESTFLIGHT_INTERNAL:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',
 REQUESTED_CANDIDATE_VERSION:'1.0.12',OWNER_DEVICE_VERIFIED:'true',VERIFIED_INTERNAL_SHA:base,VERIFIED_INTERNAL_BUILD:'17241'};
const ctx={repo,sha:head,ref,eventName:'workflow_dispatch'};
const ci={id:42,run_attempt:1,run_number:99,name:'Card rarity prototype validation',head_sha:head,head_branch:branch,event:'push',
 path:'.github/workflows/card-rarity-prototype.yml',status:'completed',conclusion:'success',created_at:'2026-12-26T03:00:00Z'};
const pilot={...ci,id:45,name:'Online private pilot isolated',path:'.github/workflows/online-private-pilot-isolated.yml'};
const internalCI={...ci,id:46,head_sha:base,head_branch:internalBranch};
const signed={id:43,run_attempt:1,run_number:171,name:'iOS signed archive (manual)',head_sha:base,head_branch:internalBranch,event:'workflow_dispatch',
 path:'.github/workflows/ios-signed-archive.yml',status:'completed',conclusion:'success',created_at:'2026-12-26T02:00:00Z'};
const names={
 release:['Build offline iPhone web bundle','Complete release regression suite','Native identity and safety gates'],
 browser:['Build offline iPhone web bundle','Pre-draw odds disclosure in actual cabinet','Rarity art in real battle screen and LR assist',
 'Actual owner-safe card battle and contact integrity','Real preparation soundtrack and exclusive audio transitions',
 'Approved boss soundtrack decode and lifecycle','Actual close duel recording with real 3-second pressure','Existing battle mobile smoke (320,390,428)',
 'Existing wallet isolation and balances','Actual distinct single and ten capsule presentation','Actual gacha role on local and server confirmed results',
 'Existing gacha mobile and mechanical control regressions','Actual SSR and LR role with approved gacha audio recording',
 'Actual Guitar × EDM V4 and card BGM lifecycle at three resolutions','Actual initial partner signup tutorial, owner isolation and resume',
 'Actual settled capsule cinematic effect and motion fallback','A new final stability test'],
 'card-front':['All 400 approved card faces, exact artwork, mobile zoom and settled duplicates']
};
const job=(name,run,steps)=>({name,run_id:run.id,run_attempt:run.run_attempt,head_sha:run.head_sha,status:'completed',conclusion:'success',
 steps:steps.map(s=>({name:s,status:'completed',conclusion:'success'}))});
const ciJobs=(run=ci)=>Object.entries(names).map(([name,steps])=>job(name,run,steps));
const pilotJobs=()=>['private','ranked','social','pilot'].map(m=>job('off-and-matrix ('+m+')',pilot,['Build actual mobile app','Actual production-shaped schema in disposable PG only','Restore caller grants in disposable fixture ONLY','Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests']));
const signedJobs=()=>{const j=job('signed-archive',signed,['Require exact card rarity release and browser validation before signing',
 'Verify the owner-only internal audience before signing','Archive signed iPhone app','Recheck internal distribution immediately before upload',
 'Export signed IPA for App Store distribution','Verify TestFlight processing','Confirm the processed build is assigned only to the owner']);
 j.steps.push(...['Save signed IPA (restricted access recommended)','Upload IPA to App Store Connect for TestFlight'].map(name=>({name,status:'completed',conclusion:'skipped'})));
 return [j];};
const allowed=['.github/workflows/ios-signed-archive.yml','scripts/check-pilot-external-guard.mjs','scripts/check-pilot-external-asc.mjs','.github/workflows/online-private-pilot-isolated.yml','docs/ONLINE_PILOT_EXTERNAL_BETA_REVIEW.md',
 'scripts/restore-ios-signing.mjs','tests/pilot-external-upload-guard.test.mjs','tests/ios-sandbox-refund-harness.test.mjs'];
const compare={status:'ahead',behind_by:0,ahead_by:1,merge_base_commit:{sha:base},commits:[{sha:head}],
 files:allowed.map(filename=>({filename,status:filename.includes('review-candidate-')?'added':'modified'}))};
function fixture(options={}){
 const calls=[];
 const github={rest:{git:{async getRef(args){calls.push(['ref',args]);return {data:{object:{type:'commit',
  sha:args.ref.includes(internalBranch)?(options.internalTip??base):(options.reviewTip??head)}}};}},
 repos:{async compareCommitsWithBasehead(args){calls.push(['diff',args]);return {data:options.compare??compare};}},
 actions:{
  async listWorkflowRuns(args){calls.push(['runs',args]);const rows=args.workflow_id==='card-rarity-prototype.yml'?
   (args.branch===internalBranch?(options.internalCIRuns??[internalCI]):(options.ciRuns??[ci])):args.workflow_id==='online-private-pilot-isolated.yml'?(options.pilotRuns??[pilot]):(options.signedRuns??[signed]);return {data:{workflow_runs:rows,total_count:options.totalRuns??rows.length}};},
  async listJobsForWorkflowRun(args){calls.push(['jobs',args]);const rows=args.run_id===ci.id?
   (options.ciJobs??ciJobs()):args.run_id===pilot.id?(options.pilotJobs??pilotJobs()):args.run_id===internalCI.id?(options.internalCIJobs??ciJobs(internalCI)):(options.signedJobs??signedJobs());return {data:{jobs:rows,total_count:options.totalJobs??rows.length}};}
 }}};
 return {calls,verify:()=>verifyPilotExternal({github,context:options.ctx??ctx,env:options.env??env,
  checkoutSha:options.checkoutSha??head,project:options.project??project})};
}
test('only exact manual review branch and owner confirmation inputs are eligible; keychain requires emitted guard proof',()=>{
 assert.equal(pilotExternalMode(env),true);
 assert.equal(signingRefAllowed(env),false);
 assert.equal(signingRefAllowed({...env,PILOT_EXTERNAL_GUARD_SHA:head}),true);
 for(const patch of [{GITHUB_REF:ref+'-other'},{GITHUB_EVENT_NAME:'push'},{GITHUB_SHA:'bad'},{OWNER_DEVICE_VERIFIED:'false'},
  {PILOT_EXTERNAL_UPLOAD:'false'},{REVIEW_CANDIDATE:'false'},{TESTFLIGHT_INTERNAL:'true'},{NET_RECEIPT_INTERNAL:'true'},{SANDBOX_REFUND_INTERNAL:'true'},
  {REQUESTED_CANDIDATE_VERSION:'1.0.10'},{VERIFIED_INTERNAL_SHA:head},{VERIFIED_INTERNAL_BUILD:'0'},
  {VERIFIED_INTERNAL_BUILD:'bad'},{PILOT_EXTERNAL_GUARD_SHA:base}]){
  assert.equal(signingRefAllowed({...env,PILOT_EXTERNAL_GUARD_SHA:head,...patch}),false,JSON.stringify(patch));
 }
 assert.equal(signingRefAllowed({GITHUB_REF:'refs/heads/main'}),true);
});
test('requires current branch heads, exact product ancestry, full CI and matching successful owner-only archive build',async()=>{
 const f=fixture();
 assert.deepEqual(await f.verify(),{sha:head,ciRunId:42,pilotRunId:45,internalCIRunId:46,internalRunId:43,internalBuild:'17241',version:'1.0.12'});
 assert.deepEqual(f.calls.map(([call])=>call),['ref','ref','diff','runs','jobs','runs','jobs','runs','runs','jobs','jobs']);
 assert.deepEqual(f.calls[2][1],{...repo,basehead:base+'...'+head,per_page:100});
 assert.deepEqual(f.calls[3][1],{...repo,workflow_id:'card-rarity-prototype.yml',branch,head_sha:head,per_page:100});
 assert.deepEqual(f.calls[7][1],{...repo,workflow_id:'ios-signed-archive.yml',branch:internalBranch,head_sha:base,per_page:100});
 for(const opt of [{env:{...env,OWNER_DEVICE_VERIFIED:'false'}},{env:{...env,VERIFIED_INTERNAL_BUILD:'17242'}},
  {ctx:{...ctx,eventName:'push'}},{ctx:{...ctx,repo:{owner:'other',repo:'mushiverse'}}},{checkoutSha:base},
  {internalTip:head},{reviewTip:base},{project:project.replaceAll('MARKETING_VERSION = 1.0.12','MARKETING_VERSION = 1.0.10')},
  {compare:{...compare,behind_by:1}},{compare:{...compare,merge_base_commit:{sha:head}}},{compare:{...compare,commits:[]}},
  {compare:{...compare,files:[...compare.files.slice(1),{filename:'index.html',status:'modified'}]}},
  {compare:{...compare,files:compare.files.map((f,i)=>i===0?{...f,status:'renamed',previous_filename:'other'}:f)}},
  {ciRuns:[]},{totalRuns:101},{ciRuns:[{...ci,head_sha:base}]},{ciRuns:[{...ci,head_branch:'main'}]},
  {ciRuns:[ci,{...ci,id:44,created_at:'2026-12-26T04:00:00Z',status:'queued',conclusion:null}]},
  {ciJobs:ciJobs().slice(0,1)},{ciJobs:ciJobs().map(j=>({...j,head_sha:base}))},{ciJobs:ciJobs().map(j=>({...j,run_attempt:2}))},
  {ciJobs:ciJobs().map(j=>({...j,steps:j.steps.map(s=>s.name==='A new final stability test'?{...s,conclusion:'skipped'}:s)}))},
  {pilotRuns:[]},{pilotJobs:pilotJobs().slice(0,3)},{internalCIRuns:[]},{internalCIJobs:ciJobs(internalCI).slice(0,2)},{signedRuns:[{...signed,event:'push'}]},{signedRuns:[{...signed,run_attempt:2}]},{signedRuns:[{...signed,status:'in_progress'}]},
  {signedJobs:signedJobs().map(j=>({...j,steps:j.steps.filter(s=>!s.name.includes('assigned only to the owner'))}))},
  {signedJobs:signedJobs().map(j=>({...j,steps:j.steps.map(s=>s.name==='Upload IPA to App Store Connect for TestFlight'?{...s,conclusion:'success'}:s)}))}])
  await assert.rejects(fixture(opt).verify(),undefined,JSON.stringify(opt));
});
function appleFixture(options={}){
 const calls=[],data=(id,attributes)=>({id,attributes}),owner=data('account-holder',{username:'owner@example.invalid',roles:['ACCOUNT_HOLDER']});
 const group=data('private-group',{isInternalGroup:true,hasAccessToAllBuilds:true,publicLinkEnabled:false,...options.group});
 const internal=data('internal-build',{version:'17241',processingState:'VALID',buildAudienceType:'INTERNAL_ONLY',expired:false,...options.internal});
 const candidate=data('candidate-build',{version:'17341',processingState:'VALID',buildAudienceType:'APP_STORE_ELIGIBLE',expired:false,...options.candidate});
 const groups=options.groups??[group];
 const target=options.target?data('version-target',{platform:'IOS',versionString:'1.0.12',appVersionState:'PREPARE_FOR_SUBMISSION',releaseType:'MANUAL',...options.target}):null;
 const rows=[data('version-public',{platform:'IOS',versionString:'1.0.9',appVersionState:'READY_FOR_DISTRIBUTION'}),
  data('version-approved',{platform:'IOS',versionString:'1.0.10',appVersionState:'PENDING_DEVELOPER_RELEASE',releaseType:'MANUAL'}),...(target?[target]:[])];
 const list=data=>({data});
 const get=async(path,method)=>{
  calls.push([path,method]);assert.equal(method,'GET');
  const u=new URL('https://fixture.invalid/'+path),p=u.pathname.slice(1),v=u.searchParams.get('filter[version]');
  if(options.failPath===p)throw Error('Apple GET fixture HTTP 403');
  if(p==='apps')return list([data('6826061606',{bundleId:'com.rikuto.mushiverse'})]);
  if(p==='users')return list(options.holders??[owner]);
  if(p==='apps/6826061606/betaGroups')return list(groups);
  if(p==='betaGroups/private-group/betaTesters')return list(options.members??[data('tester',{email:'owner@example.invalid',inviteType:'EMAIL'})]);
  if(p==='builds')return list(v==='17241'?[internal]:v==='17341'?[candidate]:[]);
  if(p==='builds/internal-build/preReleaseVersion'||p==='builds/candidate-build/preReleaseVersion')
   return {data:data('prerelease',{version:options.marketing??'1.0.12',platform:'IOS'})};
  if(p==='builds/internal-build/buildBetaDetail')return {data:data('beta-detail',{internalBuildState:'IN_BETA_TESTING',externalBuildState:'NOT_APPLICABLE',...options.beta})};
  if(p==='builds/internal-build/relationships/individualTesters'||p==='builds/candidate-build/relationships/individualTesters')
   return list(options.individuals??[]);
  if(p==='betaGroups/private-group/builds')return list(options.unassigned?[]:[internal,candidate]);
  if(p==='apps/6826061606/appStoreVersions')return list(rows);
  if(p==='appStoreVersions/version-target/relationships/build')return {data:options.targetBuild??null};
  if(p==='appStoreVersions/version-public/relationships/build'||p==='appStoreVersions/version-approved/relationships/build')return {data:options.existingAttachment??null};
  if(p==='builds/candidate-build/relationships/betaAppReviewSubmission')return {data:options.betaSubmitted??null};
  if(p==='builds/candidate-build/relationships/appStoreVersion'){
   if(options.missingRelationship)throw Error('Apple GET fixture HTTP 404');
   return {data:options.attached??null};
  }
  throw Error('Unexpected fixture endpoint: '+p);
 };
 const hash=createHash('sha256').update(JSON.stringify(rows.map(v=>[v.id,v.attributes.versionString,null]).sort((a,b)=>a[0].localeCompare(b[0])))).digest('hex');
 const modeEnv={...env,PILOT_EXTERNAL_GUARD_SHA:head,SIGNED_BUILD_NUMBER:'17341',PILOT_ASC_ATTACHMENTS_SHA:hash,...options.env};
 return {hash,calls,verify:mode=>verifyPilotExternalASC({env:modeEnv,mode,get})};
}
test('Apple checks are GET-only and keep the confirmed owner-only internal build distinct from eligible candidate',async()=>{
 const f=appleFixture();
 assert.deepEqual(await f.verify('pre'),{mode:'pre',attachmentHash:f.hash,olderApprovedUnreleased:true,ownerOnly:true,reviewedBuildAttached:false});
 assert.equal(f.calls.some(([p])=>p.includes('17341')||p.includes('candidate-build')),false);
 assert.deepEqual(await f.verify('post'),{mode:'post',attachmentHash:f.hash,olderApprovedUnreleased:true,ownerOnly:true,reviewedBuildAttached:false,buildAudience:'APP_STORE_ELIGIBLE'});
 assert.ok(f.calls.every(([,method])=>method==='GET'));
 assert.equal(f.calls.some(([p])=>/reviewSubmissions|appStoreVersionReleaseRequests/.test(p)),false);
 await appleFixture({target:{}}).verify('post');
 await appleFixture({missingRelationship:true}).verify('post');
});
test('Apple preflight fails closed for external or individual access, stale internal build, changed draft or missing proof',async()=>{
 for(const opt of [{env:{OWNER_DEVICE_VERIFIED:'false'}},{env:{PILOT_EXTERNAL_GUARD_SHA:'wrong'}},
  {group:{isInternalGroup:false}},{group:{publicLinkEnabled:true}},{group:{publicLink:'https://external.invalid'}},
  {group:{hasAccessToAllBuilds:undefined}},{members:[]},{members:[{id:'extra',attributes:{email:'other@example.invalid'}}]},
  {holders:[]},{individuals:[{id:'external-tester'}]},{unassigned:true},{internal:{expired:true}},
  {internal:{buildAudienceType:'APP_STORE_ELIGIBLE'}},{internal:{processingState:'PROCESSING'}},{marketing:'1.0.10'},
  {beta:{externalBuildState:'IN_BETA_TESTING'}},{target:{appVersionState:'WAITING_FOR_REVIEW'}},
  {target:{releaseType:'AFTER_APPROVAL'}},{target:{},targetBuild:{id:'old-build'}},{failPath:'users'}])
  await assert.rejects(appleFixture(opt).verify('pre'),undefined,JSON.stringify(opt));
});
test('Apple postflight requires exact eligible build, private audience and no review attachment',async()=>{
 for(const opt of [{env:{SIGNED_BUILD_NUMBER:'17241'}},{candidate:{buildAudienceType:'INTERNAL_ONLY'}},
  {candidate:{processingState:'INVALID'}},{candidate:{expired:true}},{attached:{id:'app-version'}},
  {target:{},missingRelationship:true},{betaSubmitted:{id:'review'}},{existingAttachment:{id:'other',type:'builds'}},{env:{PILOT_ASC_ATTACHMENTS_SHA:''}}])
  await assert.rejects(appleFixture(opt).verify('post'),undefined,JSON.stringify(opt));
});
test('workflow preserves private routes, checks review lane before secrets and again before upload, and never submits or releases',()=>{
 const y=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 const step=text=>{const i=y.indexOf('- name: '+text);assert.ok(i>=0,text);return i;};
 assert.match(y,/push:\s*\n\s*branches: \[main\]/);
 assert.match(y,/owner_device_verified:[\s\S]+?default: false/);
 const gate=step('Require exact pilot product, CI and owner-confirmed internal build before external upload');
 const applePre=step('Verify upload-only audience and preserve App Store version attachments before signing');
 const backup=step('Restore encrypted development signing identity');
 const recheck=step('Recheck exact pilot CI and owner-confirmed internal build before export');
 const appleAgain=step('Recheck upload-only audience and preserved App Store attachments before export');
 const upload=step('Export signed IPA for App Store distribution');
 const post=step('Confirm eligible pilot upload without beta review, external assignment or App Store attachment');
 assert.ok(gate<applePre&&applePre<backup&&backup<recheck&&recheck<appleAgain&&appleAgain<upload&&upload<post);
 assert.match(y,/core\.exportVariable\('PILOT_EXTERNAL_GUARD_SHA',checked\.sha\)/);
 assert.match(y,/context\.ref !== 'refs\/heads\/main'/);
 assert.match(y,/if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs --assign/);
 assert.doesNotMatch(y,/appStoreVersionReleaseRequests|reviewSubmissions|\/relationships\/appStoreVersion.*POST/);
});
