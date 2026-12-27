// Fail closed before a private TestFlight upload. No signing or Apple access.
export const CARD_RARITY_INTERNAL_BRANCH='dev/rikuto2-card-rarity-internal-20261226';
export const CARD_RARITY_VALIDATION_WORKFLOW='card-rarity-prototype.yml';
const RUN_NAME='Card rarity prototype validation';
const REQUIRED={
 release:['Build offline iPhone web bundle','Complete release regression suite','Native identity and safety gates'],
 browser:['Build offline iPhone web bundle','Rarity art in real battle screen and LR assist',
 'Actual owner-safe card battle and contact integrity','Approved boss soundtrack decode and lifecycle',
 'Actual close duel recording with real 3-second pressure','Existing battle mobile smoke (320,390,428)',
 'Existing wallet isolation and balances','Actual gacha role on local and server confirmed results',
 'Existing gacha mobile and mechanical control regressions','Actual SSR and LR role with approved gacha audio recording',
 'Actual Guitar × EDM V4 and card BGM lifecycle at three resolutions'],
 'card-front':['All 400 approved card faces, exact artwork, mobile zoom and settled duplicates']
};
const exactMode=env=>env.TESTFLIGHT_INTERNAL==='true'&&env.REVIEW_CANDIDATE==='false'&&
 env.NET_RECEIPT_INTERNAL==='false'&&env.SANDBOX_REFUND_INTERNAL==='false'&&env.REQUESTED_CANDIDATE_VERSION==='';
export async function verifyCardRarityValidation({github,context,env=process.env,checkoutSha}){
 const branch=CARD_RARITY_INTERNAL_BRANCH,workflow=CARD_RARITY_VALIDATION_WORKFLOW,sha=context.sha;
 if(context.ref!=='refs/heads/'+branch||context.eventName!=='workflow_dispatch'||!/^[0-9a-f]{40}$/.test(sha)||
    checkoutSha!==sha||!exactMode(env))throw Error('Card rarity internal signing identity or mode not verified.');
 const {data}=await github.rest.actions.listWorkflowRuns({...context.repo,workflow_id:workflow,branch,head_sha:sha,per_page:100});
 const runs=data?.workflow_runs;
 if(!Array.isArray(runs)||!runs.length||data.total_count!==runs.length)throw Error('Complete exact card rarity validation history unavailable.');
 if(runs.some(run=>run.head_sha!==sha||run.head_branch!==branch||run.name!==RUN_NAME||
   run.path!=='.github/workflows/'+workflow||!['push','workflow_dispatch'].includes(run.event)||
   !Number.isSafeInteger(run.id)||run.id<=0||!Number.isSafeInteger(run.run_attempt)||run.run_attempt<1||
   !Number.isFinite(Date.parse(run.created_at))))throw Error('Unexpected exact card rarity validation identity.');
 const latest=[...runs].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id-a.id)[0];
 if(latest.status!=='completed'||latest.conclusion!=='success')throw Error('Latest exact card rarity validation must succeed before signing.');
 const {data:jobResult}=await github.rest.actions.listJobsForWorkflowRun({...context.repo,run_id:latest.id,filter:'latest',per_page:100});
 const jobs=jobResult?.jobs;
 if(!Array.isArray(jobs)||jobResult.total_count!==jobs.length||jobs.length!==Object.keys(REQUIRED).length||
    new Set(jobs.map(j=>j.name)).size!==jobs.length)throw Error('Complete exact card rarity validation jobs unavailable.');
 for(const job of jobs){
  if(!Object.prototype.hasOwnProperty.call(REQUIRED,job.name)||job.run_id!==latest.id||job.head_sha!==sha||
    job.run_attempt!==latest.run_attempt||job.status!=='completed'||job.conclusion!=='success'||!Array.isArray(job.steps))
   throw Error('Unexpected or unsuccessful exact card rarity validation job.');
  for(const name of REQUIRED[job.name]){
    const steps=job.steps.filter(s=>s.name===name);
    if(steps.length!==1||steps[0].status!=='completed'||steps[0].conclusion!=='success')
      throw Error('Required card rarity validation step did not pass: '+name);
  }
 }
 return {runId:latest.id,sha};
}
