// Exact 18241 Beta App Review GET-only audit / transition guard.
// Never performs any Apple write, beta review submission, group mutation or invitation.
// No credential or contact value is returned, printed or persisted.
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
export const APP='6826061606',BUNDLE='com.rikuto.mushiverse',VERSION='1.0.12',BUILD='18241',
 BUILD_ID='03885c47-8d45-4c3b-9b89-88181fb18d9c',UPLOAD_SHA='c0fa3987aa2bda7a6ee6b2026dd5d835ddc199aa',
 AUDIT_BRANCH='dev/rikuto2-review-beta-partial-audit-18241-20261229',GROUP='MUSHIVERSE Online Pilot 18241';
const present=x=>typeof x==='string'&&x.trim().length>0;
const address=x=>present(x)?x.trim().toLowerCase():null;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sort=x=>[...x].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
const goodId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]+$/.test(x);
const requireTrue=(x,msg)=>{if(!x)throw Error(msg)};

export const OWNER_18641_ID='d832ed88-7b0d-4d22-9fe4-11aab37767b8';
// Compare the actual immutable baseline, subtracting ONLY the one independently
// approved owner-only build relationship. Never rewrite or accept a new baseline.
export function compareOwner18641Delta(groups,versions,{approvedUploadVerified=false,ownerOnlyInternal=false,externalMemberships=0}={}){
 requireTrue(approvedUploadVerified===true&&ownerOnlyInternal===true&&externalMemberships===0,'OWNER_18641_DELTA_NOT_AUTHORIZED');
 requireTrue(groups.length===1&&groups[0][2]===true&&groups[0][6].length===1,'OWNER_18641_GROUP_UNKNOWN');
 requireTrue(groups[0][5].filter(x=>x===OWNER_18641_ID).length===1,'OWNER_18641_MEMBERSHIP_NOT_EXACT');
 requireTrue(!versions.some(v=>v[4]===OWNER_18641_ID),'OWNER_18641_APPSTORE_ATTACHMENT');
 const adjusted=groups.map(g=>g.map((v,i)=>i===5?v.filter(id=>id!==OWNER_18641_ID):v));
 return {protectedFingerprint:hash([sort(adjusted),sort(versions)]),actualProtectedFingerprint:hash([sort(groups),sort(versions)]),approvedOwner18641OnlyCandidate:true,approvedRelationshipCount:1};
}

