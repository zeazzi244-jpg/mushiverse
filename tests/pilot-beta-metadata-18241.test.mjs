import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareBetaMetadata,LOCALES} from '../scripts/pilot-beta-metadata-18241.mjs';
import {auditBetaReview,APP,BUNDLE,BUILD,BUILD_ID,VERSION,GROUP} from '../scripts/check-pilot-beta-review-18241.mjs';
const obj=(id,attributes)=>({id,attributes}),list=(...data)=>({data});
const oldId='old-16841',versionId='old-version',reviewId='beta-review-id',detailId='beta-detail-id',groupId='new-group';
const contact={contactFirstName:'fixture',contactLastName:'fixture',contactPhone:'0000000000',contactEmail:'fixture@example.invalid'};
function fixture(options={}){
 let review={},notify=true,group=false,attached=false,appLoc=[],buildLoc=[],protectedChanged=false;
 const writes=[],calls=[];
 const request=async(path,method='GET',body)=>{
  calls.push([path,method]);
  const p=new URL('https://fixture.invalid/'+path).pathname.slice(1);
  if(method!=='GET'){
   writes.push([p,method,body]);
   if(options.failAt===p)throw Error('fixture write failure');
   if(p==='betaAppReviewDetails/'+reviewId){assert.equal(method,'PATCH');assert.deepEqual(body.data.attributes,contact);review={...contact};}
   else if(p==='betaAppLocalizations'){assert.equal(method,'POST');assert.equal(body.data.relationships.app.data.id,APP);appLoc.push(obj('app-'+appLoc.length,body.data.attributes))}
   else if(p==='betaBuildLocalizations'){assert.equal(method,'POST');assert.equal(body.data.relationships.build.data.id,BUILD_ID);buildLoc.push(obj('build-'+buildLoc.length,body.data.attributes))}
   else if(p==='buildBetaDetails/'+detailId){assert.equal(method,'PATCH');assert.deepEqual(body.data.attributes,{autoNotifyEnabled:false});notify=false;}
   else if(p==='betaGroups'){assert.equal(method,'POST');assert.deepEqual(body.data.attributes,{name:GROUP,isInternalGroup:false,hasAccessToAllBuilds:false,publicLinkEnabled:false});assert.equal(body.data.relationships.app.data.id,APP);group=true;return {data:obj(groupId,body.data.attributes)}}
   else if(p==='betaGroups/'+groupId+'/relationships/builds'){assert.equal(method,'POST');assert.deepEqual(body,{data:[{type:'builds',id:BUILD_ID}]});attached=true;}
   else throw Error('UNEXPECTED MUTATION');
   if(options.protectChange&&writes.length===1)protectedChanged=true;
   return {data:{id:'fixture-write'}};
  }
  const u=new URL('https://fixture.invalid/'+path);
  if(p==='apps')return list(obj(APP,{bundleId:BUNDLE}));
  if(p==='builds'){
   const n=u.searchParams.get('filter[version]');
   return n==='16841'?list(obj(oldId,{version:'16841'})):list(obj(BUILD_ID,{version:BUILD,processingState:'VALID',expired:false,buildAudienceType:'APP_STORE_ELIGIBLE',usesNonExemptEncryption:false}));
  }
  if(p==='builds/'+BUILD_ID+'/preReleaseVersion')return {data:obj('pre',{version:VERSION,platform:'IOS'})};
  if(p==='builds/'+BUILD_ID+'/buildBetaDetail')return {data:obj(detailId,{autoNotifyEnabled:notify,externalBuildState:'READY_FOR_BETA_SUBMISSION'})};
  if(p==='users')return list(obj('owner',{username:'owner@example.invalid',roles:['ACCOUNT_HOLDER']}));
  if(p==='apps/'+APP+'/betaGroups')return list(obj('internal',{name:'owner-only',isInternalGroup:true,hasAccessToAllBuilds:true,publicLinkEnabled:false}),...(group?[obj(groupId,{name:GROUP,isInternalGroup:false,hasAccessToAllBuilds:false,publicLinkEnabled:false})]:[]));
  if(p==='betaGroups/internal/betaTesters')return list(obj('owner-tester',{email:'owner@example.invalid',inviteType:'EMAIL'}));
  if(p==='betaGroups/internal/builds')return list(obj('existing-internal',{}));
  if(p==='betaGroups/'+groupId+'/betaTesters')return list();
  if(p==='betaGroups/'+groupId+'/builds')return list(...(attached?[obj(BUILD_ID,{version:BUILD})]:[]));
  if(p==='builds/'+BUILD_ID+'/relationships/individualTesters')return list();
  if(p==='apps/'+APP+'/appStoreVersions')return list(obj(versionId,{platform:'IOS',versionString:'1.0.11',appVersionState:'READY_FOR_DISTRIBUTION',releaseType:'MANUAL'}));
  if(p==='appStoreVersions/'+versionId+'/relationships/build')return {data:{type:'builds',id:protectedChanged?'changed':oldId}};
  if(p==='appStoreVersions/'+versionId+'/appStoreReviewDetail'){assert.doesNotMatch(path,/demoAccountName|demoAccountPassword|notes/);return {data:obj('old-review',contact)}}
  if(p==='builds/'+BUILD_ID+'/relationships/betaAppReviewSubmission')return {data:null};
  if(p==='apps/'+APP+'/betaAppLocalizations')return list(...appLoc);
  if(p==='builds/'+BUILD_ID+'/betaBuildLocalizations')return list(...buildLoc);
  if(p==='apps/'+APP+'/betaAppReviewDetail'){assert.doesNotMatch(path,/demoAccountName|demoAccountPassword/);return {data:obj(reviewId,{...review,demoAccountRequired:true})}}
  throw Error('unexpected fixture read');
 };
 const run=async patch=>{
  const before=await auditBetaReview({get:request,uploadVerified:true});
  return prepareBetaMetadata({approved:true,contactReuseApproved:true,dedicatedAccountExistsVerified:true,uploadVerified:true,baseline:before.protectedFingerprint,request,...patch});
 };
 return {writes,calls,run};
}
test('only exact closed group and localized metadata operations; never transfer credentials, submit or invite',async()=>{
 const f=fixture(),r=await f.run();
 assert.equal(f.writes.length,8);
 assert.deepEqual(f.writes.map(x=>x[0]),['betaAppReviewDetails/'+reviewId,'betaAppLocalizations','betaAppLocalizations','betaBuildLocalizations','betaBuildLocalizations','buildBetaDetails/'+detailId,'betaGroups','betaGroups/'+groupId+'/relationships/builds']);
 assert.equal(r.prepared,true);assert.equal(r.dedicatedLoginVerified,false);assert.equal(r.externalTesterCount,0);assert.equal(r.reviewSubmitted,false);
 assert.doesNotMatch(JSON.stringify(f.writes),/demoAccountName|demoAccountPassword|betaAppReviewSubmissions|appStoreVersions|betaTesters/);
 assert.doesNotMatch(JSON.stringify(r),/example\.invalid|fixture/);
 assert.equal(Object.keys(LOCALES).length,2);
});
test('deny missing authorization, credential proof or changed baseline before mutation',async()=>{
 for(const patch of [{approved:false},{contactReuseApproved:false},{dedicatedAccountExistsVerified:false},{uploadVerified:false},{baseline:'wrong'}]){
  const f=fixture();await assert.rejects(f.run(patch));assert.equal(f.writes.length,0);
 }
});
test('stop on first unexpected mutation result/protected state change, no auto retry',async()=>{
 for(const o of [{protectChange:true},{failAt:'betaAppReviewDetails/'+reviewId}]){
  const f=fixture(o);await assert.rejects(f.run());assert.equal(f.writes.length,1);
 }
});
