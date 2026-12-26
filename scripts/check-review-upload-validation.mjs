// Review upload lane: exact source, prior owner internal build, latest exact CI. No signing or Apple access.
export const REVIEW_UPLOAD_BRANCH="dev/rikuto2-card-rarity-review-upload-20261226";
export const OWNER_INTERNAL_BRANCH="dev/rikuto2-card-rarity-internal-20261226";
export const REVIEW_VERSION="1.0.11";
export const REQUIRED={
  "release": [
    "Build offline iPhone web bundle",
    "Complete release regression suite",
    "Native identity and safety gates"
  ],
  "browser": [
    "Build offline iPhone web bundle",
    "Browser harness",
    "Prepare Japanese font for actual screenshot labels",
    "Actual home and collection duplicate controls with owner-safe detail training",
    "Home recent acquisitions and account isolation",
    "Pre-draw odds disclosure in actual cabinet",
    "Rarity art in real battle screen and LR assist",
    "Actual compact battle preparation A/B and controls at three resolutions",
    "Actual 2D battle art motion and cut-in at three resolutions",
    "Actual owner-safe card battle and contact integrity",
    "Actual 2D battle and read-only training request no WebGL",
    "Real preparation soundtrack and exclusive audio transitions",
    "Approved boss soundtrack decode and lifecycle",
    "Approved KO narration decode and actual 2D combat lifecycle",
    "Actual close duel recording with real 3-second pressure",
    "Existing battle mobile smoke (320,390,428)",
    "Existing wallet isolation and balances",
    "Actual gacha role on local and server confirmed results",
    "Existing gacha mobile and mechanical control regressions",
    "Actual SSR and LR role with approved gacha audio recording"
  ]
};
export const ALLOWED_GUARD_FILES=[
  ".github/workflows/ios-signed-archive.yml",
  "scripts/restore-ios-signing.mjs",
  "scripts/check-review-upload-validation.mjs",
  "scripts/check-review-upload-audience.mjs",
  "tests/review-upload-signing-gate.test.mjs",
  "tests/ios-sandbox-refund-harness.test.mjs"
];
const shaOK=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s);
const buildOK=s=>typeof s==='string'&&/^[1-9]\d*$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)<2147483648;
export function reviewModeAllowed(env=process.env){
 return env.GITHUB_REF==='refs/heads/'+REVIEW_UPLOAD_BRANCH&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&
  env.REVIEW_CANDIDATE==='true'&&env.REQUESTED_CANDIDATE_VERSION===REVIEW_VERSION&&
  env.TESTFLIGHT_INTERNAL==='false'&&env.NET_RECEIPT_INTERNAL==='false'&&env.SANDBOX_REFUND_INTERNAL==='false'&&
  shaOK(env.REVIEW_OWNER_SHA)&&buildOK(env.REVIEW_OWNER_BUILD);
}
const validRun=(r,sha,branch,workflow,name)=>r?.head_sha===sha&&r.head_branch===branch&&r.path==='.github/workflows/'+workflow&&r.name===name&&
 Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.run_attempt)&&r.run_attempt>=1&&Number.isFinite(Date.parse(r.created_at));