export const OWNER_18741_ID='24ee6afa-97c5-47cc-a8a5-2e6938852af1';
export const AFTER_18641_FINGERPRINT='2f47ad95410d16d298a3a43a7e880f5efece2fbf2a2cf3c067e2123dce6e0ee3';
// The only permitted newer relationship is 18741 in the identical owner-only group.
// Verify the established intermediate fingerprint as well as the original baseline.
export function compareOwner18741Delta(groups,versions,{approved18641=false,approved18741=false,ownerOnlyInternal=false,externalMemberships18641=0,externalMemberships18741=0,expectedIntermediate=AFTER_18641_FINGERPRINT}={}){
 requireTrue(approved18641&&approved18741&&ownerOnlyInternal&&externalMemberships18641===0&&externalMemberships18741===0,'OWNER_18741_DELTA_NOT_AUTHORIZED');
 requireTrue(groups.length===1&&groups[0][2]===true&&groups[0][6].length===1,'OWNER_18741_GROUP_UNKNOWN');
 requireTrue(groups[0][5].filter(x=>x===OWNER_18741_ID).length===1,'OWNER_18741_MEMBERSHIP_NOT_EXACT');
 requireTrue(!versions.some(v=>v[4]===OWNER_18741_ID),'OWNER_18741_APPSTORE_ATTACHMENT');
 const adjusted=groups.map(g=>g.map((v,i)=>i===5?v.filter(id=>id!==OWNER_18741_ID):v));
 const prior=compareOwner18641Delta(adjusted,versions,{approvedUploadVerified:approved18641,ownerOnlyInternal,externalMemberships:externalMemberships18641});
 requireTrue(prior.actualProtectedFingerprint===expectedIntermediate,'OWNER_18741_INTERMEDIATE_MISMATCH');
 return {...prior,actualProtectedFingerprint:hash([sort(groups),sort(versions)]),approvedOwner18741OnlyCandidate:true,approvedRelationshipCount:2};
}
export const OWNER_18841_ID='e3577b68-55a1-47a6-a234-e2e23ebd839b';
export const AFTER_18741_FINGERPRINT='9d4001826dbc817532458f436c84b2cfcd7d44cdfab2155862181ba6a8693ad0';
// Only the new independently authorized owner build relationship may be removed.
export function compareOwner18841Delta(groups,versions,{approved18641=false,approved18741=false,approved18841=false,ownerOnlyInternal=false,externalMemberships18641=0,externalMemberships18741=0,externalMemberships18841=0,expectedIntermediate18641=AFTER_18641_FINGERPRINT,expectedIntermediate18741=AFTER_18741_FINGERPRINT}={}){
 requireTrue(approved18641&&approved18741&&approved18841&&ownerOnlyInternal&&externalMemberships18641===0&&externalMemberships18741===0&&externalMemberships18841===0,'OWNER_18841_DELTA_NOT_AUTHORIZED');
 requireTrue(groups.length===1&&groups[0][2]===true&&groups[0][6].length===1,'OWNER_18841_GROUP_UNKNOWN');
 requireTrue(groups[0][5].filter(x=>x===OWNER_18841_ID).length===1,'OWNER_18841_MEMBERSHIP_NOT_EXACT');
 requireTrue(!versions.some(v=>v[4]===OWNER_18841_ID),'OWNER_18841_APPSTORE_ATTACHMENT');
 const adjusted=groups.map(g=>g.map((v,i)=>i===5?v.filter(id=>id!==OWNER_18841_ID):v));
 const prior=compareOwner18741Delta(adjusted,versions,{approved18641,approved18741,ownerOnlyInternal,externalMemberships18641,externalMemberships18741,expectedIntermediate:expectedIntermediate18641});
 requireTrue(prior.actualProtectedFingerprint===expectedIntermediate18741,'OWNER_18841_INTERMEDIATE_MISMATCH');
 return {...prior,actualProtectedFingerprint:hash([sort(groups),sort(versions)]),approvedOwner18841OnlyCandidate:true,approvedRelationshipCount:3};
}
export const GENERAL_19041_ID='6ba8b716-93a0-42a6-bac2-5510e9f50866';
export const AFTER_18841_FINGERPRINT='149709dbda782907a88c8e5006dddf287fc634bdd3da10d9c1ac393b13c78651';
// Exact eligible upload-only relationship in the existing automatic owner group;
// do not normalize app-version attachment or any other changed relationship.
export function compareGeneral19041Delta(groups,versions,{approvedGeneral19041=false,externalMemberships19041=0,expectedIntermediate=AFTER_18841_FINGERPRINT,...priorOptions}={}){
 requireTrue(approvedGeneral19041===true&&externalMemberships19041===0&&priorOptions.ownerOnlyInternal===true,'GENERAL_19041_DELTA_NOT_AUTHORIZED');
 requireTrue(groups.length===1&&groups[0][2]===true&&groups[0][3]===true&&groups[0][6].length===1,'GENERAL_19041_GROUP_UNKNOWN');
 requireTrue(groups[0][5].filter(x=>x===GENERAL_19041_ID).length===1,'GENERAL_19041_MEMBERSHIP_NOT_EXACT');
 requireTrue(!versions.some(v=>v[4]===GENERAL_19041_ID),'GENERAL_19041_APPSTORE_ATTACHMENT');
 const adjusted=groups.map(g=>g.map((v,i)=>i===5?v.filter(id=>id!==GENERAL_19041_ID):v));
 const prior=compareOwner18841Delta(adjusted,versions,priorOptions);
 requireTrue(prior.actualProtectedFingerprint===expectedIntermediate,'GENERAL_19041_INTERMEDIATE_MISMATCH');
 return {...prior,actualProtectedFingerprint:hash([sort(groups),sort(versions)]),approvedGeneral19041OnlyCandidate:true,approvedRelationshipCount:4};
}
export const GENERAL_VERSION_ID='ad159757-29ff-4e8d-8d7e-cce53e4ab776';
export const GENERAL_SUBMISSION_ID='1a544437-3792-4e93-a401-0116fe2fb3b3';
export const AFTER_GENERAL_19041_FINGERPRINT='1c867a62f5cf7fdb4fc74b559265f832ea57fe7ceb27a000450d7837d45742b2';
const permittedReviewStates=new Set(['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW','WAITING_FOR_REVIEW','IN_REVIEW','PENDING_DEVELOPER_RELEASE','REJECTED','METADATA_REJECTED','INVALID_BINARY','DEVELOPER_REJECTED']);
export function compareGeneralReviewDelta(groups,versions,{approvedGeneralReview=false,expectedIntermediateReview=AFTER_GENERAL_19041_FINGERPRINT,...priorOptions}={}){
 requireTrue(approvedGeneralReview===true,'GENERAL_REVIEW_DELTA_NOT_AUTHORIZED');
 const targets=versions.filter(v=>v[0]===GENERAL_VERSION_ID);
 requireTrue(targets.length===1&&targets[0][1]===VERSION&&permittedReviewStates.has(targets[0][2])&&targets[0][3]==='MANUAL'&&targets[0][4]===GENERAL_19041_ID,'GENERAL_REVIEW_VERSION_NOT_EXACT');
 const adjusted=versions.map(v=>v[0]===GENERAL_VERSION_ID?[GENERAL_VERSION_ID,VERSION,'PREPARE_FOR_SUBMISSION','MANUAL',null]:v);
 const prior=compareGeneral19041Delta(groups,adjusted,priorOptions);
 requireTrue(prior.actualProtectedFingerprint===expectedIntermediateReview,'GENERAL_REVIEW_INTERMEDIATE_MISMATCH');
 return {...prior,actualProtectedFingerprint:hash([sort(groups),sort(versions)]),approvedGeneralReviewOnly:true,generalVersionState:targets[0][2]};
}
export const OWNER_19541_ID='5ab5075f-e5d2-4448-b14f-2c4100a0d55a';
export const BEFORE_19541_WAITING_FINGERPRINT='458701050c2edc0847110a36da1eaaf4c263e023b12bb6cf3492138d6677fcf2';
// Remove only the newly independently verified singleton automatic owner relationship.
// Earlier general review and four prior relationships are validated by the unchanged chain.
export function compareOwner19541Delta(groups,versions,{approvedOwner19541=false,externalMemberships19541=0,expectedPrior19541=BEFORE_19541_WAITING_FINGERPRINT,...priorOptions}={}){
 requireTrue(approvedOwner19541===true&&priorOptions.approvedGeneralReview===true&&priorOptions.ownerOnlyInternal===true&&externalMemberships19541===0,'OWNER_19541_DELTA_NOT_AUTHORIZED');
 requireTrue(groups.length===1&&groups[0][2]===true&&groups[0][3]===true&&groups[0][6].length===1,'OWNER_19541_GROUP_UNKNOWN');
 requireTrue(groups[0][5].filter(x=>x===OWNER_19541_ID).length===1,'OWNER_19541_MEMBERSHIP_NOT_EXACT');
 requireTrue(!versions.some(v=>v[4]===OWNER_19541_ID),'OWNER_19541_APPSTORE_ATTACHMENT');
 const adjusted=groups.map(g=>g.map((v,i)=>i===5?v.filter(id=>id!==OWNER_19541_ID):v));
 const prior=compareGeneralReviewDelta(adjusted,versions,priorOptions);
 if(prior.generalVersionState==='WAITING_FOR_REVIEW')requireTrue(prior.actualProtectedFingerprint===expectedPrior19541,'OWNER_19541_PREVIOUS_FINGERPRINT_CHANGED');
 return {...prior,actualProtectedFingerprint:hash([sort(groups),sort(versions)]),approvedOwner19541OnlyCandidate:true,approvedRelationshipCount:5};
}
export function assertReady(a,{approvedDedicatedDemo=false,approvedGuestReview=false,demoMetadataVerified=false,expectedBaseline}={}){
 requireTrue(a?.phase==='audit'&&a.build===BUILD&&a.buildIdMatches&&a.uploadVerified,'UNVERIFIED_UPLOAD');
 requireTrue(a.reviewState==='READY_FOR_BETA_SUBMISSION'&&!a.alreadySubmitted,'BETA_STATE_NOT_READY');
 requireTrue(a.exactClosedGroup&&a.externalGroupCount===1&&a.externalTesterCount===0&&!a.autoNotify,'GROUP_OR_NOTIFY_NOT_CLOSED');
 requireTrue(a.noCandidateAppStoreAttachment&&a.noIndividualAssignments&&a.ownerOnlyInternal,'AUDIENCE_NOT_SAFE');
 requireTrue(a.contactComplete&&a.localizationsComplete&&a.whatToTestComplete&&a.exportComplianceKnown,'REVIEW_METADATA_INCOMPLETE');
 // A stored flag/password alone never proves a dedicated reviewer account. Operator must verify ownership and access privately.
 requireTrue(a.demoRequired===true?(demoMetadataVerified===true&&approvedDedicatedDemo===true):
   a.demoRequired===false&&(approvedGuestReview===true||(demoMetadataVerified===true&&approvedDedicatedDemo===true)),
   'DEDICATED_REVIEW_ACCESS_UNVERIFIED');
 requireTrue(typeof expectedBaseline==='string'&&expectedBaseline===a.protectedFingerprint,'PROTECTED_STATE_CHANGED_OR_UNVERIFIED');
 return {ready:true,build:BUILD,reviewSubmissionPlan:{endpoint:'betaAppReviewSubmissions',method:'POST',
  body:{data:{type:'betaAppReviewSubmissions',relationships:{build:{data:{type:'builds',id:BUILD_ID}}}}}}};
}
export async function auditBetaReview({get=apple,uploadVerified=false,groupName=GROUP,approvedOwner18641=false,approvedOwner18741=false,approvedOwner18841=false,approvedGeneral19041=false,approvedGeneralReview=false,approvedOwner19541=false}={}){
 const read=path=>get(path,'GET');
 const apps=await all('apps',{'filter[bundleId]':BUNDLE,'fields[apps]':'bundleId'},read);
 requireTrue(apps.length===1&&apps[0].id===APP&&apps[0].attributes?.bundleId===BUNDLE,'APP_IDENTITY');
 const builds=await all('builds',{'filter[app]':APP,'filter[version]':BUILD,'fields[builds]':'version,processingState,buildAudienceType,expired,usesNonExemptEncryption'},read);
 requireTrue(builds.length===1&&builds[0].id===BUILD_ID&&builds[0].attributes?.version===BUILD&&builds[0].attributes.processingState==='VALID'&&
   builds[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&builds[0].attributes.expired===false,'BUILD_IDENTITY');
 const pre=(await read('builds/'+BUILD_ID+'/preReleaseVersion')).data;
 requireTrue(pre?.attributes?.version===VERSION&&pre.attributes.platform==='IOS','MARKETING_VERSION');
 const beta=(await read('builds/'+BUILD_ID+'/buildBetaDetail')).data?.attributes;
 requireTrue(typeof beta?.autoNotifyEnabled==='boolean'&&present(beta.externalBuildState),'BETA_DETAIL_UNKNOWN');
 const holders=(await all('users',{'fields[users]':'username,roles'},read)).filter(x=>x.attributes?.roles?.includes('ACCOUNT_HOLDER'));
 requireTrue(holders.length===1&&address(holders[0].attributes?.username),'OWNER_IDENTITY');
 const owner=address(holders[0].attributes.username);
 const groups=await all('apps/'+APP+'/betaGroups',{'fields[betaGroups]':'name,isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled,publicLink'},read);
 requireTrue(groups.length&&new Set(groups.map(g=>g.id)).size===groups.length,'GROUP_LIST');
 let externalMemberships18641=0,externalMemberships18741=0,externalMemberships18841=0,externalMemberships19041=0,externalMemberships19541=0;
 let internal=0,ext=0,externalTesterCount=0,exactClosedGroup=false,ownerOnlyInternal=true;
 const externalGroups=[];
 const protectedGroups=[];
 for(const group of groups){
  const a=group.attributes;
  requireTrue(typeof a?.isInternalGroup==='boolean'&&present(a.name),'GROUP_IDENTITY');
  const testers=await all('betaGroups/'+group.id+'/betaTesters',{'fields[betaTesters]':'email,inviteType'},read);
  let groupBuilds;
  try{groupBuilds=await all('betaGroups/'+group.id+'/builds',{'fields[builds]':'version'},read)}
  catch(e){if(!/HTTP (403|404)$/.test(String(e?.message)))throw e;groupBuilds=await all('betaGroups/'+group.id+'/relationships/builds',{},read)}
  const ids=sort(groupBuilds.map(b=>b.id));
  requireTrue(new Set(ids).size===ids.length&&new Set(testers.map(t=>t.id)).size===testers.length,'DUPLICATE_GROUP_RELATIONSHIP');
  const noPublic=[false,null,undefined].includes(a.publicLinkEnabled)&&![true].includes(a.publicLinkEnabled)&&[null,undefined,''].includes(a.publicLink);
  if(a.isInternalGroup){
   internal++;ownerOnlyInternal&&=noPublic&&typeof a.hasAccessToAllBuilds==='boolean'&&testers.length===1&&address(testers[0].attributes?.email)===owner;
   // Hash identifiers and membership, never expose addresses. Existing internal build associations must remain byte-stable.
   protectedGroups.push([group.id,a.name,a.isInternalGroup,a.hasAccessToAllBuilds,a.publicLinkEnabled??null,ids,sort(testers.map(t=>[t.id,hash(address(t.attributes?.email)),t.attributes?.inviteType??null]))]);
  }else{
   ext++;externalTesterCount+=testers.length;externalMemberships18641+=ids.filter(id=>id===OWNER_18641_ID).length;externalMemberships18741+=ids.filter(id=>id===OWNER_18741_ID).length;externalMemberships18841+=ids.filter(id=>id===OWNER_18841_ID).length;externalMemberships19041+=ids.filter(id=>id===GENERAL_19041_ID).length;externalMemberships19541+=ids.filter(id=>id===OWNER_19541_ID).length;
   externalGroups.push({id:group.id,name:a.name===groupName?a.name:'UNEXPECTED_NAME',isInternalGroup:a.isInternalGroup,hasAccessToAllBuilds:a.hasAccessToAllBuilds??null,publicLinkEnabled:a.publicLinkEnabled??null,publicLinkPresent:present(a.publicLink),testerCount:testers.length,buildCount:ids.length,hasCandidate:ids.includes(BUILD_ID),otherBuildCount:ids.filter(id=>id!==BUILD_ID).length});
   exactClosedGroup=a.name===groupName&&a.publicLinkEnabled===false&&noPublic&&a.hasAccessToAllBuilds===false&&testers.length===0&&ids.length===1&&ids[0]===BUILD_ID;
  }
 }
 // Audit-only: classify unexpected external state without mutating anything.
 const individuals=await all('builds/'+BUILD_ID+'/relationships/individualTesters',{},read);
 const versions=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform,appVersionState,appStoreState,releaseType'},read);
 requireTrue(versions.length,'APP_STORE_VERSIONS');
 const protectedVersions=[];
 for(const v of versions.filter(x=>x.attributes?.platform==='IOS')){
  const attached=await read('appStoreVersions/'+v.id+'/relationships/build');
  requireTrue(attached?.data===null||(attached?.data?.type==='builds'&&goodId(attached.data.id)),'APP_STORE_ATTACHMENT_UNKNOWN');
  requireTrue(attached.data?.id!==BUILD_ID,'CANDIDATE_APP_STORE_ATTACHED');
  protectedVersions.push([v.id,v.attributes.versionString,v.attributes.appVersionState??v.attributes.appStoreState,v.attributes.releaseType??null,attached.data?.id??null]);
 }
 let owner18641Delta=null;
 requireTrue(!approvedOwner18741||approvedOwner18641,'OWNER_18741_WITHOUT_PREVIOUS_PROOF');
 requireTrue(!approvedOwner18841||approvedOwner18741,'OWNER_18841_WITHOUT_PREVIOUS_PROOF');
 requireTrue(!approvedGeneral19041||approvedOwner18841,'GENERAL_19041_WITHOUT_PREVIOUS_PROOF');
 requireTrue(!approvedGeneralReview||approvedGeneral19041,'GENERAL_REVIEW_WITHOUT_UPLOAD_PROOF');
 requireTrue(!approvedOwner19541||approvedGeneralReview,'OWNER_19541_WITHOUT_PREVIOUS_PROOF');
 if(approvedOwner18641){
  const b=await all('builds',{'filter[app]':APP,'filter[version]':'18641','fields[builds]':'version,processingState,buildAudienceType,expired'},read);
  requireTrue(b.length===1&&b[0].id===OWNER_18641_ID&&b[0].attributes?.version==='18641'&&b[0].attributes.processingState==='VALID'&&b[0].attributes.buildAudienceType==='INTERNAL_ONLY'&&b[0].attributes.expired===false,'OWNER_18641_IDENTITY');
  const p=(await read('builds/'+OWNER_18641_ID+'/preReleaseVersion')).data?.attributes;
  requireTrue(p?.platform==='IOS'&&p.version===VERSION,'OWNER_18641_VERSION');
  const beta18641=(await read('builds/'+OWNER_18641_ID+'/buildBetaDetail')).data?.attributes;
  requireTrue(beta18641?.externalBuildState==='NOT_APPLICABLE'&&beta18641?.internalBuildState==='IN_BETA_TESTING','OWNER_18641_BETA_STATE');
  const individuals18641=await all('builds/'+OWNER_18641_ID+'/relationships/individualTesters',{},read);
  requireTrue(individuals18641.length===0,'OWNER_18641_INDIVIDUAL_ASSIGNMENT');
  if(approvedOwner18741){
   const b2=await all('builds',{'filter[app]':APP,'filter[version]':'18741','fields[builds]':'version,processingState,buildAudienceType,expired'},read);
   requireTrue(b2.length===1&&b2[0].id===OWNER_18741_ID&&b2[0].attributes?.version==='18741'&&b2[0].attributes.processingState==='VALID'&&b2[0].attributes.buildAudienceType==='INTERNAL_ONLY'&&b2[0].attributes.expired===false,'OWNER_18741_IDENTITY');
   const p2=(await read('builds/'+OWNER_18741_ID+'/preReleaseVersion')).data?.attributes;
   requireTrue(p2?.platform==='IOS'&&p2.version===VERSION,'OWNER_18741_VERSION');
   const beta2=(await read('builds/'+OWNER_18741_ID+'/buildBetaDetail')).data?.attributes;
   requireTrue(beta2?.externalBuildState==='NOT_APPLICABLE'&&beta2?.internalBuildState==='IN_BETA_TESTING','OWNER_18741_BETA_STATE');
   const individuals2=await all('builds/'+OWNER_18741_ID+'/relationships/individualTesters',{},read);
   requireTrue(individuals2.length===0,'OWNER_18741_INDIVIDUAL_ASSIGNMENT');
   if(approvedOwner18841){
    const b3=await all('builds',{'filter[app]':APP,'filter[version]':'18841','fields[builds]':'version,processingState,buildAudienceType,expired'},read);
    requireTrue(b3.length===1&&b3[0].id===OWNER_18841_ID&&b3[0].attributes?.version==='18841'&&b3[0].attributes.processingState==='VALID'&&b3[0].attributes.buildAudienceType==='INTERNAL_ONLY'&&b3[0].attributes.expired===false,'OWNER_18841_IDENTITY');
    const p3=(await read('builds/'+OWNER_18841_ID+'/preReleaseVersion')).data?.attributes;
    requireTrue(p3?.platform==='IOS'&&p3.version===VERSION,'OWNER_18841_VERSION');
    const beta3=(await read('builds/'+OWNER_18841_ID+'/buildBetaDetail')).data?.attributes;
    requireTrue(beta3?.externalBuildState==='NOT_APPLICABLE'&&beta3?.internalBuildState==='IN_BETA_TESTING','OWNER_18841_BETA_STATE');
    const individuals3=await all('builds/'+OWNER_18841_ID+'/relationships/individualTesters',{},read);
    requireTrue(individuals3.length===0,'OWNER_18841_INDIVIDUAL_ASSIGNMENT');
    const prior={approved18641:true,approved18741:true,approved18841:true,ownerOnlyInternal,externalMemberships18641,externalMemberships18741,externalMemberships18841};
    if(approvedGeneral19041){
     const b4=await all('builds',{'filter[app]':APP,'filter[version]':'19041','fields[builds]':'version,processingState,buildAudienceType,expired'},read);
     requireTrue(b4.length===1&&b4[0].id===GENERAL_19041_ID&&b4[0].attributes?.version==='19041'&&b4[0].attributes.processingState==='VALID'&&b4[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&b4[0].attributes.expired===false,'GENERAL_19041_IDENTITY');
     const p4=(await read('builds/'+GENERAL_19041_ID+'/preReleaseVersion')).data?.attributes;
     requireTrue(p4?.platform==='IOS'&&p4.version===VERSION,'GENERAL_19041_VERSION');
     const d4=(await read('builds/'+GENERAL_19041_ID+'/buildBetaDetail')).data?.attributes;
     requireTrue(d4?.externalBuildState==='READY_FOR_BETA_SUBMISSION'&&d4?.internalBuildState==='IN_BETA_TESTING','GENERAL_19041_BETA_STATE');
     requireTrue((await all('builds/'+GENERAL_19041_ID+'/relationships/individualTesters',{},read)).length===0,'GENERAL_19041_INDIVIDUAL_ASSIGNMENT');
     requireTrue((await read('builds/'+GENERAL_19041_ID+'/relationships/betaAppReviewSubmission')).data===null,'GENERAL_19041_BETA_REVIEW_ATTACHMENT');
     const prior4={...prior,approvedGeneral19041:true,externalMemberships19041};
     if(approvedGeneralReview){
      const sub=(await read('reviewSubmissions/'+GENERAL_SUBMISSION_ID+'?fields%5BreviewSubmissions%5D=platform%2Cstate')).data;
      requireTrue(sub?.id===GENERAL_SUBMISSION_ID&&sub.attributes?.platform==='IOS'&&['READY_FOR_REVIEW','WAITING_FOR_REVIEW','IN_REVIEW','UNRESOLVED_ISSUES','COMPLETE','CANCELING'].includes(sub.attributes.state),'GENERAL_REVIEW_SUBMISSION_UNKNOWN');
      const items=await all('reviewSubmissions/'+GENERAL_SUBMISSION_ID+'/items',{'fields[reviewSubmissionItems]':'appStoreVersion','include':'appStoreVersion'},read);
      const target=protectedVersions.find(v=>v[0]===GENERAL_VERSION_ID);
      requireTrue((target?.[2]==='PREPARE_FOR_SUBMISSION'&&sub.attributes.state==='READY_FOR_REVIEW'&&items.length===0)||(items.length===1&&items[0].relationships?.appStoreVersion?.data?.type==='appStoreVersions'&&items[0].relationships.appStoreVersion.data.id===GENERAL_VERSION_ID),'GENERAL_REVIEW_ITEM_SCOPE_CHANGED');
      if(approvedOwner19541){
       const b5=await all('builds',{'filter[app]':APP,'filter[version]':'19541','fields[builds]':'version,processingState,buildAudienceType,expired'},read);
       requireTrue(b5.length===1&&b5[0].id===OWNER_19541_ID&&b5[0].attributes?.version==='19541'&&b5[0].attributes.processingState==='VALID'&&b5[0].attributes.buildAudienceType==='INTERNAL_ONLY'&&b5[0].attributes.expired===false,'OWNER_19541_IDENTITY');
       const p5=(await read('builds/'+OWNER_19541_ID+'/preReleaseVersion')).data?.attributes;
       requireTrue(p5?.platform==='IOS'&&p5.version===VERSION,'OWNER_19541_VERSION');
       const d5=(await read('builds/'+OWNER_19541_ID+'/buildBetaDetail')).data?.attributes;
       requireTrue(d5?.externalBuildState==='NOT_APPLICABLE'&&d5?.internalBuildState==='IN_BETA_TESTING','OWNER_19541_BETA_STATE');
       requireTrue((await all('builds/'+OWNER_19541_ID+'/relationships/individualTesters',{},read)).length===0,'OWNER_19541_INDIVIDUAL_ASSIGNMENT');
       owner18641Delta=compareOwner19541Delta(protectedGroups,protectedVersions,{...prior4,approvedGeneralReview:true,approvedOwner19541:true,externalMemberships19541});
      }else owner18641Delta=compareGeneralReviewDelta(protectedGroups,protectedVersions,{...prior4,approvedGeneralReview:true});
     }else owner18641Delta=compareGeneral19041Delta(protectedGroups,protectedVersions,prior4);
    }else owner18641Delta=compareOwner18841Delta(protectedGroups,protectedVersions,prior);
   }else owner18641Delta=compareOwner18741Delta(protectedGroups,protectedVersions,{approved18641:true,approved18741:true,ownerOnlyInternal,externalMemberships18641,externalMemberships18741});
  }else owner18641Delta=compareOwner18641Delta(protectedGroups,protectedVersions,{approvedUploadVerified:true,ownerOnlyInternal,externalMemberships:externalMemberships18641});
 }
 const protectedFingerprint=owner18641Delta?.protectedFingerprint??hash([sort(protectedGroups),sort(protectedVersions)]);
 const linked=(await read('builds/'+BUILD_ID+'/relationships/betaAppReviewSubmission')).data;
 requireTrue(linked===null||goodId(linked?.id),'BETA_SUBMISSION_UNKNOWN');
 const appLoc=await all('apps/'+APP+'/betaAppLocalizations',{'fields[betaAppLocalizations]':'locale,description,feedbackEmail'},read);
 const buildLoc=await all('builds/'+BUILD_ID+'/betaBuildLocalizations',{'fields[betaBuildLocalizations]':'locale,whatsNew'},read);
 // Read this minimum sensitive response only to test existence; no contact/login/password strings leave the function.
 let review;
 try{review=(await read('apps/'+APP+'/betaAppReviewDetail?fields%5BbetaAppReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactPhone%2CcontactEmail%2CdemoAccountRequired')).data?.attributes}catch(e){if(!/HTTP 404$/.test(String(e?.message)))throw e;}
 const localizationsComplete=appLoc.length>0&&appLoc.every(x=>present(x.attributes?.locale)&&present(x.attributes?.description)&&present(x.attributes?.feedbackEmail));
 const whatToTestComplete=buildLoc.length>0&&buildLoc.every(x=>present(x.attributes?.locale)&&present(x.attributes?.whatsNew));
 const demoRequired=typeof review?.demoAccountRequired==='boolean'?review.demoAccountRequired:null;
 return {phase:'audit',build:BUILD,buildIdMatches:true,uploadVerified:uploadVerified===true,
  reviewState:beta.externalBuildState,autoNotify:beta.autoNotifyEnabled,alreadySubmitted:linked!==null,
  externalGroupCount:ext,externalTesterCount,externalGroups,exactClosedGroup,ownerOnlyInternal,noIndividualAssignments:individuals.length===0,
  noCandidateAppStoreAttachment:true,protectedFingerprint,...(owner18641Delta??{}),protectedVersionCount:protectedVersions.length,protectedInternalGroupCount:internal,
  contactComplete:['contactFirstName','contactLastName','contactPhone','contactEmail'].every(k=>present(review?.[k])),
  localizationsComplete,appLocalizationCount:appLoc.length,appLocales:appLoc.map(x=>x.attributes?.locale),whatToTestComplete,buildLocalizationCount:buildLoc.length,buildLocales:buildLoc.map(x=>x.attributes?.locale),
  demoRequired,demoCredentialFieldsRead:false,demoDedicatedIdentityVerified:false,
  exportComplianceKnown:builds[0].attributes.usesNonExemptEncryption===false};
}
// General App Review contact reuse audit: exact previously attached build 16841 only.
// Do not request demo account name/password or notes (which may contain private credentials).
export async function auditGeneralReviewContact({get=apple}={}){
 const read=path=>get(path,'GET');
 const builds=await all('builds',{'filter[app]':APP,'filter[version]':'16841','fields[builds]':'version,processingState'},read);
 if(builds.length!==1||builds[0].attributes?.version!=='16841')return {sourceBuild:'16841',sourceFound:false,contactComplete:false,demoRequired:null,credentialFieldsRead:false};
 const b=builds[0];
 const versions=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform,appVersionState,appStoreState'},read);
 const matching=[];
 for(const v of versions.filter(x=>x.attributes?.platform==='IOS')){
  const link=await read('appStoreVersions/'+v.id+'/relationships/build');
  if(link?.data?.id===b.id)matching.push(v);
 }
 if(matching.length!==1)return {sourceBuild:'16841',sourceFound:false,contactComplete:false,demoRequired:null,credentialFieldsRead:false};
 const v=matching[0];let attrs;
 try{attrs=(await read('appStoreVersions/'+v.id+'/appStoreReviewDetail?fields%5BappStoreReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactPhone%2CcontactEmail%2CdemoAccountRequired')).data?.attributes}
 catch(e){if(!/HTTP 404$/.test(String(e?.message)))throw e;}
 const state=v.attributes.appVersionState??v.attributes.appStoreState;
 return {sourceBuild:'16841',sourceFound:true,sourceVersion:v.attributes.versionString,sourceState:state,
  contactComplete:['contactFirstName','contactLastName','contactPhone','contactEmail'].every(k=>present(attrs?.[k])),
  demoRequired:typeof attrs?.demoAccountRequired==='boolean'?attrs.demoAccountRequired:null,
  credentialFieldsRead:false,dedicatedDemoOwnershipVerified:false};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  requireTrue(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/'+AUDIT_BRANCH&&process.env.GITHUB_EVENT_NAME==='push','AUDIT_BRANCH_ONLY');
  const a=await auditBetaReview({uploadVerified:process.env.PILOT_UPLOAD_VERIFIED==='true'});
  console.log(JSON.stringify(a));
  
  console.log('READ ONLY. No submission, group, invite, app version or review metadata was changed.');
 }catch(e){
  const http=String(e?.message).match(/HTTP (\d{3})$/);
  const category=/^[A-Z_]+$/.test(String(e?.message))?e.message:'AUDIT_UNAVAILABLE';
  console.error('Beta preflight blocked: '+(http?'HTTP '+http[1]:category));process.exitCode=1;
 }
}
