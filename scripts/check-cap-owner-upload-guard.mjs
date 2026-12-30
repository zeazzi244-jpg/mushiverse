import {validateMarketingVersion} from './set-signed-build-number.mjs';
export const CAP_OWNER_BRANCH='dev/rikuto2-cap-owner-testflight-20261230';
export const PRODUCT_SHA='134daf9809398c9e764dcde7793ad50914066f63',PRODUCT_RUN=52657651092;
const FILES=['.github/workflows/ios-signed-archive.yml','release-triggers/cap-owner-20261230.txt','scripts/check-cap-owner-upload-guard.mjs','scripts/check-cap-owner-asc.mjs','scripts/restore-ios-signing.mjs','tests/cap-owner-upload-guard.test.mjs'].sort();
const JOBS={
 'full-regression':['Existing release tests unchanged'],
 'off-and-matrix (pilot)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'off-and-matrix (pilot-special)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'ios-unsigned':['Compile iPhone app without signing, archive export, upload or API key'],
 'fixed-species-mobile':['Run python3 tests/fixed-species-rarity-mobile.py','Run python3 tests/card-front-mobile.py','Run python3 tests/battle-card-rarity-mobile.py']};
const need=(v,m)=>{if(!v)throw Error(m)};
export function capOwnerMode(e=process.env,{proof=false}={}){
 return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+CAP_OWNER_BRANCH&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_RUN_ATTEMPT==='1'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&
 e.CAP_OWNER_UPLOAD==='true'&&e.TESTFLIGHT_INTERNAL==='true'&&e.REVIEW_CANDIDATE==='false'&&e.REQUESTED_CANDIDATE_VERSION===''&&e.NET_RECEIPT_INTERNAL==='false'&&e.SANDBOX_REFUND_INTERNAL==='false'&&(!proof||e.CAP_OWNER_GUARD_SHA===e.GITHUB_SHA);
}
export async function verifyCapOwner({github,context,checkoutSha,project,env=process.env}){
 const repo=context.repo;
 need(capOwnerMode(env)&&repo.owner==='zeazzi244-jpg'&&repo.repo==='mushiverse'&&context.ref===env.GITHUB_REF&&context.eventName==='push'&&context.sha===env.GITHUB_SHA&&checkoutSha===context.sha,'Unexpected upload lane');
 need(validateMarketingVersion(project,'',false)==='1.0.13','Unexpected marketing version');
 const ref=(await github.rest.git.getRef({...repo,ref:'heads/'+CAP_OWNER_BRANCH})).data;
 need(ref.object?.sha===checkoutSha,'Signing branch head changed');
 const diff=(await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:PRODUCT_SHA+'...'+checkoutSha,per_page:100})).data;
 need(diff.status==='ahead'&&diff.behind_by===0&&diff.ahead_by===1&&diff.merge_base_commit?.sha===PRODUCT_SHA&&diff.commits?.at(-1)?.sha===checkoutSha&&JSON.stringify(diff.files?.map(x=>x.filename).sort())===JSON.stringify(FILES),'Unexpected post-validation product changes');
 const run=(await github.rest.actions.getWorkflowRun({...repo,run_id:PRODUCT_RUN})).data;
 need(run.head_sha===PRODUCT_SHA&&run.head_branch==='dev/rikuto2-rarity-power-cap-20261230'&&run.event==='push'&&run.run_attempt===1&&run.status==='completed'&&run.conclusion==='success','Exact validated product missing');
 const {data}=await github.rest.actions.listJobsForWorkflowRun({...repo,run_id:run.id,filter:'latest',per_page:100});
 need(data?.total_count===5&&data.jobs?.length===5,'Incomplete product validation');
 for(const [name,steps] of Object.entries(JOBS)){
  const j=data.jobs.filter(x=>x.name===name);
  need(j.length===1&&j[0].status==='completed'&&j[0].conclusion==='success'&&steps.every(n=>j[0].steps?.some(s=>s.name===n&&s.conclusion==='success')),'Unverified product job '+name);
 }
 return {sha:checkoutSha,validatedJobs:5};
}
