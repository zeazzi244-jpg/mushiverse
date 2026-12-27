// Dedicated App Store-eligible upload-only lane. This gate does not assert
// physical device behavior: the operator must first confirm the owner's
// actual test of the specified internal-only build before setting that input.
import {assignBuildNumber,validateMarketingVersion} from './set-signed-build-number.mjs';
export const REVIEW_CANDIDATE_BRANCH='dev/rikuto2-card-rarity-review-candidate-guard-20261227';
export const REVIEW_INTERNAL_BRANCH='dev/rikuto2-card-rarity-internal-20261226';
export const REVIEW_MARKETING_VERSION='1.0.12';
const WORKFLOW='card-rarity-prototype.yml',SIGNED='ios-signed-archive.yml';
const SHA=/^[0-9a-f]{40}$/;
const BUILD=/^[1-9][0-9]{0,9}$/;
const REVIEW_CHANGES=Object.freeze([
 '.github/workflows/ios-signed-archive.yml',
 'scripts/check-review-candidate-guard.mjs',
 'scripts/check-review-candidate-asc.mjs',
 'scripts/restore-ios-signing.mjs',
 'tests/review-candidate-upload-guard.test.mjs',
 'tests/ios-sandbox-refund-harness.test.mjs'
].sort());
const REQUIRED={
 release:['Build offline iPhone web bundle','Complete release regression suite','Native identity and safety gates'],
 browser:['Build offline iPhone web bundle','Pre-draw odds disclosure in actual cabinet',
 'Rarity art in real battle screen and LR assist','Actual owner-safe card battle and contact integrity',
 'Real preparation soundtrack and exclusive audio transitions','Approved boss soundtrack decode and lifecycle',
 'Actual close duel recording with real 3-second pressure','Existing battle mobile smoke (320,390,428)',
 'Existing wallet isolation and balances','Actual distinct single and ten capsule presentation',
 'Actual gacha role on local and server confirmed results','Existing gacha mobile and mechanical control regressions',
 'Actual SSR and LR role with approved gacha audio recording',
 'Actual Guitar × EDM V4 and card BGM lifecycle at three resolutions',
 'Actual initial partner signup tutorial, owner isolation and resume',
 'Actual settled capsule cinematic effect and motion fallback'],
 'card-front':['All 400 approved card faces, exact artwork, mobile zoom and settled duplicates']
};
export function reviewCandidateMode(env=process.env,{requireGuard=false}={}){
 return env.GITHUB_REF==='refs/heads/'+REVIEW_CANDIDATE_BRANCH&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&
  SHA.test(env.GITHUB_SHA??'')&&env.REVIEW_CANDIDATE==='true'&&env.TESTFLIGHT_INTERNAL==='false'&&
  env.NET_RECEIPT_INTERNAL==='false'&&env.SANDBOX_REFUND_INTERNAL==='false'&&
  env.REQUESTED_CANDIDATE_VERSION===REVIEW_MARKETING_VERSION&&env.OWNER_DEVICE_VERIFIED==='true'&&
  SHA.test(env.VERIFIED_INTERNAL_SHA??'')&&env.VERIFIED_INTERNAL_SHA!==env.GITHUB_SHA&&
  BUILD.test(env.VERIFIED_INTERNAL_BUILD??'')&&
  (!requireGuard||env.REVIEW_CANDIDATE_GUARD_SHA===env.GITHUB_SHA);
}
async function latestExactRun({github,repo,workflow,branch,sha,name,events}){
 const {data}=await github.rest.actions.listWorkflowRuns({...repo,workflow_id:workflow,branch,head_sha:sha,per_page:100});
 const rows=data?.workflow_runs;
 if(!Array.isArray(rows)||!rows.length||data.total_count!==rows.length)
  throw Error('Complete exact workflow history unavailable.');
 if(rows.some(run=>run.head_sha!==sha||run.head_branch!==branch||run.name!==name||
  run.path!=='.github/workflows/'+workflow||!events.includes(run.event)||
  !Number.isSafeInteger(run.id)||run.id<=0||!Number.isSafeInteger(run.run_number)||run.run_number<1||
  !Number.isSafeInteger(run.run_attempt)||run.run_attempt<1||!Number.isFinite(Date.parse(run.created_at))))
  throw Error('Unexpected exact workflow identity.');
 const latest=[...rows].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id-a.id)[0];
 if(latest.status!=='completed'||latest.conclusion!=='success')
  throw Error('Latest exact workflow must succeed.');
 return latest;
}
async function jobsFor(github,repo,run,sha,expected){
 const {data}=await github.rest.actions.listJobsForWorkflowRun({...repo,run_id:run.id,filter:'latest',per_page:100});
 const jobs=data?.jobs;
 if(!Array.isArray(jobs)||data.total_count!==jobs.length||jobs.length!==expected.length||
  new Set(jobs.map(j=>j.name)).size!==jobs.length||
  jobs.some(j=>!expected.includes(j.name)||j.run_id!==run.id||j.run_attempt!==run.run_attempt||j.head_sha!==sha||
   j.status!=='completed'||j.conclusion!=='success'||!Array.isArray(j.steps)))
  throw Error('Complete successful exact workflow jobs unavailable.');
 return jobs;
}
function requireStep(job,name,conclusion='success'){
 const matches=job.steps.filter(s=>s.name===name);
 if(matches.length!==1||matches[0].status!=='completed'||matches[0].conclusion!==conclusion)
  throw Error('Required workflow step did not pass: '+name);
}
async function verifyOnlyReviewChanges(github,repo,base,head){
 const {data}=await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:base+'...'+head,per_page:100});
 if(data?.status!=='ahead'||data.behind_by!==0||data.merge_base_commit?.sha!==base||
  !Number.isSafeInteger(data.ahead_by)||data.ahead_by<1||data.ahead_by>20||
  !Array.isArray(data.commits)||data.commits.length!==data.ahead_by||data.commits.at(-1)?.sha!==head||
  !Array.isArray(data.files)||data.files.length!==REVIEW_CHANGES.length||
  data.files.some(f=>!['added','modified'].includes(f.status)||f.previous_filename)||
  JSON.stringify(data.files.map(f=>f.filename).sort())!==JSON.stringify(REVIEW_CHANGES))
  throw Error('Review candidate differs from the confirmed internal product.');
}
export async function verifyReviewCandidate({github,context,env=process.env,checkoutSha,project}){
 const {repo,sha}=context;
 if(repo?.owner!=='zeazzi244-jpg'||repo?.repo!=='mushiverse'||context.ref!==env.GITHUB_REF||
  context.eventName!==env.GITHUB_EVENT_NAME||sha!==env.GITHUB_SHA||checkoutSha!==sha||!reviewCandidateMode(env))
  throw Error('Dedicated manual review-only identity or owner confirmation input missing.');
 const version=validateMarketingVersion(project,env.REQUESTED_CANDIDATE_VERSION,true);
 for(const [branch,expected] of [[REVIEW_INTERNAL_BRANCH,env.VERIFIED_INTERNAL_SHA],[REVIEW_CANDIDATE_BRANCH,sha]]){
  const {data}=await github.rest.git.getRef({...repo,ref:'heads/'+branch});
  if(data?.object?.type!=='commit'||data.object.sha!==expected)throw Error('Verified branch head changed.');
 }
 await verifyOnlyReviewChanges(github,repo,env.VERIFIED_INTERNAL_SHA,sha);
 const ci=await latestExactRun({github,repo,workflow:WORKFLOW,branch:REVIEW_CANDIDATE_BRANCH,sha,
  name:'Card rarity prototype validation',events:['push','workflow_dispatch']});
 const jobs=await jobsFor(github,repo,ci,sha,Object.keys(REQUIRED));
 for(const job of jobs){
  for(const name of REQUIRED[job.name])requireStep(job,name);
  // New tests added to the final stability validation must pass as well;
  // a nominal success with a skipped test is not sufficient for review.
  if(job.steps.some(s=>s.status!=='completed'||s.conclusion!=='success'))
   throw Error('Every exact review validation step must pass.');
 }
 const internal=await latestExactRun({github,repo,workflow:SIGNED,branch:REVIEW_INTERNAL_BRANCH,
  sha:env.VERIFIED_INTERNAL_SHA,name:'iOS signed archive (manual)',events:['workflow_dispatch']});
 const build=String(assignBuildNumber(project,internal.run_number,internal.run_attempt).build);
 if(build!==env.VERIFIED_INTERNAL_BUILD)throw Error('Confirmed internal build number does not match signed run.');
 const [signedJob]=await jobsFor(github,repo,internal,env.VERIFIED_INTERNAL_SHA,['signed-archive']);
 for(const name of ['Require exact card rarity release and browser validation before signing',
  'Verify the owner-only internal audience before signing','Archive signed iPhone app',
  'Recheck internal distribution immediately before upload','Export signed IPA for App Store distribution',
  'Verify TestFlight processing','Confirm the processed build is assigned only to the owner'])requireStep(signedJob,name);
 requireStep(signedJob,'Save signed IPA (restricted access recommended)','skipped');
 requireStep(signedJob,'Upload IPA to App Store Connect for TestFlight','skipped');
 return {sha,ciRunId:ci.id,internalRunId:internal.id,internalBuild:build,version};
}
