// Only the missing relationship for exact 18241. No metadata/group/tester creation.
// GET-only audit + dependency-injected POST for explicit supervised resume.
import {apple} from './restore-ios-signing.mjs';
import {auditBetaReview,BUILD,BUILD_ID} from './audit-beta-partial-18241.mjs';
import {fileURLToPath} from 'node:url';
export const BRANCH='dev/rikuto2-review-beta-partial-audit-18241-20261229',
 GROUP_ID='cb853442-17aa-45f3-82a7-cf927b7d9fd8',GROUP_NAME='MUSHIVERSE Online Pilot 18241',
 BASELINE='da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973';
const ok=(x,e)=>{if(!x)throw Error(e)};
export function assertResumeState(a,{attached=false,baseline=BASELINE}={}){
 ok(a?.build===BUILD&&a.buildIdMatches&&a.uploadVerified===true&&a.reviewState==='READY_FOR_BETA_SUBMISSION'&&a.alreadySubmitted===false,
 'UNEXPECTED_BUILD_OR_REVIEW_STATE');
 ok(a.autoNotify===false&&a.ownerOnlyInternal===true&&a.noIndividualAssignments===true&&a.noCandidateAppStoreAttachment===true&&a.exportComplianceKnown===true,
 'UNSAFE_AUDIENCE_OR_BUILD_STATE');
 ok(a.contactComplete===true&&a.localizationsComplete===true&&a.whatToTestComplete===true&&a.appLocalizationCount===2&&a.buildLocalizationCount===2&&
 JSON.stringify([...a.appLocales].sort())===JSON.stringify(['en-US','ja'])&&JSON.stringify([...a.buildLocales].sort())===JSON.stringify(['en-US','ja']),
 'EXISTING_METADATA_INCOMPLETE');
 ok(a.protectedFingerprint===baseline&&a.protectedVersionCount===11&&a.protectedInternalGroupCount===1,'PROTECTED_STATE_CHANGED');
 ok(a.externalGroupCount===1&&a.externalTesterCount===0&&a.externalGroups?.length===1,'EXTERNAL_GROUP_COUNT');
 const g=a.externalGroups[0];
 // Apple reports null for this external-only field. It is not equivalent to true,
 // and the explicit relationship GET is the authority. Require exact observed
 // group identity/attribute state, no tester, no public link, no other build.
 ok(g.id===GROUP_ID&&g.name===GROUP_NAME&&g.isInternalGroup===false&&g.hasAccessToAllBuilds===null&&
   g.publicLinkEnabled===false&&g.publicLinkPresent===false&&g.testerCount===0&&g.otherBuildCount===0,'EXACT_CLOSED_GROUP_MISMATCH');
 ok(g.buildCount===(attached?1:0)&&g.hasCandidate===attached,'RELATIONSHIP_STATE_MISMATCH');
 return true;
}
export async function attachOnly({approved=false,uploadVerified=false,expectedGroup,baseline,request=apple,audit=auditBetaReview}={}){
 ok(approved===true&&uploadVerified===true&&expectedGroup===GROUP_ID&&baseline===BASELINE,'RESUME_NOT_AUTHORIZED');
 const before=await audit({get:request,uploadVerified});
 assertResumeState(before,{baseline});
 // The only write endpoint and exact payload. Never retry or re-create group,
 // alter any metadata, add testers, submit beta review, or perform App Store release.
 await request('betaGroups/'+GROUP_ID+'/relationships/builds','POST',{data:[{type:'builds',id:BUILD_ID}]});
 const after=await audit({get:request,uploadVerified});
 assertResumeState(after,{attached:true,baseline});
 return {build:BUILD,groupId:GROUP_ID,externallyAssignedBuildCount:1,externalTesterCount:0,publicLinkEnabled:false,
  protectedFingerprint:after.protectedFingerprint,metadataRewritten:false,groupCreated:false,reviewSubmitted:false,inviteSent:false};
}
export function validResumeDispatch(e=process.env){
 return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+BRANCH&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&
 /^[0-9a-f]{40}$/.test(e.GITHUB_SHA??'')&&e.GITHUB_SHA===e.PILOT_RESUME_EXPECTED_SHA&&e.GITHUB_SHA===e.PILOT_RESUME_CI_VERIFIED_SHA&&
 e.PILOT_RESUME_APPROVED==='true'&&e.PILOT_UPLOAD_VERIFIED==='true'&&e.PILOT_RESUME_GROUP===GROUP_ID&&e.PILOT_APPLE_BASELINE===BASELINE;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  ok(validResumeDispatch(),'EXACT_DISPATCH_NOT_AUTHORIZED');
  console.log(JSON.stringify(await attachOnly({approved:true,uploadVerified:true,expectedGroup:process.env.PILOT_RESUME_GROUP,baseline:process.env.PILOT_APPLE_BASELINE})));
 }catch(e){const h=String(e?.message).match(/HTTP (\d{3})$/);console.error('Resume stopped: '+(h?'HTTP '+h[1]:/^[A-Z_]+$/.test(String(e?.message))?e.message:'UNKNOWN_BLOCKER'));process.exitCode=1;}
}
