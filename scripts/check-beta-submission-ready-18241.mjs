// Read-only exact 18241 readiness proof. Does not request demo password.
// Account name is verified against a digest originating from the dedicated DB row; never print it.
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {auditBetaReview,APP,BUILD,BUILD_ID} from './audit-beta-partial-18241.mjs';
export const BRANCH='dev/rikuto2-review-beta-submit-18241-20261229',
 GROUP_ID='cb853442-17aa-45f3-82a7-cf927b7d9fd8',GROUP_NAME='MUSHIVERSE Online Pilot 18241',
 BASELINE='da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973';
const DEMO_NAME_DIGEST='4a5cb76ff028e6153abb7117af56b2caa9b2e4b4f7e082320cebaaa51e857444';
const CONTACT=['contactFirstName','contactLastName','contactPhone','contactEmail'];
const fields=CONTACT.join('%2C');
const present=x=>typeof x==='string'&&x.trim().length>0;
const ok=(x,m)=>{if(!x)throw Error(m)};
async function contactSource(read){
 const b=await all('builds',{'filter[app]':APP,'filter[version]':'16841','fields[builds]':'version'},read);
 ok(b.length===1&&b[0].attributes?.version==='16841','OLD_BUILD_UNVERIFIED');
 const versions=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform'},read);
 const matches=[];
 for(const v of versions.filter(x=>x.attributes?.platform==='IOS')){
  if((await read('appStoreVersions/'+v.id+'/relationships/build')).data?.id===b[0].id)matches.push(v);
 }
 ok(matches.length===1&&matches[0].attributes.versionString==='1.0.11','OLD_VERSION_UNVERIFIED');
 return (await read('appStoreVersions/'+matches[0].id+'/appStoreReviewDetail?fields%5BappStoreReviewDetails%5D='+fields)).data?.attributes;
}
export async function auditSubmissionReadiness({get=apple,uploadVerified=false,approvedOwner18641=false,approvedOwner18741=false,approvedOwner18841=false,approvedGeneral19041=false,approvedGeneralReview=false,approvedOwner19541=false}={}){
 const read=p=>get(p,'GET');
 const state=await auditBetaReview({get,uploadVerified,approvedOwner18641,approvedOwner18741,approvedOwner18841,approvedGeneral19041,approvedGeneralReview,approvedOwner19541});
 const current=(await read('apps/'+APP+'/betaAppReviewDetail?fields%5BbetaAppReviewDetails%5D='+fields+'%2CdemoAccountRequired%2CdemoAccountName')).data?.attributes;
 const old=await contactSource(read);
 const normalized=present(current?.demoAccountName)?current.demoAccountName.trim().toLowerCase():null;
 const demoNameMatches=!!normalized&&createHash('sha256').update(normalized).digest('hex')===DEMO_NAME_DIGEST;
 const contactsMatch=CONTACT.every(k=>present(old?.[k])&&present(current?.[k])&&old[k]===current[k]);
 return {...state,demoRequired:typeof current?.demoAccountRequired==='boolean'?current.demoAccountRequired:null,demoNameMatches,
  demoNamePresent:!!normalized,contactsMatch,passwordFieldRead:false,actualPasswordAuthVerified:false};
}
export function assertReadyForSubmission(a,{baseline=BASELINE,ownerCredentialRegistered=false,ordinaryDedicatedAccountVerified=false}={}){
 ok(ownerCredentialRegistered===true&&ordinaryDedicatedAccountVerified===true,'DEDICATED_OWNER_CONFIRMATION_REQUIRED');
 ok(a?.build===BUILD&&a.buildIdMatches===true&&a.uploadVerified===true&&a.reviewState==='READY_FOR_BETA_SUBMISSION'&&a.alreadySubmitted===false,
 'EXACT_BUILD_OR_REVIEW_STATE');
 ok(a.autoNotify===false&&a.ownerOnlyInternal===true&&a.noIndividualAssignments===true&&a.noCandidateAppStoreAttachment===true&&a.exportComplianceKnown===true,
 'UNSAFE_AUDIENCE');
 ok(a.contactComplete===true&&a.contactsMatch===true&&a.demoRequired===true&&a.demoNameMatches===true,'REVIEW_CREDENTIAL_OR_CONTACT_NOT_VERIFIED');
 ok(a.localizationsComplete===true&&a.whatToTestComplete===true&&a.appLocalizationCount===2&&a.buildLocalizationCount===2&&
 JSON.stringify([...a.appLocales].sort())===JSON.stringify(['en-US','ja'])&&JSON.stringify([...a.buildLocales].sort())===JSON.stringify(['en-US','ja']),'REVIEW_LOCALIZATIONS_INCOMPLETE');
 ok(a.protectedFingerprint===baseline&&a.protectedVersionCount===11&&a.protectedInternalGroupCount===1,'PROTECTED_STATE_CHANGED');
 ok(a.externalGroupCount===1&&a.externalTesterCount===0&&a.externalGroups?.length===1,'EXTERNAL_GROUP_COUNT');
 const g=a.externalGroups[0];
 ok(g.id===GROUP_ID&&g.name===GROUP_NAME&&g.isInternalGroup===false&&g.hasAccessToAllBuilds===null&&g.publicLinkEnabled===false&&g.publicLinkPresent===false&&
   g.testerCount===0&&g.otherBuildCount===0&&g.buildCount===1&&g.hasCandidate===true,'EXACT_CLOSED_GROUP_MISMATCH');
 // Actual password sign-in was not tested. This is disclosed; only the operator's
 // explicit credential registration and ordinary account existence proof are used.
 return {ready:true,actualPasswordAuthVerified:false};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/'+BRANCH&&process.env.GITHUB_EVENT_NAME==='push','AUDIT_BRANCH_ONLY');
  const a=await auditSubmissionReadiness({uploadVerified:process.env.PILOT_UPLOAD_VERIFIED==='true'});
  console.log(JSON.stringify(a));
  console.log('GET ONLY. No password requested, no review submission or tester change.');
 }catch(e){console.error(/^[A-Z_]+$/.test(String(e?.message))?e.message:'AUDIT_BLOCKED');process.exitCode=1}
}
