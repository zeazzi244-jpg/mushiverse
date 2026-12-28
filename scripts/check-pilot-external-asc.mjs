// GET-only checks around an App Store-eligible upload. Never assigns beta
// testers, edits app versions, submits for review or releases anything.
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {appendFileSync} from 'node:fs';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {pilotExternalMode,PILOT_MARKETING_VERSION} from './check-pilot-external-guard.mjs';
const APP_ID='6826061606',BUNDLE='com.rikuto.mushiverse';
const buildFormat=/^[1-9][0-9]{0,9}$/;
const address=s=>typeof s==='string'&&s.includes('@')?s.trim().toLowerCase():null;

async function ownerAudience(read){
 const apps=await all('apps',{'filter[bundleId]':BUNDLE,'fields[apps]':'bundleId'},read);
 if(apps.length!==1||apps[0].id!==APP_ID||apps[0].attributes?.bundleId!==BUNDLE)
  throw Error('Unexpected Apple app identity.');
 const holders=(await all('users',{'fields[users]':'username,roles'},read)).filter(u=>u.attributes?.roles?.includes('ACCOUNT_HOLDER'));
 if(holders.length!==1||!address(holders[0].attributes?.username))throw Error('Owner identity unavailable.');
 const holder=address(holders[0].attributes.username);
 const groups=await all('apps/'+APP_ID+'/betaGroups',
  {'fields[betaGroups]':'isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled,publicLink'},read);
 if(!groups.length||new Set(groups.map(g=>g.id)).size!==groups.length)throw Error('Incomplete owner distribution groups.');
 for(const group of groups){
  const a=group.attributes;
  if(a?.isInternalGroup!==true||typeof a.hasAccessToAllBuilds!=='boolean'||
   ![false,null,undefined].includes(a.publicLinkEnabled)||![null,undefined,''].includes(a.publicLink))
   throw Error('External or public TestFlight distribution is not allowed.');
  const members=await all('betaGroups/'+group.id+'/betaTesters',{'fields[betaTesters]':'email,inviteType'},read);
  if(members.length!==1||address(members[0].attributes?.email)!==holder)
   throw Error('TestFlight groups must contain only the Account Holder.');
 }
 return groups;
}
async function existingBuild(number,audience,read){
 const builds=await all('builds',{'filter[app]':APP_ID,'filter[version]':number,
  'fields[builds]':'version,processingState,buildAudienceType,expired'},read);
 if(builds.length!==1||builds[0].attributes?.version!==number||
  builds[0].attributes.processingState!=='VALID'||builds[0].attributes.expired!==false||
  builds[0].attributes.buildAudienceType!==audience)
  throw Error('Apple has not confirmed the exact active build and audience.');
 const build=builds[0];
 const pre=await read('builds/'+build.id+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');
 if(pre?.data?.attributes?.version!==PILOT_MARKETING_VERSION||pre.data.attributes.platform!=='IOS')
  throw Error('Apple marketing version does not match the confirmed app.');
 return build;
}
async function memberships(build,groups,read){
 if((await all('builds/'+build.id+'/relationships/individualTesters',{},read)).length)
  throw Error('Unexpected individually assigned beta tester.');
 let assigned=false;
 for(const group of groups){
  let builds;
  try{builds=await all('betaGroups/'+group.id+'/builds',{'fields[builds]':'version'},read);}
  catch(e){
   if(!/HTTP (403|404)$/.test(String(e?.message)))throw e;
   builds=await all('betaGroups/'+group.id+'/relationships/builds',{},read);
  }
  if(builds.some(row=>row.id===build.id))assigned=true;
 }
 return assigned;
}
async function appVersions(read){
 const rows=await all('apps/'+APP_ID+'/appStoreVersions',
  {'fields[appStoreVersions]':'versionString,platform,appStoreState,appVersionState,releaseType'},read);
 if(!rows.length)throw Error('App Store version state unavailable.');
 const target=rows.filter(v=>v.attributes?.platform==='IOS'&&v.attributes.versionString===PILOT_MARKETING_VERSION);
 if(target.length>1)throw Error('Ambiguous App Store version.');
 if(target.length){
  const item=target[0],a=item.attributes;
  const state=a.appVersionState??a.appStoreState;
  if(!['PREPARE_FOR_SUBMISSION','DEVELOPER_REJECTED'].includes(state)||a.releaseType!=='MANUAL')
   throw Error('Existing review candidate version is not an idle manual draft.');
  const link=await read('appStoreVersions/'+item.id+'/relationships/build');
  if(link?.data!==null)throw Error('The draft already has an attached build.');
 }
 const attachmentRows=[];
 for(const item of rows.filter(v=>v.attributes?.platform==='IOS')){
  const link=await read('appStoreVersions/'+item.id+'/relationships/build');
  if(link?.data!==null&&(typeof link?.data?.id!=='string'||link.data.type!=='builds'))throw Error('App Store build attachment cannot be verified.');
  attachmentRows.push([item.id,item.attributes.versionString,link.data?.id??null]);
 }
 const attachmentHash=createHash('sha256').update(JSON.stringify(attachmentRows.sort((a,b)=>a[0].localeCompare(b[0])))).digest('hex');
 return {attachmentHash,targetExists:target.length===1,olderApprovedUnreleased:rows.some(v=>v.attributes?.platform==='IOS'&&
  v.attributes.versionString==='1.0.10'&&[v.attributes.appVersionState,v.attributes.appStoreState].includes('PENDING_DEVELOPER_RELEASE'))};
}
export async function verifyPilotExternalASC({env=process.env,mode,get=apple}){
 if(!pilotExternalMode(env,{requireGuard:true})||!['pre','post'].includes(mode))
  throw Error('Exact review guard proof required for Apple checks.');
 // This callback is intentionally restricted to GET for every request.
 const read=path=>get(path,'GET');
 const groups=await ownerAudience(read);
 const internal=await existingBuild(env.VERIFIED_INTERNAL_BUILD,'INTERNAL_ONLY',read);
 const detail=await read('builds/'+internal.id+'/buildBetaDetail');
 if(detail?.data?.attributes?.internalBuildState!=='IN_BETA_TESTING'||
  detail.data.attributes.externalBuildState!=='NOT_APPLICABLE'||!(await memberships(internal,groups,read)))
  throw Error('The confirmed internal build is not active in an owner-only group.');
 const versions=await appVersions(read);
 if(env.PILOT_ASC_ATTACHMENTS_SHA&&env.PILOT_ASC_ATTACHMENTS_SHA!==versions.attachmentHash)throw Error('Existing App Store version/build associations changed; stop.');
 if(mode==='post'){
  if(!env.PILOT_ASC_ATTACHMENTS_SHA)throw Error('Missing pre-upload App Store association proof.');
  if(!buildFormat.test(env.SIGNED_BUILD_NUMBER??'')||Number(env.SIGNED_BUILD_NUMBER)<=Number(env.VERIFIED_INTERNAL_BUILD))
   throw Error('Unexpected candidate build identity.');
  const candidate=await existingBuild(env.SIGNED_BUILD_NUMBER,'APP_STORE_ELIGIBLE',read);
  await memberships(candidate,groups,read);
  const beta=await read('builds/'+candidate.id+'/relationships/betaAppReviewSubmission');
  if(beta?.data!==null)throw Error('Candidate already has a TestFlight beta review submission.');
  try{
   const attached=await read('builds/'+candidate.id+'/relationships/appStoreVersion');
   if(attached?.data!==null)throw Error('Candidate must not be attached to an App Store version.');
  }catch(e){
   // A missing relationship can be 404. It is only acceptable after the
   // complete app-version list confirmed there is no matching version,
   // never as a way to ignore unauthorized or unknown API results.
   if(!/HTTP 404$/.test(String(e?.message))||versions.targetExists)throw e;
  }
 }
 return {mode,attachmentHash:versions.attachmentHash,olderApprovedUnreleased:versions.olderApprovedUnreleased,ownerOnly:true,
  reviewedBuildAttached:false,...(mode==='post'?{buildAudience:'APP_STORE_ELIGIBLE'}:{})};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  const result=await verifyPilotExternalASC({mode:process.argv[2]});
  if(result.mode==='pre'&&process.env.GITHUB_ENV&&!process.env.PILOT_ASC_ATTACHMENTS_SHA)appendFileSync(process.env.GITHUB_ENV,'PILOT_ASC_ATTACHMENTS_SHA='+result.attachmentHash+'\n');
  console.log(result.mode==='pre'?'Apple upload-only audience and confirmed internal build verified.':
   'Apple confirmed APP_STORE_ELIGIBLE candidate, no external testers, beta review or App Store review attachment.');
  console.log(result.olderApprovedUnreleased?'Older 1.0.10 approval remains unreleased; no version action taken.':
   'No unreleased 1.0.10 approval found; no version action taken.');
 }catch(e){
  const http=String(e?.message).match(/HTTP (\d{3})$/);
  console.error(http?'Review candidate preflight blocked by Apple HTTP '+http[1]:String(e?.message||'Review candidate verification failed.'));
  process.exitCode=1;
 }
}
