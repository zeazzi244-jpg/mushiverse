import {validateMarketingVersion} from './set-signed-build-number.mjs';
export const PILOT20242_BRANCH='dev/rikuto2-online-20242-upload-20261231';
export const PRODUCT_SHA='c818c3294fd1b091ddd653273f020dfca5968d72',PRODUCT_RUN=52902933985;
const FILES=['.github/workflows/ios-signed-archive.yml','release-triggers/pilot20242-20261231.txt','scripts/check-pilot20242-upload-guard.mjs','scripts/check-pilot20242-asc.mjs','scripts/restore-ios-signing.mjs','tests/pilot20242-upload-guard.test.mjs'].sort();
const JOBS={
 'off-and-matrix (public)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'off-and-matrix (mixed)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'off-and-matrix (ranked)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'welcome-notice-mobile':['Run python3 tests/welcome-reward-mobile.py','Run python3 tests/home-announcements-mobile.py','Run python3 tests/social-v2-mobile.py','Run python3 tests/referral-rewards-mobile.py','Run python3 tests/first-partner-tutorial-mobile.py'],
 'kuromu-mobile':['Run python3 tests/kuromu-voice-mobile.py','Run python3 tests/kuromu-navigator-mobile.py','Run python3 tests/battle-ko-narration-mobile.py','Run python3 tests/kuromu-cpu-voice-mobile.py','Run python3 tests/gacha-cinematic-mobile.py'],
 'full-regression':['Existing release tests unchanged'],
 'off-and-matrix (pilot)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'off-and-matrix (pilot-special)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'ios-unsigned':['Compile iPhone app without signing, archive export, upload or API key'],
 'fixed-species-mobile':['Run python3 tests/fixed-species-rarity-mobile.py','Run python3 tests/card-front-mobile.py','Run python3 tests/battle-card-rarity-mobile.py']};
const need=(v,m)=>{if(!v)throw Error(m)};
export function pilot20242Mode(e=process.env,{proof=false}={}){
 return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+PILOT20242_BRANCH&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_RUN_ATTEMPT==='1'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&
 e.PILOT20242_UPLOAD==='true'&&e.TESTFLIGHT_INTERNAL==='false'&&e.REVIEW_CANDIDATE==='true'&&e.REQUESTED_CANDIDATE_VERSION==='1.0.14'&&e.NET_RECEIPT_INTERNAL==='false'&&e.SANDBOX_REFUND_INTERNAL==='false'&&(!proof||e.PILOT20242_GUARD_SHA===e.GITHUB_SHA);
}
export async function verifyPilot20242({github,context,checkoutSha,project,env=process.env}){
 const repo=context.repo;
 need(pilot20242Mode(env)&&repo.owner==='zeazzi244-jpg'&&repo.repo==='mushiverse'&&context.ref===env.GITHUB_REF&&context.eventName==='push'&&context.sha===env.GITHUB_SHA&&checkoutSha===context.sha,'Unexpected upload lane');
 need(validateMarketingVersion(project,'1.0.14',true)==='1.0.14','Unexpected marketing version');
 const ref=(await github.rest.git.getRef({...repo,ref:'heads/'+PILOT20242_BRANCH})).data;
 need(ref.object?.sha===checkoutSha,'Signing branch head changed');
 const diff=(await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:PRODUCT_SHA+'...'+checkoutSha,per_page:100})).data;
 need(diff.status==='ahead'&&diff.behind_by===0&&diff.ahead_by===1&&diff.merge_base_commit?.sha===PRODUCT_SHA&&diff.commits?.at(-1)?.sha===checkoutSha&&JSON.stringify(diff.files?.map(x=>x.filename).sort())===JSON.stringify(FILES)&&diff.files.every(x=>['added','modified'].includes(x.status)&&!x.previous_filename),'Unexpected post-validation product changes');
 const run=(await github.rest.actions.getWorkflowRun({...repo,run_id:PRODUCT_RUN})).data;
 need(run.head_sha===PRODUCT_SHA&&run.head_branch==='dev/online-two-device-recovery-20261231'&&run.name==='Kuromu general 1.0.14 isolated validation'&&run.path==='.github/workflows/online-two-device-candidate.yml'&&run.event==='push'&&run.run_attempt===1&&run.status==='completed'&&run.conclusion==='success','Exact validated product missing');
 const {data}=await github.rest.actions.listJobsForWorkflowRun({...repo,run_id:run.id,filter:'latest',per_page:100});
 need(data?.total_count===10&&data.jobs?.length===10,'Incomplete product validation');
 for(const [name,steps] of Object.entries(JOBS)){
  const j=data.jobs.filter(x=>x.name===name);
  need(j.length===1&&j[0].status==='completed'&&j[0].conclusion==='success'&&steps.every(n=>j[0].steps?.some(s=>s.name===n&&s.conclusion==='success')),'Unverified product job '+name);
 }
 return {sha:checkoutSha,validatedJobs:10};
}
