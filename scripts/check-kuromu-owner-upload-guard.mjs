import {validateMarketingVersion} from './set-signed-build-number.mjs';
export const KUROMU_OWNER_BRANCH='dev/rikuto2-kuromu-recovery-owner-testflight-20261230';
export const PRODUCT_SHA='d74ec7365bdf772990defe089ed7bdcb1a50c84c',PRODUCT_RUN=52729263494;
const QA_SHA='48ce4f720b5b838193addc2f447aabc39dd3d4c6',QA_RUN=52698217426;
const FILES=['.github/workflows/ios-signed-archive.yml','release-triggers/kuromu-recovery-owner-20261230.txt','scripts/check-kuromu-owner-upload-guard.mjs','scripts/check-kuromu-owner-asc.mjs','scripts/restore-ios-signing.mjs','tests/kuromu-owner-upload-guard.test.mjs'].sort();
const PRODUCT_JOBS={
 'full-regression':['Run npm run test:release'],
 'mobile':['Run python3 tests/kuromu-voice-mobile.py','Run python3 tests/kuromu-navigator-mobile.py','Run python3 tests/battle-ko-narration-mobile.py','Run python3 tests/kuromu-cpu-voice-mobile.py','Run python3 tests/gacha-cinematic-mobile.py'],
 'ios-unsigned':['Run npm install --no-audit --no-fund','Run xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination \'generic/platform=iOS\' -derivedDataPath "$RUNNER_TEMP/unsigned" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build']};
const QA_JOBS={
 'cpu':['Run python3 tests/kuromu-cpu-voice-mobile.py'],
 'off-and-matrix (pilot-special)':['Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests']};
const need=(v,m)=>{if(!v)throw Error(m)};
export function kuromuOwnerMode(e=process.env,{proof=false}={}){
 return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+KUROMU_OWNER_BRANCH&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_RUN_ATTEMPT==='1'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&
 e.KUROMU_OWNER_UPLOAD==='true'&&e.TESTFLIGHT_INTERNAL==='true'&&e.REVIEW_CANDIDATE==='false'&&e.REQUESTED_CANDIDATE_VERSION===''&&e.NET_RECEIPT_INTERNAL==='false'&&e.SANDBOX_REFUND_INTERNAL==='false'&&(!proof||e.KUROMU_OWNER_GUARD_SHA===e.GITHUB_SHA);
}
async function verifyRun({github,repo,runId,sha,branch,jobs}){
 const run=(await github.rest.actions.getWorkflowRun({...repo,run_id:runId})).data;
 need(run.head_sha===sha&&run.head_branch===branch&&run.event==='push'&&run.run_attempt===1&&run.status==='completed'&&run.conclusion==='success','Exact validated product or battle fixture missing');
 const {data}=await github.rest.actions.listJobsForWorkflowRun({...repo,run_id:run.id,filter:'latest',per_page:100});
 need(data?.total_count===Object.keys(jobs).length&&data.jobs?.length===Object.keys(jobs).length,'Incomplete product validation');
 for(const [name,steps] of Object.entries(jobs)){
  const j=data.jobs.filter(x=>x.name===name);
  need(j.length===1&&j[0].status==='completed'&&j[0].conclusion==='success'&&steps.every(n=>j[0].steps?.some(s=>s.name===n&&s.conclusion==='success')),'Unverified product job '+name);
 }
}
export async function verifyKuromuOwner({github,context,checkoutSha,project,env=process.env}){
 const repo=context.repo;
 need(kuromuOwnerMode(env)&&repo.owner==='zeazzi244-jpg'&&repo.repo==='mushiverse'&&context.ref===env.GITHUB_REF&&context.eventName==='push'&&context.sha===env.GITHUB_SHA&&checkoutSha===context.sha,'Unexpected upload lane');
 need(validateMarketingVersion(project,'',false)==='1.0.13','Unexpected marketing version');
 const ref=(await github.rest.git.getRef({...repo,ref:'heads/'+KUROMU_OWNER_BRANCH})).data;
 need(ref.object?.sha===checkoutSha,'Signing branch head changed');
 const diff=(await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:PRODUCT_SHA+'...'+checkoutSha,per_page:100})).data;
 need(diff.status==='ahead'&&diff.behind_by===0&&diff.ahead_by===1&&diff.merge_base_commit?.sha===PRODUCT_SHA&&diff.commits?.at(-1)?.sha===checkoutSha&&JSON.stringify(diff.files?.map(x=>x.filename).sort())===JSON.stringify(FILES),'Unexpected post-validation product changes');
 await verifyRun({github,repo,runId:PRODUCT_RUN,sha:PRODUCT_SHA,branch:'dev/rikuto2-kuromu-voice-recovery-20261230',jobs:PRODUCT_JOBS});
 await verifyRun({github,repo,runId:QA_RUN,sha:QA_SHA,branch:'dev/rikuto2-kuromu-voice-battle-qa-20261230',jobs:QA_JOBS});
 return {sha:checkoutSha,validatedJobs:5};
}