const hasStep=(job,name)=>job.steps?.filter(s=>s.name===name&&s.status==='completed'&&s.conclusion==='success').length===1&&job.steps.filter(s=>s.name===name).length===1;
const validJob=(job,run,sha)=>job?.run_id===run.id&&job.head_sha===sha&&job.run_attempt===run.run_attempt&&job.status==='completed'&&job.conclusion==='success'&&Array.isArray(job.steps);
async function runs(github,repo,workflow,branch,sha){
 const {data}=await github.rest.actions.listWorkflowRuns({...repo,workflow_id:workflow,branch,head_sha:sha,per_page:100});
 if(!Array.isArray(data?.workflow_runs)||!data.workflow_runs.length||data.total_count!==data.workflow_runs.length)throw Error('Incomplete exact workflow history.');
 return data.workflow_runs;
}
async function jobs(github,repo,run){
 const {data}=await github.rest.actions.listJobsForWorkflowRun({...repo,run_id:run.id,filter:'latest',per_page:100});
 if(!Array.isArray(data?.jobs)||!data.jobs.length||data.total_count!==data.jobs.length)throw Error('Incomplete exact workflow jobs.');
 return data.jobs;
}
export async function verifyReviewUploadValidation({github,context,env=process.env,checkoutSha}){
 const {sha,repo}=context;
 if(!reviewModeAllowed(env)||context.ref!=='refs/heads/'+REVIEW_UPLOAD_BRANCH||context.eventName!=='workflow_dispatch'||!shaOK(sha)||checkoutSha!==sha)
  throw Error('Review-only signing identity or mode not verified.');
 const ownerSha=env.REVIEW_OWNER_SHA;
 // User confirms their actual iPhone build separately; this proof only binds the operator's input to a signed owner-only source.
 const ownerRuns=await runs(github,repo,'ios-signed-archive.yml',OWNER_INTERNAL_BRANCH,ownerSha);
 const ownerMatch=ownerRuns.filter(r=>{
  if(!validRun(r,ownerSha,OWNER_INTERNAL_BRANCH,'ios-signed-archive.yml','iOS signed archive (manual)')||r.event!=='workflow_dispatch')throw Error('Unexpected owner signing run identity.');
  return Number.isSafeInteger(r.run_number)&&r.run_number>=1&&r.run_attempt<100&&String(140+r.run_number*100+r.run_attempt)===env.REVIEW_OWNER_BUILD&&r.status==='completed'&&r.conclusion==='success';
 });
 if(ownerMatch.length!==1)throw Error('Exact prior owner-only signed build proof unavailable.');
 const ownerJobs=await jobs(github,repo,ownerMatch[0]);
 const ownerJob=ownerJobs.length===1&&ownerJobs[0];
 if(!ownerJob||ownerJob.name!=='signed-archive'||!validJob(ownerJob,ownerMatch[0],ownerSha)||
 !['Require exact card rarity release and browser validation before signing','Verify the owner-only internal audience before signing','Verify TestFlight processing','Confirm the processed build is assigned only to the owner'].every(n=>hasStep(ownerJob,n)))
  throw Error('Prior owner-only signing and assignment proof incomplete.');
 // The upload lane may change only signing gates/tests compared with the exact owner-tested product.
 const {data:diff}=await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:ownerSha+'...'+sha,per_page:100});
 if(!diff||diff.status!=='ahead'||diff.merge_base_commit?.sha!==ownerSha||diff.behind_by!==0||
 !Number.isSafeInteger(diff.ahead_by)||diff.ahead_by<1||diff.ahead_by>20||diff.total_commits!==diff.ahead_by||
 !Array.isArray(diff.commits)||diff.commits.length!==diff.total_commits||!Array.isArray(diff.files)||!diff.files.length||
 diff.files.length>ALLOWED_GUARD_FILES.length||new Set(diff.files.map(f=>f.filename)).size!==diff.files.length||
 diff.files.some(f=>!ALLOWED_GUARD_FILES.includes(f.filename)||!['added','modified'].includes(f.status)))
  throw Error('Review source differs from owner-tested product beyond allowed signing gates/tests.');
 const validationRuns=await runs(github,repo,'card-rarity-prototype.yml',REVIEW_UPLOAD_BRANCH,sha);
 if(validationRuns.some(r=>!validRun(r,sha,REVIEW_UPLOAD_BRANCH,'card-rarity-prototype.yml','Card rarity prototype validation')||!['push','workflow_dispatch'].includes(r.event)))
  throw Error('Unexpected review validation identity.');
 const latest=[...validationRuns].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id-a.id)[0];
 if(latest.status!=='completed'||latest.conclusion!=='success')throw Error('Latest exact review validation has not passed.');
 const actualJobs=await jobs(github,repo,latest);
 if(actualJobs.length!==Object.keys(REQUIRED).length||new Set(actualJobs.map(j=>j.name)).size!==actualJobs.length)throw Error('Missing exact review validation jobs.');
 for(const job of actualJobs){
  if(!Object.hasOwn(REQUIRED,job.name)||!validJob(job,latest,sha)||!REQUIRED[job.name].every(name=>hasStep(job,name)))
   throw Error('Required exact review validation job or step did not pass.');
 }
 return {runId:latest.id,ownerRunId:ownerMatch[0].id,sha,ownerSha};
}
