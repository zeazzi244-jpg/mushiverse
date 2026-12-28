import test from 'node:test';
import assert from 'node:assert/strict';
import {auditBetaReview,auditGeneralReviewContact,assertReady,APP,BUNDLE,VERSION,BUILD,BUILD_ID,GROUP} from '../scripts/check-pilot-beta-review-18241.mjs';
const obj=(id,attributes)=>({id,attributes}),list=(...data)=>({data});
function fixture(options={}){
 const calls=[];
 const owner='owner@example.invalid',demo='dedicated-review@example.invalid';
 const internal=obj('internal',{name:'owner-only',isInternalGroup:true,hasAccessToAllBuilds:true,publicLinkEnabled:false,...options.internal});
 const external=obj('external',{name:GROUP,isInternalGroup:false,hasAccessToAllBuilds:false,publicLinkEnabled:false,...options.group});
 const group=options.closed?[internal,external]:[internal];
 const read=async(path,method)=>{
  calls.push([path,method]);assert.equal(method,'GET');
  const u=new URL('https://fixture.invalid/'+path),p=u.pathname.slice(1);
  if(p==='apps')return list(obj(APP,{bundleId:BUNDLE}));
  if(p==='builds')return list(obj(options.wrongBuild?'wrong':BUILD_ID,{version:BUILD,processingState:'VALID',buildAudienceType:'APP_STORE_ELIGIBLE',expired:false,usesNonExemptEncryption:false,...options.build}));
  if(p==='builds/'+BUILD_ID+'/preReleaseVersion')return {data:obj('pre',{version:VERSION,platform:'IOS'})};
  if(p==='builds/'+BUILD_ID+'/buildBetaDetail')return {data:obj('detail',{externalBuildState:'READY_FOR_BETA_SUBMISSION',autoNotifyEnabled:!options.closed,...options.beta})};
  if(p==='users')return list(obj('holder',{username:owner,roles:['ACCOUNT_HOLDER']}));
  if(p==='apps/'+APP+'/betaGroups')return list(...group);
  if(p==='betaGroups/internal/betaTesters')return list(obj('owner',{email:owner,inviteType:'EMAIL'}));
  if(p==='betaGroups/internal/builds')return list(obj('old-build',{version:'18141'}));
  if(p==='betaGroups/external/betaTesters')return list(...(options.testers??[]));
  if(p==='betaGroups/external/builds')return list(obj(options.wrongGroupBuild?'wrong':BUILD_ID,{version:BUILD}));
  if(p==='builds/'+BUILD_ID+'/relationships/individualTesters')return list(...(options.individuals??[]));
  if(p==='apps/'+APP+'/appStoreVersions')return list(obj('version-old',{platform:'IOS',versionString:'1.0.11',appVersionState:'READY_FOR_DISTRIBUTION',releaseType:'MANUAL'}));
  if(p==='appStoreVersions/version-old/relationships/build')return {data:{id:options.attached??'old-16841',type:'builds'}};
  if(p==='builds/'+BUILD_ID+'/relationships/betaAppReviewSubmission')return {data:options.submitted?{id:'existing'}:null};
  if(p==='apps/'+APP+'/betaAppLocalizations')return list(obj('locale',{locale:'ja',description:options.noDescription?'':'test description',feedbackEmail:'private-feedback@example.invalid'}));
  if(p==='builds/'+BUILD_ID+'/betaBuildLocalizations')return list(obj('what',{locale:'ja',whatsNew:options.noWhatsNew?'':'test instructions'}));
  if(p==='apps/'+APP+'/betaAppReviewDetail')return {data:obj('review',{contactFirstName:'private-name',contactLastName:'private-surname',contactPhone:'private-phone',contactEmail:'private-contact@example.invalid',demoAccountRequired:true,demoAccountName:demo,demoAccountPassword:'private-secret',...options.review})};
  throw Error('unexpected fixture endpoint');
 };
 return {calls,audit:()=>auditBetaReview({get:read,uploadVerified:!options.noUploadProof})};
}
test('GET-only preflight sees existing no group/notify enabled and no private field values leave audit',async()=>{
 const f=fixture(),a=await f.audit();
 assert.equal(a.externalGroupCount,0);assert.equal(a.autoNotify,true);assert.equal(a.demoCredentialFieldsRead,false);
 assert.ok(f.calls.every(([,m])=>m==='GET'));assert.doesNotMatch(JSON.stringify(a),/private-|example\.invalid/);
 assert.throws(()=>assertReady(a,{approvedDedicatedDemo:true,demoMetadataVerified:true,expectedBaseline:a.protectedFingerprint}),/GROUP_OR_NOTIFY/);
});
test('closed, empty exact group and complete metadata still need verified dedicated auth and protected baseline',async()=>{
 const a=await fixture({closed:true}).audit();
 assert.throws(()=>assertReady(a,{expectedBaseline:a.protectedFingerprint}),/DEDICATED/);
 assert.throws(()=>assertReady(a,{approvedDedicatedDemo:true,expectedBaseline:a.protectedFingerprint}),/DEDICATED/);
 assert.throws(()=>assertReady(a,{approvedDedicatedDemo:true,demoMetadataVerified:true,expectedBaseline:'wrong'}),/PROTECTED/);
 const plan=assertReady(a,{approvedDedicatedDemo:true,demoMetadataVerified:true,expectedBaseline:a.protectedFingerprint});
 assert.deepEqual(plan.reviewSubmissionPlan,{endpoint:'betaAppReviewSubmissions',method:'POST',body:{data:{type:'betaAppReviewSubmissions',relationships:{build:{data:{type:'builds',id:BUILD_ID}}}}}});
 const before=await fixture().audit();assert.equal(before.protectedFingerprint,a.protectedFingerprint);
 for(const options of [{noDescription:true},{noWhatsNew:true},{review:{contactPhone:''}},{review:{demoAccountRequired:null}},{submitted:true},{beta:{autoNotifyEnabled:true}},{build:{usesNonExemptEncryption:null}},{individuals:[obj('other',{})]},{noUploadProof:true}]){
  const x=await fixture({closed:true,...options}).audit();
  assert.throws(()=>assertReady(x,{approvedDedicatedDemo:true,demoMetadataVerified:true,expectedBaseline:x.protectedFingerprint}),undefined,JSON.stringify(options));
 }
 const guest=await fixture({closed:true,review:{demoAccountRequired:false,demoAccountName:'',demoAccountPassword:''}}).audit();
 assert.throws(()=>assertReady(guest,{expectedBaseline:guest.protectedFingerprint}),/DEDICATED/);
 assert.equal(assertReady(guest,{approvedGuestReview:true,expectedBaseline:guest.protectedFingerprint}).ready,true);
});
test('wrong build, open public link, unapproved group/testers and App Store attachment are hard denied',async()=>{
 for(const options of [{wrongBuild:true},{build:{expired:true}},{build:{buildAudienceType:'INTERNAL_ONLY'}},{group:{publicLinkEnabled:true}},{group:{publicLink:'https://public.invalid'}},{group:{name:'unapproved'}},{testers:[obj('other',{})]},{wrongGroupBuild:true},{attached:BUILD_ID}]){
  await assert.rejects(fixture({closed:true,...options}).audit(),undefined,JSON.stringify(options));
 }
});
\ntest('prior general-contact audit requests no personal login or password or notes',async()=>{
 const calls=[];const get=async(path,method)=>{
  calls.push(path);assert.equal(method,'GET');
  assert.doesNotMatch(path,/demoAccountName|demoAccountPassword|notes/i);
  const p=new URL('https://fixture.invalid/'+path).pathname.slice(1);
  if(p==='builds')return list(obj('old-16841',{version:'16841',processingState:'VALID'}));
  if(p==='apps/'+APP+'/appStoreVersions')return list(obj('version-old',{versionString:'1.0.11',platform:'IOS',appVersionState:'READY_FOR_DISTRIBUTION'}));
  if(p==='appStoreVersions/version-old/relationships/build')return {data:{id:'old-16841',type:'builds'}};
  if(p==='appStoreVersions/version-old/appStoreReviewDetail')return {data:obj('review',{contactFirstName:'private',contactLastName:'private',contactPhone:'private',contactEmail:'private',demoAccountRequired:true})};
  throw Error('unexpected route');
 };
 const a=await auditGeneralReviewContact({get});
 assert.equal(a.sourceFound,true);assert.equal(a.contactComplete,true);assert.equal(a.demoRequired,true);assert.equal(a.credentialFieldsRead,false);
 assert.doesNotMatch(JSON.stringify(a),/private/);
});
