import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BRANCH,generalMode,verifyDiff,verifyJobs} from '../scripts/check-general-upload-guard.mjs';
import {signingRefAllowed} from '../scripts/restore-ios-signing.mjs';
import {verifyGeneralASC} from '../scripts/check-general-upload-asc.mjs';
const SHA='a'.repeat(40);
const mode={GITHUB_REF:'refs/heads/'+BRANCH,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:SHA,GENERAL_CANDIDATE:'true',REVIEW_CANDIDATE:'true',TESTFLIGHT_INTERNAL:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',REQUESTED_CANDIDATE_VERSION:'1.0.12',GENERAL_GUARD_SHA:SHA};
test('general candidate only exact manual isolated upload and proof',()=>{
 assert.equal(generalMode(mode,{proof:true}),true);
 assert.equal(signingRefAllowed(mode),true);
 for(const [k,v] of Object.entries({GITHUB_REF:'refs/heads/dev/other',GITHUB_EVENT_NAME:'push',GENERAL_CANDIDATE:'false',REVIEW_CANDIDATE:'false',TESTFLIGHT_INTERNAL:'true',NET_RECEIPT_INTERNAL:'true',SANDBOX_REFUND_INTERNAL:'true',REQUESTED_CANDIDATE_VERSION:'1.0.11',GENERAL_GUARD_SHA:'b'.repeat(40)}))assert.equal(generalMode({...mode,[k]:v},{proof:true}),false,k);
 const w=readFileSync(new URL('../.github/workflows/ios-signed-archive.yml',import.meta.url),'utf8');
 const j=w.split('  general-candidate-upload:')[1];
 assert.match(j,/inputs.general_candidate_upload == true && inputs.review_candidate_upload == true/);
 assert.ok(j.indexOf('Check Apple upload-only audience')<j.indexOf('Restore encrypted development signing identity'));
 assert.ok(j.indexOf('Recheck Apple upload-only audience')<j.indexOf('Export signed IPA'));
 assert.doesNotMatch(j,/--assign/);
});
test('guard verifies exact diff and no skipped checks',()=>{
 const base='b'.repeat(40),d={status:'ahead',behind_by:0,merge_base_commit:{sha:base},commits:[{sha:SHA}],ahead_by:1,files:[{filename:'approved',status:'added'}]};
 verifyDiff(d,base,SHA,['approved']);
 assert.throws(()=>verifyDiff({...d,files:[...d.files,{filename:'index.html',status:'modified'}]},base,SHA,['approved']));
 const run={id:5,head_sha:SHA},j={name:'test',run_id:5,head_sha:SHA,status:'completed',conclusion:'success',steps:[{name:'required',status:'completed',conclusion:'success'}]};
 verifyJobs([j],run,['test'],{test:['required']});
 assert.throws(()=>verifyJobs([{...j,steps:[{name:'required',status:'completed',conclusion:'skipped'}]}],run,['test'],{test:['required']}));
 assert.throws(()=>verifyJobs([{...j,head_sha:base}],run,['test']));
});
const OWNER='e3577b68-55a1-47a6-a234-e2e23ebd839b',PILOT='03885c47-8d45-4c3b-9b89-88181fb18d9c',EXT='cb853442-17aa-45f3-82a7-cf927b7d9fd8',NEW='new-build',APP='6826061606';
function fixture({post=false,extra=false,publicLink=false,attached=false,externalAll=null}={}){
 let reads=0;
 const groups=[{id:'internal',attributes:{name:'Owner',isInternalGroup:true,hasAccessToAllBuilds:true,publicLinkEnabled:false}},{id:EXT,attributes:{name:'MUSHIVERSE Online Pilot 18241',isInternalGroup:false,hasAccessToAllBuilds:externalAll,publicLinkEnabled:publicLink}}];
 const get=async(path,method)=>{assert.equal(method,'GET');reads++;const [p,q]=path.split('?');const query=new URLSearchParams(q),list=data=>({data});
 if(p==='apps')return list([{id:APP,attributes:{bundleId:'com.rikuto.mushiverse'}}]);
 if(p==='users')return list([{id:'holder',attributes:{roles:['ACCOUNT_HOLDER'],username:'owner@example.test'}}]);
 if(p==='apps/'+APP+'/betaGroups')return list(groups);
 if(p==='betaGroups/internal/betaTesters')return list([{id:'tester',attributes:{email:'owner@example.test',inviteType:'EMAIL'}}]);
 if(p==='betaGroups/'+EXT+'/betaTesters')return list(extra?[{id:'other',attributes:{email:'other@example.test'}}]:[]);
 if(p==='betaGroups/internal/builds')return list([{id:OWNER},...(post?[{id:NEW}]:[])]);
 if(p==='betaGroups/'+EXT+'/builds')return list([{id:PILOT}]);
 if(p==='builds'){const version=query.get('filter[version]');return list([{id:version==='18841'?OWNER:NEW,attributes:{version,processingState:'VALID',expired:false,buildAudienceType:version==='18841'?'INTERNAL_ONLY':'APP_STORE_ELIGIBLE'}}]);}
 if(p==='builds/'+PILOT+'/buildBetaDetail')return {data:{attributes:{autoNotifyEnabled:false}}};
 if(p==='builds/'+OWNER+'/buildBetaDetail')return {data:{attributes:{internalBuildState:'IN_BETA_TESTING',externalBuildState:'NOT_APPLICABLE'}}};
 if(p.endsWith('/preReleaseVersion'))return {data:{attributes:{version:'1.0.12',platform:'IOS'}}};
 if(p.endsWith('/relationships/individualTesters'))return list([]);
 if(p==='apps/'+APP+'/appStoreVersions')return list([{id:'oldversion',attributes:{platform:'IOS',versionString:'1.0.11',appVersionState:'READY_FOR_DISTRIBUTION',releaseType:'MANUAL'}}]);
 if(p==='appStoreVersions/oldversion/relationships/build')return {data:{id:'oldbuild',type:'builds'}};
 if(p==='builds/'+NEW+'/relationships/betaAppReviewSubmission')return {data:null};
 if(p==='builds/'+NEW+'/relationships/appStoreVersion')return {data:attached?{id:'oldversion'}:null};
 throw Error('unexpected mock endpoint '+p);
 };
 return {get,reads:()=>reads};
}
test('general ASC GET-only, existing closed pilot stays separate and exact owner auto group delta only',async()=>{
 const f=fixture(),pre=await verifyGeneralASC({env:mode,mode:'pre',get:f.get});assert.ok(f.reads()>0);
 const env={...mode,SIGNED_BUILD_NUMBER:'18941',GENERAL_ASC_ATTACHMENTS_SHA:pre.attachmentHash,GENERAL_ASC_GROUPS_SHA:pre.groupHash};
 const post=await verifyGeneralASC({env,mode:'post',get:fixture({post:true}).get});
 assert.equal(post.buildAudience,'APP_STORE_ELIGIBLE');
 assert.equal(post.reviewedBuildAttached,false);
 for(const broken of [{extra:true},{publicLink:true},{attached:true},{externalAll:true}])await assert.rejects(verifyGeneralASC({env,mode:'post',get:fixture({post:true,...broken}).get}));
 await assert.rejects(verifyGeneralASC({env:{...env,GENERAL_ASC_GROUPS_SHA:'bad'},mode:'post',get:fixture({post:true}).get}));
});
