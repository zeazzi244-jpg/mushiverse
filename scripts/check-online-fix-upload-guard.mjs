import {validateMarketingVersion} from './set-signed-build-number.mjs';
export const ONLINE_FIX_BRANCH='dev/rikuto2-online-1.0.13-upload-20261230';
export const PRODUCT_SHA='812fce8e7b49da806b97d9fd1422bbf0dc4be5dc';
export const PRODUCT_RUN=52648907594;
const files=['.github/workflows/ios-signed-archive.yml','.github/workflows/online-upload-guard-validation.yml','scripts/check-online-fix-upload-guard.mjs','scripts/check-online-fix-upload-asc.mjs','scripts/restore-ios-signing.mjs','tests/online-fix-upload-guard.test.mjs'].sort();
const requiredProduct={
 'full-regression':['Existing release tests unchanged'],
 'off-and-matrix (pilot)':['Build actual mobile app','Actual production-shaped schema in disposable PG only','Restore caller grants in disposable fixture ONLY','Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'off-and-matrix (pilot-special)':['Build actual mobile app','Actual production-shaped schema in disposable PG only','Restore caller grants in disposable fixture ONLY','Existing two-mobile full-path tests without old PVP tables','Confirm protected fixture unchanged after UI tests'],
 'ios-unsigned':['Verify isolated version and native bundle before unsigned build','Compile iPhone app without signing, archive export, upload or API key']};
const sha=/^[0-9a-f]{40}$/;
export function onlineFixMode(e=process.env,{proof=false}={}){
 return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+ONLINE_FIX_BRANCH&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_RUN_ATTEMPT==='1'&&sha.test(e.GITHUB_SHA??'')&&e.ONLINE_FIX_UPLOAD==='true'&&e.GENERAL_CANDIDATE==='false'&&e.REVIEW_CANDIDATE==='true'&&e.REQUESTED_CANDIDATE_VERSION==='1.0.13'&&e.TESTFLIGHT_INTERNAL==='false'&&e.NET_RECEIPT_INTERNAL==='false'&&e.SANDBOX_REFUND_INTERNAL==='false'&&(!proof||e.ONLINE_FIX_GUARD_SHA===e.GITHUB_SHA)
}
function need(v,m){if(!v)throw Error(m)}
async function jobs(github,repo,run,expected){
 const {data}=await github.rest.actions.listJobsForWorkflowRun({...repo,run_id:run.id,filter:'latest',per_page:100});
 need(data?.total_count===data?.jobs?.length&&data.jobs.length===Object.keys(expected).length,'Incomplete exact validation jobs');
 for(const [name,steps] of Object.entries(expected)){
  const j=data.jobs.filter(x=>x.name===name);
  need(j.length===1&&j[0].status==='completed'&&j[0].conclusion==='success','Validation job failed: '+name);
  for(const step of steps)need(j[0].steps.filter(x=>x.name===step&&x.status==='completed'&&x.conclusion==='success').length===1,'Validation step failed: '+step)
 }
}
export async function verifyOnlineFix({github,context,checkoutSha,project,env=process.env}){
 const repo=context.repo;
 need(onlineFixMode(env)&&repo.owner==='zeazzi244-jpg'&&repo.repo==='mushiverse'&&context.sha===env.GITHUB_SHA&&checkoutSha===context.sha&&context.ref===env.GITHUB_REF&&context.eventName==='workflow_dispatch','Wrong upload branch or mode');
 validateMarketingVersion(project,env.REQUESTED_CANDIDATE_VERSION,true);
 const {data:ref}=await github.rest.git.getRef({...repo,ref:'heads/'+ONLINE_FIX_BRANCH});need(ref.object?.sha===checkoutSha,'Head moved');
 const {data:diff}=await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:PRODUCT_SHA+'...'+checkoutSha,per_page:100});
 need(diff.status==='ahead'&&diff.behind_by===0&&diff.merge_base_commit?.sha===PRODUCT_SHA&&diff.commits?.at(-1)?.sha===checkoutSha&&Array.isArray(diff.files)&&diff.files.every(x=>['added','modified'].includes(x.status)&&!x.previous_filename)&&JSON.stringify(diff.files.map(x=>x.filename).sort())===JSON.stringify(files),'Unexpected product delta');
 const {data:product}=await github.rest.actions.getWorkflowRun({...repo,run_id:PRODUCT_RUN});
 need(product.head_sha===PRODUCT_SHA&&product.head_branch==='dev/rikuto2-online-1.0.13-validation-20261230'&&product.event==='push'&&product.name==='Online 1.0.13 unsigned candidate validation'&&product.status==='completed'&&product.conclusion==='success','Exact product CI missing');
 await jobs(github,repo,product,requiredProduct);
 const {data}=await github.rest.actions.listWorkflowRuns({...repo,workflow_id:'online-upload-guard-validation.yml',branch:ONLINE_FIX_BRANCH,head_sha:checkoutSha,per_page:100});
 need(data?.workflow_runs?.length&&data.total_count===data.workflow_runs.length,'Exact signing guard CI missing');
 const latest=[...data.workflow_runs].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id-a.id)[0];
 need(latest.head_sha===checkoutSha&&latest.head_branch===ONLINE_FIX_BRANCH&&latest.event==='push'&&latest.name==='Online 1.0.13 upload guard validation'&&latest.status==='completed'&&latest.conclusion==='success','Signing guard CI failed');
 await jobs(github,repo,latest,{'guard':['Exact upload guard and full release tests']});
 return {sha:checkoutSha,productRun:product.id,guardRun:latest.id}
}
