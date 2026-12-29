// Manual App Store-eligible upload only. The Account Holder confirmed 18841 except ranking,
// then explicitly chose the general lane after the automated ranking regression passed.
// Do not represent the ranking fix as physically device-tested or attach/release a version.
import {assignBuildNumber,validateMarketingVersion} from './set-signed-build-number.mjs';
export const BRANCH='dev/rikuto2-general-candidate-20261229', PRODUCT='1abd8496b51d3834928906077d593342eb59317e', OWNER='a29dcbd7b48398703a53a3dde9e3c92e5b4ab9f2', OWNER_BUILD='18841';
const REPO={owner:'zeazzi244-jpg',repo:'mushiverse'};
const PATHS=[".github/workflows/general-upload-guard.yml",".github/workflows/ios-signed-archive.yml","scripts/check-general-upload-asc.mjs","scripts/check-general-upload-guard.mjs","scripts/restore-ios-signing.mjs","tests/general-upload-guard.test.mjs"];
const RANK_PATHS=[".github/workflows/public-update-four-features-isolated.yml","index.html","tests/collection-ranking-ownership-mobile.py","tests/collector-progression.test.mjs","tests/collector-showcase.test.mjs","tests/full-catalogue-leaderboard.test.mjs"];
const JOBS=['browser','card-front','disposable-pg','home-notices','integrated-rewards','loud-sfx','referral-mobile','referral-postgres','release','unsigned-ios','welcome-mobile'];
const eq=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
export function generalMode(e=process.env,{proof=false}={}){
 return e.GITHUB_REF==='refs/heads/'+BRANCH&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&e.GENERAL_CANDIDATE==='true'&&e.REVIEW_CANDIDATE==='true'&&e.TESTFLIGHT_INTERNAL==='false'&&e.NET_RECEIPT_INTERNAL==='false'&&e.SANDBOX_REFUND_INTERNAL==='false'&&e.REQUESTED_CANDIDATE_VERSION==='1.0.12'&&(!proof||e.GENERAL_GUARD_SHA===e.GITHUB_SHA);
}
export function verifyDiff(d,base,head,paths){
 if(d.status!=='ahead'||d.behind_by!==0||d.merge_base_commit?.sha!==base||d.commits?.at(-1)?.sha!==head||d.commits.length!==d.ahead_by||d.ahead_by<1||d.ahead_by>10||!Array.isArray(d.files)||!eq(d.files.map(f=>f.filename),paths)||d.files.some(f=>!['added','modified'].includes(f.status)||f.previous_filename))throw Error('Unapproved difference from the exact verified product.');
}
export function verifyJobs(jobs,run,expected,steps={},allowSkipped=false){
 if(!Array.isArray(jobs)||!eq(jobs.map(j=>j.name),expected)||jobs.some(j=>j.run_id!==run.id||j.head_sha!==run.head_sha||j.status!=='completed'||j.conclusion!=='success'||!Array.isArray(j.steps)||j.steps.some(s=>s.status!=='completed'||(!allowSkipped&&s.conclusion!=='success'))))throw Error('Exact CI job proof incomplete.');
 for(const [name,names] of Object.entries(steps)){const j=jobs.find(x=>x.name===name);for(const step of names)if(j.steps.filter(s=>s.name===step&&s.status==='completed'&&s.conclusion==='success').length!==1)throw Error('Required test step not successful: '+step);}
}
async function runProof(github,id,sha,branch,path,name,event,expected,steps={},skip=false){
 const {data:r}=await github.rest.actions.getWorkflowRun({...REPO,run_id:id});
 if(r.id!==id||r.head_sha!==sha||r.head_branch!==branch||r.name!==name||r.path!=='.github/workflows/'+path||r.event!==event||r.status!=='completed'||r.conclusion!=='success')throw Error('Exact workflow proof failed.');
 const {data:j}=await github.rest.actions.listJobsForWorkflowRun({...REPO,run_id:id,filter:'latest',per_page:100});
 if(j.total_count!==j.jobs?.length)throw Error('Incomplete job list.');
 verifyJobs(j.jobs,r,expected,steps,skip);
 return r;
}
export async function verifyGeneral({github,context,checkoutSha,project,env=process.env}){
 if(!generalMode(env)||context.ref!==env.GITHUB_REF||context.sha!==env.GITHUB_SHA||context.sha!==checkoutSha||context.eventName!=='workflow_dispatch'||context.repo.owner!==REPO.owner||context.repo.repo!==REPO.repo)throw Error('Manual general upload identity mismatch.');
 validateMarketingVersion(project,env.REQUESTED_CANDIDATE_VERSION,true);
 for(const [ref,sha] of [[BRANCH,context.sha],['dev/rikuto2-ranking-ownership-20261229',PRODUCT],['dev/rikuto2-card-rarity-internal-20261226',OWNER]]){
  const {data}=await github.rest.git.getRef({...REPO,ref:'heads/'+ref});
  if(data.object?.type!=='commit'||data.object.sha!==sha)throw Error('Exact branch changed.');
 }
 for(const [base,head,paths] of [[OWNER,PRODUCT,RANK_PATHS],[PRODUCT,context.sha,PATHS]]){
  const {data}=await github.rest.repos.compareCommitsWithBasehead({...REPO,basehead:base+'...'+head,per_page:100});
  verifyDiff(data,base,head,paths);
 }
 await runProof(github,52486788972,PRODUCT,'dev/rikuto2-ranking-ownership-20261229','public-update-four-features-isolated.yml','Public candidate four-feature isolated verification','push',JOBS,{
  release:['Complete release regression suite','Native identity and safety gates'],browser:['Real ranking and collection union 390 to 395 verified receipts','Actual SSR and LR role with approved gacha audio recording'], 'home-notices':['Focused ranking collection ownership reproduction'],'loud-sfx':['Actual three hand taps and mute in WebKit with mock native bridge'],'card-front':['All 400 approved card faces, exact artwork, mobile zoom and settled duplicates'],'unsigned-ios':['Unsigned simulator Swift compile only'],'integrated-rewards':['Concurrent independent +100 bonuses and protected assets']
 });
 const internal=await runProof(github,52481853800,OWNER,'dev/rikuto2-card-rarity-internal-20261226','ios-signed-archive.yml','iOS signed archive (manual)','workflow_dispatch',['signed-archive'],{'signed-archive':['Verify the owner-only internal audience before signing','Archive signed iPhone app','Export signed IPA for App Store distribution','Verify TestFlight processing','Confirm the processed build is assigned only to the owner']},true);
 if(String(assignBuildNumber(project,internal.run_number,internal.run_attempt).build)!==OWNER_BUILD)throw Error('Owner-confirmed baseline identity mismatch.');
 const {data:history}=await github.rest.actions.listWorkflowRuns({...REPO,workflow_id:'general-upload-guard.yml',branch:BRANCH,head_sha:context.sha,per_page:100});
 if(!Array.isArray(history.workflow_runs)||history.total_count!==history.workflow_runs.length||history.workflow_runs.length!==1)throw Error('Exact general guard validation history missing or ambiguous.');
 await runProof(github,history.workflow_runs[0].id,context.sha,BRANCH,'general-upload-guard.yml','General upload guard validation','push',['guard'],{guard:['All release and guard tests']});
 return {sha:context.sha,product:PRODUCT,baseline:OWNER_BUILD};
}
