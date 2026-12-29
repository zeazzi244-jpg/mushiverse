// Single Beta App Review submission for exact 18241 only.
// No tester mutation, App Store review, release, metadata or production DB changes.
import {apple} from './restore-ios-signing.mjs';
import {fileURLToPath} from 'node:url';
import {auditSubmissionReadiness,assertReadyForSubmission,BASELINE,BRANCH} from './check-beta-submission-ready-18241.mjs';
import {BUILD,BUILD_ID} from './audit-beta-partial-18241.mjs';
const ok=(x,m)=>{if(!x)throw Error(m)},id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]+$/.test(x);
const acceptedReviewState=new Set(['WAITING_FOR_REVIEW','IN_REVIEW','APPROVED','REJECTED']);
const postBuildState=new Set(['WAITING_FOR_BETA_REVIEW','IN_BETA_REVIEW','BETA_REJECTED','READY_FOR_BETA_TESTING','IN_BETA_TESTING','READY_FOR_BETA_SUBMISSION']);
export async function submitOnly({approved=false,ownerCredentialRegistered=false,ordinaryDedicatedAccountVerified=false,uploadVerified=false,baseline,request=apple,audit=auditSubmissionReadiness,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 ok(approved===true&&ownerCredentialRegistered===true&&ordinaryDedicatedAccountVerified===true&&uploadVerified===true&&baseline===BASELINE,'SUBMISSION_NOT_AUTHORIZED');
 const before=await audit({get:request,uploadVerified});
 assertReadyForSubmission(before,{baseline,ownerCredentialRegistered,ordinaryDedicatedAccountVerified});
 // One POST only. Never automatically retry an ambiguous result.
 const result=await request('betaAppReviewSubmissions','POST',{data:{type:'betaAppReviewSubmissions',relationships:{build:{data:{type:'builds',id:BUILD_ID}}}}});
 const submissionId=result?.data?.id;
 ok(id(submissionId)&&result.data.type==='betaAppReviewSubmissions','POST_RESULT_UNCONFIRMED_NO_RETRY');
 let linked=false;
 for(let i=0;i<3;i++){
  const rel=(await request('builds/'+BUILD_ID+'/relationships/betaAppReviewSubmission','GET')).data;
  if(rel===null){if(i<2)await wait(2000);continue}
  ok(rel?.type==='betaAppReviewSubmissions'&&rel.id===submissionId,'REVIEW_RELATION_MISMATCH_NO_RETRY');linked=true;break;
 }
 ok(linked,'REVIEW_RELATION_NOT_VISIBLE_NO_RETRY');
 const actual=(await request('betaAppReviewSubmissions/'+submissionId+'?fields%5BbetaAppReviewSubmissions%5D=betaReviewState%2CsubmittedDate','GET')).data;
 const build=(await request('betaAppReviewSubmissions/'+submissionId+'/relationships/build','GET')).data;
 ok(actual?.id===submissionId&&acceptedReviewState.has(actual.attributes?.betaReviewState)&&build?.type==='builds'&&build.id===BUILD_ID,'REVIEW_POSTFLIGHT_UNKNOWN_NO_RETRY');
 const after=await audit({get:request,uploadVerified});
 ok(after.alreadySubmitted===true&&postBuildState.has(after.reviewState),'AFTER_REVIEW_STATE_UNVERIFIED_NO_RETRY');
 // Reuse all group/credential/contact/metadata/protected state checks except
 // the already-submitted and changing review state predicates.
 assertReadyForSubmission({...after,alreadySubmitted:false,reviewState:'READY_FOR_BETA_SUBMISSION'},{baseline,ownerCredentialRegistered,ordinaryDedicatedAccountVerified});
 return {build:BUILD,submissionId,betaReviewState:actual.attributes.betaReviewState,externalBuildState:after.reviewState,protectedFingerprint:after.protectedFingerprint,
 externalTesterCount:0,publicLinkEnabled:false,autoNotify:false,actualPasswordAuthVerified:false,inviteSent:false,appStoreReviewSubmitted:false};
}
export function validSubmitDispatch(e=process.env){
 return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+BRANCH&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&
 /^[0-9a-f]{40}$/.test(e.GITHUB_SHA??'')&&e.GITHUB_SHA===e.PILOT_BETA_EXPECTED_SHA&&e.GITHUB_SHA===e.PILOT_BETA_CI_VERIFIED_SHA&&
 e.PILOT_BETA_SUBMIT_APPROVED==='true'&&e.PILOT_OWNER_CREDENTIAL_REGISTERED==='true'&&e.PILOT_DEDICATED_ACCOUNT_VERIFIED==='true'&&e.PILOT_UPLOAD_VERIFIED==='true'&&e.PILOT_APPLE_BASELINE===BASELINE;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  ok(validSubmitDispatch(),'EXACT_DISPATCH_NOT_AUTHORIZED');
  console.log(JSON.stringify(await submitOnly({approved:true,ownerCredentialRegistered:true,ordinaryDedicatedAccountVerified:true,uploadVerified:true,baseline:process.env.PILOT_APPLE_BASELINE})));
 }catch(e){const http=String(e?.message).match(/HTTP (\d{3})$/);console.error('Beta Review stopped; do not retry: '+(http?'HTTP '+http[1]:/^[A-Z_]+$/.test(String(e?.message))?e.message:'UNKNOWN_BLOCKER'));process.exitCode=1}
}
