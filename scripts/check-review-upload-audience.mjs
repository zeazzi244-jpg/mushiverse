// Review upload only: GET-only ASC safeguards. No assignments, submissions or release mutations.
import {apple} from './restore-ios-signing.mjs';
import {all,verifyOwnerGroups} from './check-owner-testflight.mjs';
import {reviewModeAllowed,REVIEW_VERSION} from './check-review-upload-validation.mjs';
import {fileURLToPath} from 'node:url';
const APP='6826061606';
const isBuild=x=>typeof x==='string'&&/^[1-9]\d*$/.test(x);
function getOnly(get){return (path,method='GET',body)=>{if(method!=='GET'||body!==undefined)throw Error('Review upload audience verification is read only.');return get(path,'GET');};}
async function groups(get){
 const owner=await verifyOwnerGroups(get);
 const rows=await all('apps/'+APP+'/betaGroups',{'fields[betaGroups]':'isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled'},get);
 const ids=rows.map(g=>g.id);
 if(!rows.length||new Set(ids).size!==ids.length||rows.some(g=>g.attributes?.isInternalGroup!==true||g.attributes?.publicLinkEnabled===true||
   typeof g.attributes?.hasAccessToAllBuilds!=='boolean'||!owner.safe.includes(g.id))||
   owner.safe.length!==rows.length||owner.internal.length!==rows.length)
  throw Error('Review-eligible upload blocked: external or non-owner group present, or audience unavailable.');
 return rows;
}
async function buildByNumber(number,audience,get){
 if(!isBuild(number))throw Error('Invalid review upload build number.');
 const list=await all('builds',{'filter[app]':APP,'filter[version]':number,'fields[builds]':'version,processingState,buildAudienceType,expired,usesNonExemptEncryption'},get);
 const b=list[0],a=b?.attributes;
 if(list.length!==1||a?.version!==number||a.processingState!=='VALID'||a.expired!==false||a.buildAudienceType!==audience||a.usesNonExemptEncryption!==false)
  throw Error('Unexpected or unverified build identity/audience/compliance.');
 const train=await get('builds/'+b.id+'/preReleaseVersion');
 if(train?.data?.attributes?.version!==REVIEW_VERSION||train?.data?.attributes?.platform!=='IOS')throw Error('Unexpected build marketing version or platform.');
 return b;
}
async function memberships(b,rows,get){
 let count=0;
 for(const g of rows){
  let linked;
  try{linked=await all('betaGroups/'+g.id+'/builds',{'fields[builds]':'version'},get);}
  catch(e){if(!/HTTP (403|404)$/.test(String(e?.message)))throw e;linked=await all('betaGroups/'+g.id+'/relationships/builds',{},get);}
  if(linked.some(x=>x.id===b.id))count++;
 }
 const individuals=await all('builds/'+b.id+'/individualTesters',{'fields[betaTesters]':'state'},get);
 if(individuals.length!==0)throw Error('Unexpected individual tester assignment.');
 return count;
}
async function verifyUnchangedStoreVersions(get,unattachedBuild){
 const versions=await all('apps/'+APP+'/appStoreVersions',{'filter[platform]':'IOS','fields[appStoreVersions]':'versionString,appStoreState,releaseType'},get);
 const current=versions.filter(v=>v.attributes?.versionString==='1.0.9'),held=versions.filter(v=>v.attributes?.versionString==='1.0.10');
 if(current.length!==1||held.length!==1||!['READY_FOR_SALE','READY_FOR_DISTRIBUTION'].includes(current[0].attributes.appStoreState)||
   held[0].attributes.appStoreState!=='PENDING_DEVELOPER_RELEASE'||held[0].attributes.releaseType!=='MANUAL'||
   versions.some(v=>v.attributes?.versionString===REVIEW_VERSION))
  throw Error('App Store version state changed; review upload requires a new decision.');
 if(unattachedBuild)for(const v of versions){
  const linked=await get('appStoreVersions/'+v.id+'/build?fields[builds]=version');
  if(!linked||!Object.hasOwn(linked,'data')||linked.data?.id===unattachedBuild)throw Error('Review candidate attachment verification failed.');
 }
}
export async function verifyReviewAudience({env=process.env,postUpload=false,get=apple}={}){
 if(!reviewModeAllowed(env))throw Error('Unexpected review upload mode.');
 const read=getOnly(get),rows=await groups(read);
 await verifyUnchangedStoreVersions(read);
 const prior=await buildByNumber(env.REVIEW_OWNER_BUILD,'INTERNAL_ONLY',read);
 if(!(await memberships(prior,rows,read)))throw Error('Prior owner build assignment not verified.');
 const priorDetail=await read('builds/'+prior.id+'/buildBetaDetail');
 if(priorDetail?.data?.attributes?.internalBuildState!=='IN_BETA_TESTING'||priorDetail?.data?.attributes?.externalBuildState!=='NOT_APPLICABLE')
  throw Error('Prior owner build not confirmed available to the owner-only group.');
 if(!postUpload)return true;
 if(env.SIGNED_MARKETING_VERSION!==REVIEW_VERSION||!isBuild(env.SIGNED_BUILD_NUMBER)||Number(env.SIGNED_BUILD_NUMBER)<=Number(env.REVIEW_OWNER_BUILD))
  throw Error('Unexpected new review build identity.');
 const candidate=await buildByNumber(env.SIGNED_BUILD_NUMBER,'APP_STORE_ELIGIBLE',read);
 await memberships(candidate,rows,read);
 const detail=await read('builds/'+candidate.id+'/buildBetaDetail');
 const ext=detail?.data?.attributes?.externalBuildState;
 if(!['NOT_APPLICABLE','READY_FOR_BETA_SUBMISSION','READY_FOR_BETA_TESTING'].includes(ext))
  throw Error('Upload must not be submitted to external TestFlight review or testing.');
 await verifyUnchangedStoreVersions(read,candidate.id);
 return true;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  if(process.argv.length>3||(process.argv[2]&&process.argv[2]!=='--post-upload'))throw Error('Unexpected audience verification parameter.');
  await verifyReviewAudience({postUpload:process.argv[2]==='--post-upload'});
  console.log(process.argv[2]?'Review upload verified: App Store eligible, no version attachment or external/individual distribution.':'Owner-only review upload audience verified; no distribution change made.');
 }catch(e){
  const status=String(e?.message).match(/HTTP (\d{3})$/)?.[1];
  console.error(status?'Review audience preflight blocked by Apple HTTP '+status:'Review upload audience could not be verified; no Apple changes made.');
  process.exitCode=1;
 }
}
