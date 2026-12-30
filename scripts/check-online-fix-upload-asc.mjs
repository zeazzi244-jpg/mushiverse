// GET-only checks around an App Store-eligible upload. Never assigns beta
// testers, edits app versions, submits for review or releases anything.
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {appendFileSync} from 'node:fs';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {onlineFixMode} from './check-online-fix-upload-guard.mjs';
const OWNER_BUILD='19541',OWNER_ID='5ab5075f-e5d2-4448-b14f-2c4100a0d55a';
const MARKETING_VERSION='1.0.13', EXTERNAL_GROUP='cb853442-17aa-45f3-82a7-cf927b7d9fd8', EXTERNAL_BUILD='03885c47-8d45-4c3b-9b89-88181fb18d9c';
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
  {'fields[betaGroups]':'name,isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled,publicLink'},read);
 if(!groups.length||new Set(groups.map(g=>g.id)).size!==groups.length)throw Error('Incomplete owner distribution groups.');
 let external=0;
 for(const group of groups){
  const a=group.attributes;
  if(typeof a?.isInternalGroup!=='boolean'||![false,null,undefined].includes(a.publicLinkEnabled)||![null,undefined,''].includes(a.publicLink))throw Error('Unknown or public group distribution.');
  const members=await all('betaGroups/'+group.id+'/betaTesters',{'fields[betaTesters]':'email,inviteType'},read);
  if(a.isInternalGroup){
   if(typeof a.hasAccessToAllBuilds!=='boolean')throw Error('Unknown internal automatic build access.');
   if(members.length!==1||address(members[0].attributes?.email)!==holder)throw Error('Unexpected internal audience.');
  }else{
   external++;
   if(group.id!==EXTERNAL_GROUP||a.name!=='MUSHIVERSE Online Pilot 18241'||a.publicLinkEnabled!==false||![false,null].includes(a.hasAccessToAllBuilds)||members.length!==2||new Set(members.map(x=>x.id)).size!==2||members.some(x=>!address(x.attributes?.email)))throw Error('Existing closed friend pilot audience changed.');
   const ids=await groupBuilds(group.id,read);
   if(ids.length!==1||ids[0]!==EXTERNAL_BUILD)throw Error('Friend pilot build relationships changed.');
  }
 }
 if(external!==1)throw Error('Expected one existing closed friend pilot.');
 const pilot=await read('builds/'+EXTERNAL_BUILD+'/buildBetaDetail');
 if(pilot?.data?.attributes?.autoNotifyEnabled!==false)throw Error('Friend pilot automatic notification enabled.');
 if((await all('builds/'+EXTERNAL_BUILD+'/relationships/individualTesters',{},read)).length)throw Error('Friend pilot individual tester exists.');
 return groups;
}
async function existingBuild(number,audience,version,read){
 const builds=await all('builds',{'filter[app]':APP_ID,'filter[version]':number,
  'fields[builds]':'version,processingState,buildAudienceType,expired'},read);
 if(builds.length!==1||builds[0].attributes?.version!==number||
  builds[0].attributes.processingState!=='VALID'||builds[0].attributes.expired!==false||
  builds[0].attributes.buildAudienceType!==audience)
  throw Error('Apple has not confirmed the exact active build and audience.');
 const build=builds[0];
 const pre=await read('builds/'+build.id+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');
 if(pre?.data?.attributes?.version!==version||pre.data.attributes.platform!=='IOS')
  throw Error('Apple marketing version does not match the confirmed app.');
 return build;
}
async function groupBuilds(id,read){
 let builds;
 try{builds=await all('betaGroups/'+id+'/builds',{'fields[builds]':'version'},read);}
 catch(e){if(!/HTTP (403|404)$/.test(String(e?.message)))throw e;builds=await all('betaGroups/'+id+'/relationships/builds',{},read);}
 const ids=builds.map(x=>x.id).sort();
 if(new Set(ids).size!==ids.length)throw Error('Duplicate group relationship.');
 return ids;
}
async function memberships(build,groups,read){
 if((await all('builds/'+build.id+'/relationships/individualTesters',{},read)).length)throw Error('Unexpected individually assigned beta tester.');
 const assigned=[];
 for(const group of groups)if((await groupBuilds(group.id,read)).includes(build.id)){
  if(group.attributes.isInternalGroup!==true)throw Error('Candidate build must not join the external group.');
  assigned.push(group.id);
 }
 return assigned;
}
async function groupHash(groups,read,candidate){
 const rows=[];
 for(const g of groups){
  const ids=await groupBuilds(g.id,read);
  if(candidate&&ids.includes(candidate)){
   if(g.attributes.isInternalGroup!==true||g.attributes.hasAccessToAllBuilds!==true)throw Error('Unexpected automatic owner relationship after upload.');
  }
  const members=await all('betaGroups/'+g.id+'/betaTesters',{'fields[betaTesters]':'email,inviteType'},read);
  rows.push([g.id,g.attributes.name,g.attributes.isInternalGroup,g.attributes.hasAccessToAllBuilds,g.attributes.publicLinkEnabled??null,ids.filter(x=>x!==candidate),members.map(x=>[x.id,createHash('sha256').update(address(x.attributes?.email)??'').digest('hex'),x.attributes?.inviteType??null]).sort()]);
 }
 return createHash('sha256').update(JSON.stringify(rows.sort((a,b)=>a[0].localeCompare(b[0])))).digest('hex');
}
async function appVersions(read){
 const rows=await all('apps/'+APP_ID+'/appStoreVersions',
  {'fields[appStoreVersions]':'versionString,platform,appStoreState,appVersionState,releaseType'},read);
 if(!rows.length)throw Error('App Store version state unavailable.');
 const target=rows.filter(v=>v.attributes?.platform==='IOS'&&v.attributes.versionString===MARKETING_VERSION);
 if(target.length)throw Error('A public 1.0.13 App Store version exists; upload-only preparation stops.');
 const current=rows.filter(v=>v.id==='ad159757-29ff-4e8d-8d7e-cce53e4ab776'&&v.attributes?.versionString==='1.0.12'&&v.attributes?.platform==='IOS'&&v.attributes?.releaseType==='MANUAL'&&(v.attributes.appVersionState??v.attributes.appStoreState)==='READY_FOR_DISTRIBUTION');
 if(current.length!==1)throw Error('Expected released 1.0.12 version not verified.');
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
  if(link.data?.id===EXTERNAL_BUILD)throw Error('Friend pilot is attached to an App Store version.');
  if(item.id===current[0].id&&link.data?.id!=='6ba8b716-93a0-42a6-bac2-5510e9f50866')throw Error('Released 1.0.12 attachment changed.');
  attachmentRows.push([item.id,item.attributes.versionString,item.attributes.appVersionState??item.attributes.appStoreState,item.attributes.releaseType??null,link.data?.id??null]);
 }
 const attachmentHash=createHash('sha256').update(JSON.stringify(attachmentRows.sort((a,b)=>a[0].localeCompare(b[0])))).digest('hex');
 return {attachmentHash,targetExists:target.length===1,olderApprovedUnreleased:rows.some(v=>v.attributes?.platform==='IOS'&&
  v.attributes.versionString==='1.0.10'&&[v.attributes.appVersionState,v.attributes.appStoreState].includes('PENDING_DEVELOPER_RELEASE'))};
}
export async function verifyOnlineFixASC({env=process.env,mode,get=apple}){
 if(!onlineFixMode(env,{proof:true})||!['pre','post'].includes(mode))
  throw Error('Exact review guard proof required for Apple checks.');
 // This callback is intentionally restricted to GET for every request.
 const read=path=>get(path,'GET');
 const groups=await ownerAudience(read);
 const internal=await existingBuild(OWNER_BUILD,'INTERNAL_ONLY','1.0.12',read);
 if(internal.id!==OWNER_ID)throw Error('Baseline build ID mismatch.');
 const detail=await read('builds/'+internal.id+'/buildBetaDetail');
 if(detail?.data?.attributes?.internalBuildState!=='IN_BETA_TESTING'||
  detail.data.attributes.externalBuildState!=='NOT_APPLICABLE'||(await memberships(internal,groups,read)).length!==1)
  throw Error('The confirmed internal build is not active in an owner-only group.');
 const versions=await appVersions(read);
 if(env.ONLINE_FIX_ASC_ATTACHMENTS_SHA&&env.ONLINE_FIX_ASC_ATTACHMENTS_SHA!==versions.attachmentHash)throw Error('Existing App Store version/build associations changed; stop.');
 let candidateId=null;
 if(!buildFormat.test(env.SIGNED_BUILD_NUMBER??'')||Number(env.SIGNED_BUILD_NUMBER)<=Number(OWNER_BUILD))throw Error('Unexpected candidate build identity.');
 if(mode==='pre'){
  const matches=await all('builds',{'filter[app]':APP_ID,'filter[version]':env.SIGNED_BUILD_NUMBER,'fields[builds]':'version'},read);
  if(matches.length)throw Error('Candidate build already exists; no re-upload.');
 }
 if(mode==='post'){
  if(!env.ONLINE_FIX_ASC_ATTACHMENTS_SHA)throw Error('Missing pre-upload App Store association proof.');
  if(!buildFormat.test(env.SIGNED_BUILD_NUMBER??'')||Number(env.SIGNED_BUILD_NUMBER)<=Number(OWNER_BUILD))
   throw Error('Unexpected candidate build identity.');
  const candidate=await existingBuild(env.SIGNED_BUILD_NUMBER,'APP_STORE_ELIGIBLE',MARKETING_VERSION,read);
  candidateId=candidate.id;
  if((await memberships(candidate,groups,read)).length!==1)throw Error('Candidate is not in the expected singleton owner group.');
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
 const relationships=await groupHash(groups,read,candidateId);
 if(env.ONLINE_FIX_ASC_GROUPS_SHA&&env.ONLINE_FIX_ASC_GROUPS_SHA!==relationships)throw Error('Existing group relationships changed; stop.');
 if(mode==='post'&&!env.ONLINE_FIX_ASC_GROUPS_SHA)throw Error('Missing pre-upload group proof.');
 return {mode,groupHash:relationships,attachmentHash:versions.attachmentHash,olderApprovedUnreleased:versions.olderApprovedUnreleased,ownerOnly:true,existingClosedGroupTesterCount:2,
  reviewedBuildAttached:false,...(mode==='post'?{buildAudience:'APP_STORE_ELIGIBLE',version:MARKETING_VERSION,build:env.SIGNED_BUILD_NUMBER,candidateId}:{})};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  const result=await verifyOnlineFixASC({mode:process.argv[2]});
  if(result.mode==='pre'&&process.env.GITHUB_ENV&&!process.env.ONLINE_FIX_ASC_ATTACHMENTS_SHA)appendFileSync(process.env.GITHUB_ENV,'ONLINE_FIX_ASC_ATTACHMENTS_SHA='+result.attachmentHash+'\nONLINE_FIX_ASC_GROUPS_SHA='+result.groupHash+'\n');
  console.log(JSON.stringify(result));
  console.log(result.olderApprovedUnreleased?'Older 1.0.10 approval remains unreleased; no version action taken.':
   'No unreleased 1.0.10 approval found; no version action taken.');
 }catch(e){
  const http=String(e?.message).match(/HTTP (\d{3})$/);
  console.error(http?'Review candidate preflight blocked by Apple HTTP '+http[1]:String(e?.message||'Review candidate verification failed.'));
  process.exitCode=1;
 }
}
