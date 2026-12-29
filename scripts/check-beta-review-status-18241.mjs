// Exact review status only. All requests GET. Never add, notify, or invite a tester.
import {fileURLToPath} from 'node:url';
import {apple} from './restore-ios-signing.mjs';
import {auditSubmissionReadiness,assertReadyForSubmission,BASELINE} from './check-beta-submission-ready-18241.mjs';
import {BUILD,BUILD_ID} from './audit-beta-partial-18241.mjs';
export const STATUS_BRANCH='dev/rikuto2-review-beta-status-owner19541-20261229';
const ok=(x,m)=>{if(!x)throw Error(m)};
const stateSet=new Set(['WAITING_FOR_REVIEW','IN_REVIEW','APPROVED','REJECTED']);
const externalApproved=new Set(['READY_FOR_BETA_TESTING','IN_BETA_TESTING']);
export async function auditStatus({get=apple,audit=auditSubmissionReadiness,uploadVerified=false,approvedOwner18641=false,approvedOwner18741=false,approvedOwner18841=false,approvedGeneral19041=false,approvedGeneralReview=false,approvedOwner19541=false}={}){
 const read=p=>get(p,'GET');
 const a=await audit({get:(p,method)=>{ok(method==='GET','NON_GET_FORBIDDEN');return read(p)},uploadVerified,approvedOwner18641,approvedOwner18741,approvedOwner18841,approvedGeneral19041,approvedGeneralReview,approvedOwner19541});
 ok(a.alreadySubmitted===true,'SUBMISSION_NOT_LINKED');
 assertReadyForSubmission({...a,reviewState:'READY_FOR_BETA_SUBMISSION',alreadySubmitted:false},{baseline:BASELINE,ownerCredentialRegistered:true,ordinaryDedicatedAccountVerified:true});
 if(approvedOwner18641)ok(a.approvedOwner18641OnlyCandidate===true&&a.approvedRelationshipCount===(approvedOwner19541?5:approvedGeneral19041?4:approvedOwner18841?3:approvedOwner18741?2:1)&&a.actualProtectedFingerprint!==BASELINE,'OWNER_18641_EXACT_DELTA_UNVERIFIED');
 if(approvedOwner18741)ok(a.approvedOwner18741OnlyCandidate===true,'OWNER_18741_EXACT_DELTA_UNVERIFIED');
 if(approvedOwner18841)ok(a.approvedOwner18841OnlyCandidate===true,'OWNER_18841_EXACT_DELTA_UNVERIFIED');
 if(approvedGeneral19041)ok(a.approvedGeneral19041OnlyCandidate===true,'GENERAL_19041_EXACT_DELTA_UNVERIFIED');
 if(approvedGeneralReview)ok(a.approvedGeneralReviewOnly===true,'GENERAL_REVIEW_EXACT_DELTA_UNVERIFIED');
 if(approvedOwner19541)ok(a.approvedOwner19541OnlyCandidate===true,'OWNER_19541_EXACT_DELTA_UNVERIFIED');
 const rel=(await read('builds/'+BUILD_ID+'/relationships/betaAppReviewSubmission')).data;
 ok(rel?.type==='betaAppReviewSubmissions'&&/^[a-zA-Z0-9_-]+$/.test(rel.id??''),'SUBMISSION_RELATION_UNKNOWN');
 const actual=(await read('betaAppReviewSubmissions/'+rel.id+'?fields%5BbetaAppReviewSubmissions%5D=betaReviewState%2CsubmittedDate')).data;
 const build=(await read('betaAppReviewSubmissions/'+rel.id+'/relationships/build')).data;
 ok(actual?.type==='betaAppReviewSubmissions'&&actual.id===rel.id&&stateSet.has(actual.attributes?.betaReviewState)&&build?.type==='builds'&&build.id===BUILD_ID,'SUBMISSION_STATE_UNKNOWN');
 const review=actual.attributes.betaReviewState, external=a.reviewState;
 const invitationReady=review==='APPROVED'&&externalApproved.has(external);
 return {build:BUILD,review,external,invitationReady,protectedFingerprint:a.protectedFingerprint,actualProtectedFingerprint:a.actualProtectedFingerprint??a.protectedFingerprint,approvedOwner18641Only:a.approvedOwner18641OnlyCandidate===true&&a.protectedFingerprint===BASELINE,approvedOwner18741Only:a.approvedOwner18741OnlyCandidate===true&&a.protectedFingerprint===BASELINE,approvedOwner18841Only:a.approvedOwner18841OnlyCandidate===true&&a.protectedFingerprint===BASELINE,approvedGeneral19041Only:a.approvedGeneral19041OnlyCandidate===true&&a.protectedFingerprint===BASELINE,approvedGeneralReviewOnly:a.approvedGeneralReviewOnly===true&&a.protectedFingerprint===BASELINE,approvedOwner19541Only:a.approvedOwner19541OnlyCandidate===true&&a.protectedFingerprint===BASELINE,generalVersionState:a.generalVersionState??null,approvedRelationshipCount:a.approvedRelationshipCount??0,externalTesterCount:0,publicLinkEnabled:false,autoNotify:false,noIndividualAssignments:true,noCandidateAppStoreAttachment:true,passwordFieldRead:false,actualPasswordAuthVerified:false,writeCount:0};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/'+STATUS_BRANCH&&process.env.GITHUB_EVENT_NAME==='push','STATUS_BRANCH_ONLY');
 ok(process.env.OWNER_18641_UPLOAD_VERIFIED==='true','OWNER_18641_UPLOAD_PROOF_MISSING');
 ok(process.env.OWNER_18741_UPLOAD_VERIFIED==='true','OWNER_18741_UPLOAD_PROOF_MISSING');
 ok(process.env.OWNER_18841_UPLOAD_VERIFIED==='true','OWNER_18841_UPLOAD_PROOF_MISSING');
 ok(process.env.GENERAL_19041_UPLOAD_VERIFIED==='true','GENERAL_19041_UPLOAD_PROOF_MISSING');
 ok(process.env.GENERAL_REVIEW_ATTACH_VERIFIED==='true','GENERAL_REVIEW_ATTACH_PROOF_MISSING');
 ok(process.env.OWNER_19541_UPLOAD_VERIFIED==='true','OWNER_19541_UPLOAD_PROOF_MISSING');
 console.log(JSON.stringify(await auditStatus({uploadVerified:process.env.PILOT_UPLOAD_VERIFIED==='true',approvedOwner18641:process.env.OWNER_18641_UPLOAD_VERIFIED==='true',approvedOwner18741:process.env.OWNER_18741_UPLOAD_VERIFIED==='true',approvedOwner18841:process.env.OWNER_18841_UPLOAD_VERIFIED==='true',approvedGeneral19041:process.env.GENERAL_19041_UPLOAD_VERIFIED==='true',approvedGeneralReview:process.env.GENERAL_REVIEW_ATTACH_VERIFIED==='true',approvedOwner19541:process.env.OWNER_19541_UPLOAD_VERIFIED==='true'})));
 }catch(e){console.error('GET-only status blocked: '+(/^[A-Z_]+$/.test(String(e?.message))?e.message:'UNKNOWN'));process.exitCode=1}
}
