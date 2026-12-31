// Strict GET-only audience and association audit; this script cannot submit review or invite.
import {createHash} from 'node:crypto';
import {appendFileSync} from 'node:fs';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {pilot20242Mode} from './check-pilot20242-upload-guard.mjs';

const NEW_GENERAL='bdaad45b-c8a0-4d23-8d7b-2320f9c54baa', NEW_VERSION='68c54414-a7ee-4a36-aec5-d5925aa8df78';
const APP='6826061606',OLD='cb853442-17aa-45f3-82a7-cf927b7d9fd8',OLD_BUILD='03885c47-8d45-4c3b-9b89-88181fb18d9c',PILOT='2501575e-7505-4628-8d8d-36d0eec2a48e',PILOT_BUILD='0bc3e730-232d-4cc7-b593-c5b30fc25ef0';
const OWNER_20141='644defb1-1b09-4a45-a5c7-56e75cfadf92';
const PRIOR_KUROMU='66fd1cea-11d5-4566-8bfd-fc5d9233a37a',PRIOR_RECOVERY='9843c0a6-9e79-41b4-9b1e-6d4e35f7104a';
const OWNER_BUILD='482a7de7-19b1-4f46-bf19-51a656293de4',GENERAL_BUILD='650b439c-ed13-4fc7-86ef-b49bad7fc974',GENERAL_VERSION='0bc0ef11-5d80-4944-88b8-503794be553e',GENERAL_SID='bdb526c1-4fc7-4289-8039-b8b6f81633b5',GENERAL_ITEM='YmRiNTI2YzEtNGZjNy00Mjg5LTgwMzktYjhiNmY4MTYzM2I1fDZ8ODk5Mjk5NTc2';
const VERSION_HASH='d191446777317b20b594d03c8c37dc0601c2fbedd0a549a213f64df95e945d1f',PRIOR_GROUP_HASH='32fc3dfbb5e311cd1dea0c6173d43e7d9943fc7360999dedddb4722b56ae758f';
const ok=(v,m)=>{if(!v)throw Error(m)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const address=x=>typeof x==='string'&&x.includes('@')?x.trim().toLowerCase():null;
const emailHash=x=>createHash('sha256').update(address(x)??'').digest('hex');
async function audit(mode){
 ok(pilot20242Mode(process.env,{proof:true})&&['pre','post'].includes(mode),'Upload guard missing');
 const read=p=>apple(p,'GET');
 const data=async p=>(await read(p)).data;
 const list=(p,q={})=>all(p,q,read);
 const f=(type,...cols)=>({['fields['+type+']']:cols.join(',')});
 const apps=await list('apps',{'filter[bundleId]':'com.rikuto.mushiverse',...f('apps','bundleId')});
 ok(apps.length===1&&apps[0].id===APP,'App mismatch');
 const owners=(await list('users',f('users','username','roles'))).filter(x=>x.attributes.roles?.includes('ACCOUNT_HOLDER'));
 ok(owners.length===1&&address(owners[0].attributes.username),'Owner missing');
 const owner=address(owners[0].attributes.username),number=process.env.SIGNED_BUILD_NUMBER;
 ok(/^[0-9]+$/.test(number??'')&&number==='20242','Unexpected build number');
 const builds=await list('builds',{'filter[app]':APP,'filter[version]':number,...f('builds','version','processingState','buildAudienceType','expired')});
 let id=null;
 if(mode==='pre')ok(builds.length===0,'Candidate already exists; no second upload');
 else{
  ok(builds.length===1&&builds[0].attributes.version===number&&builds[0].attributes.processingState==='VALID'&&builds[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&builds[0].attributes.expired===false,'Not verified App Store eligible');
  id=builds[0].id;
  const release=await data('builds/'+id+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');
  ok(release.attributes.version==='1.0.14'&&release.attributes.platform==='IOS','Candidate version mismatch');
  const d=await data('builds/'+id+'/buildBetaDetail');
  ok(['IN_BETA_TESTING','READY_FOR_BETA_TESTING'].includes(d.attributes.internalBuildState),'Candidate internal state unexpected');
  ok((await list('builds/'+id+'/relationships/individualTesters')).length===0&&(await data('builds/'+id+'/relationships/betaAppReviewSubmission'))===null,'Candidate unexpected assignment or submission');
 }
 const protectedOwner=await data('builds/'+OWNER_BUILD+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType%2Cexpired');
 ok(protectedOwner.attributes.version==='19741'&&protectedOwner.attributes.processingState==='VALID'&&protectedOwner.attributes.buildAudienceType==='INTERNAL_ONLY'&&protectedOwner.attributes.expired===false,'Protected owner build changed');
 const protectedOwnerDetail=await data('builds/'+OWNER_BUILD+'/buildBetaDetail');
 ok(protectedOwnerDetail.attributes.internalBuildState==='IN_BETA_TESTING'&&protectedOwnerDetail.attributes.externalBuildState==='NOT_APPLICABLE'&&(await list('builds/'+OWNER_BUILD+'/relationships/individualTesters')).length===0&&(await data('builds/'+OWNER_BUILD+'/relationships/betaAppReviewSubmission'))===null,'Protected owner audience changed');
 const priorKuromu=await data('builds/'+PRIOR_KUROMU+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType%2Cexpired');
 ok(priorKuromu.attributes.version==='19941'&&priorKuromu.attributes.processingState==='VALID'&&priorKuromu.attributes.buildAudienceType==='INTERNAL_ONLY'&&priorKuromu.attributes.expired===false,'Prior 19941 changed');
 const priorKuromuDetail=await data('builds/'+PRIOR_KUROMU+'/buildBetaDetail');
 ok(priorKuromuDetail.attributes.internalBuildState==='IN_BETA_TESTING'&&priorKuromuDetail.attributes.externalBuildState==='NOT_APPLICABLE'&&(await list('builds/'+PRIOR_KUROMU+'/relationships/individualTesters')).length===0&&(await data('builds/'+PRIOR_KUROMU+'/relationships/betaAppReviewSubmission'))===null,'Prior 19941 audience changed');
 const priorRecovery=await data('builds/'+PRIOR_RECOVERY+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType%2Cexpired');
 ok(priorRecovery.attributes.version==='20041'&&priorRecovery.attributes.processingState==='VALID'&&priorRecovery.attributes.buildAudienceType==='INTERNAL_ONLY'&&priorRecovery.attributes.expired===false,'Prior 20041 changed');
 const priorRecoveryDetail=await data('builds/'+PRIOR_RECOVERY+'/buildBetaDetail');
 ok(priorRecoveryDetail.attributes.internalBuildState==='IN_BETA_TESTING'&&priorRecoveryDetail.attributes.externalBuildState==='NOT_APPLICABLE'&&(await list('builds/'+PRIOR_RECOVERY+'/relationships/individualTesters')).length===0&&(await data('builds/'+PRIOR_RECOVERY+'/relationships/betaAppReviewSubmission'))===null,'Prior 20041 audience changed');
 const owner20141=await data('builds/'+OWNER_20141+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType%2Cexpired');
 ok(owner20141.attributes.version==='20141'&&owner20141.attributes.processingState==='VALID'&&owner20141.attributes.buildAudienceType==='INTERNAL_ONLY'&&owner20141.attributes.expired===false,'Protected 20141 changed');
 const owner20141Detail=await data('builds/'+OWNER_20141+'/buildBetaDetail');
 ok(owner20141Detail.attributes.internalBuildState==='IN_BETA_TESTING'&&owner20141Detail.attributes.externalBuildState==='NOT_APPLICABLE'&&(await list('builds/'+OWNER_20141+'/relationships/individualTesters')).length===0&&(await data('builds/'+OWNER_20141+'/relationships/betaAppReviewSubmission'))===null,'Protected 20141 audience changed');
 const newG=await data('builds/'+NEW_GENERAL+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType%2Cexpired');
 ok(newG.attributes.version==='20241'&&newG.attributes.processingState==='VALID'&&newG.attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&newG.attributes.expired===false,'Protected 20241 changed');
 ok((await list('builds/'+NEW_GENERAL+'/relationships/individualTesters')).length===0,'20241 unexpected assignment');
 const general=await data('builds/'+GENERAL_BUILD+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType%2Cexpired');
 ok(general.attributes.version==='19841'&&general.attributes.processingState==='VALID'&&general.attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&general.attributes.expired===false,'Authorized general build changed');
 ok((await list('builds/'+GENERAL_BUILD+'/relationships/individualTesters')).length===0&&(await data('builds/'+GENERAL_BUILD+'/relationships/betaAppReviewSubmission'))===null,'Unexpected general beta assignment');
 const groups=await list('apps/'+APP+'/betaGroups',f('betaGroups','name','isInternalGroup','hasAccessToAllBuilds','publicLinkEnabled','publicLink'));
 let ownerGroups=0,prior=0,pilot=0,candidateGroups=0,generalGroups=0,protectedOwnerGroups=0,priorKuromuGroups=0,priorRecoveryGroups=0,owner20141Groups=0;const rows=[];
 for(const g of groups){
  const a=g.attributes;
  ok([false,null,undefined].includes(a.publicLinkEnabled)&&[null,undefined,''].includes(a.publicLink),'Public link changed');
  let gb;try{gb=await list('betaGroups/'+g.id+'/builds',f('builds','version'))}catch(e){if(!/HTTP (403|404)$/.test(e.message))throw e;gb=await list('betaGroups/'+g.id+'/relationships/builds')}
  const ids=gb.map(x=>x.id).sort(),testers=await list('betaGroups/'+g.id+'/betaTesters',f('betaTesters','email','inviteType'));
  if(ids.includes(GENERAL_BUILD)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'General build external relation');generalGroups++}
  if(ids.includes(OWNER_BUILD)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Protected owner external relation');protectedOwnerGroups++}
  if(ids.includes(PRIOR_KUROMU)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Prior 19941 external relation');priorKuromuGroups++}
  if(ids.includes(PRIOR_RECOVERY)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Prior 20041 external relation');priorRecoveryGroups++}
  if(ids.includes(OWNER_20141)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Protected 20141 external relation');owner20141Groups++}
  if(ids.includes(NEW_GENERAL))ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'20241 external relation');
  if(id&&ids.includes(id)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Candidate external relation');candidateGroups++}
  if(g.id===PILOT){
   ok(a.name==='MUSHIVERSE Online Pilot 19641'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&ids.length===1&&ids[0]===PILOT_BUILD&&testers.length===0,'Current friend beta group changed');pilot++;continue;
  }
  if(a.isInternalGroup===true){
   ok(a.hasAccessToAllBuilds===true&&testers.length===1&&address(testers[0].attributes.email)===owner&&ids.includes(PILOT_BUILD)&&ids.includes(OWNER_BUILD)&&ids.includes(GENERAL_BUILD)&&ids.includes(PRIOR_KUROMU)&&ids.includes(PRIOR_RECOVERY)&&ids.includes(OWNER_20141),'Unexpected owner audience');ownerGroups++;
  }else{
   ok(g.id===OLD&&a.name==='MUSHIVERSE Online Pilot 18241'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&ids.length===1&&ids[0]===OLD_BUILD&&testers.length===2,'Older beta group changed');prior++;
  }
  rows.push([g.id,a.name,a.isInternalGroup,a.hasAccessToAllBuilds,a.publicLinkEnabled??null,ids.filter(x=>x!==id&&x!==PILOT_BUILD&&x!==OWNER_BUILD&&x!==GENERAL_BUILD&&x!==PRIOR_KUROMU&&x!==PRIOR_RECOVERY&&x!==OWNER_20141&&x!==NEW_GENERAL),testers.map(t=>[t.id,emailHash(t.attributes.email),t.attributes.inviteType??null]).sort()]);
 }
 ok(ownerGroups===1&&prior===1&&pilot===1&&candidateGroups<=(id?1:0)&&generalGroups===1&&protectedOwnerGroups===1&&priorKuromuGroups===1&&priorRecoveryGroups===1&&owner20141Groups===1&&hash(rows.sort((a,b)=>a[0].localeCompare(b[0])))===PRIOR_GROUP_HASH,'Protected distribution mismatch');
 for(const b of [OLD_BUILD,PILOT_BUILD]){
  ok((await data('builds/'+b+'/buildBetaDetail')).attributes.autoNotifyEnabled===false&&(await list('builds/'+b+'/relationships/individualTesters')).length===0,'Existing external build audience changed');
 }
 const pilotDetail=await data('builds/'+PILOT_BUILD+'/buildBetaDetail');
 const sub=await data('builds/'+PILOT_BUILD+'/relationships/betaAppReviewSubmission');
 ok(sub?.type==='betaAppReviewSubmissions','Existing 19641 review not linked');
 const review=await data('betaAppReviewSubmissions/'+sub.id+'?fields%5BbetaAppReviewSubmissions%5D=betaReviewState');
 ok(review.attributes.betaReviewState==='APPROVED'&&pilotDetail.attributes.externalBuildState==='BETA_APPROVED','Protected 19641 approval changed');
 const vers=await list('apps/'+APP+'/appStoreVersions',f('appStoreVersions','versionString','platform','appStoreState','appVersionState','releaseType'));
 const attachments=[];let live=0,generalSeen=0,generalState=null,newGeneralSeen=0;
 for(const v of vers.filter(x=>x.attributes.platform==='IOS')){
  const a=v.attributes,link=await data('appStoreVersions/'+v.id+'/relationships/build');
  if(a.versionString==='1.0.13'){
   generalState=a.appVersionState??a.appStoreState;
   ok(v.id===GENERAL_VERSION&&a.releaseType==='MANUAL'&&link?.id===GENERAL_BUILD&&generalState==='READY_FOR_DISTRIBUTION','Authorized general review changed');generalSeen++;continue;
  }
  if(a.versionString==='1.0.14'){ok(v.id===NEW_VERSION&&a.releaseType==='MANUAL'&&link?.id===NEW_GENERAL&&['WAITING_FOR_REVIEW','IN_REVIEW','PENDING_DEVELOPER_RELEASE','READY_FOR_DISTRIBUTION','PROCESSING_FOR_APP_STORE'].includes(a.appVersionState??a.appStoreState),'Existing 1.0.14 association changed');newGeneralSeen++;continue;}
  ok((!id||link?.id!==id)&&link?.id!==PILOT_BUILD&&link?.id!==OLD_BUILD&&link?.id!==OWNER_BUILD&&link?.id!==GENERAL_BUILD&&link?.id!==PRIOR_KUROMU&&link?.id!==PRIOR_RECOVERY&&link?.id!==OWNER_20141,'Unexpected App Store attachment');
  if(v.id==='ad159757-29ff-4e8d-8d7e-cce53e4ab776'){ok(a.versionString==='1.0.12'&&a.releaseType==='MANUAL'&&(a.appVersionState??a.appStoreState)==='READY_FOR_DISTRIBUTION'&&link?.id==='6ba8b716-93a0-42a6-bac2-5510e9f50866','Current general build changed');live++}
  attachments.push([v.id,a.versionString,a.appVersionState??a.appStoreState,a.releaseType??null,link?.id??null]);
 }
 ok(live===1&&generalSeen===1&&newGeneralSeen===1&&hash(attachments.sort((a,b)=>a[0].localeCompare(b[0])))===VERSION_HASH,'App Store baseline changed');
 const q=await read('reviewSubmissions/'+GENERAL_SID+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200');
 ok(!q.links?.next&&q.data?.length===1&&q.data[0].id===GENERAL_ITEM&&q.data[0].relationships?.appStoreVersion?.data?.id===GENERAL_VERSION&&q.included?.length===1&&q.included[0].id===GENERAL_VERSION&&q.included[0].attributes.releaseType==='MANUAL','Exact general review item changed');
 const gsub=await data('reviewSubmissions/'+GENERAL_SID+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion');
 ok(gsub.id===GENERAL_SID&&gsub.attributes.platform==='IOS'&&gsub.relationships?.appStoreVersionForReview?.data?.id===GENERAL_VERSION&&gsub.relationships?.items?.data?.length===1&&gsub.relationships.items.data[0].id===GENERAL_ITEM&&gsub.attributes.state==='COMPLETE'&&q.data[0].attributes.state==='APPROVED','Exact general submission changed');
 console.log(JSON.stringify({mode,build:number,candidateId:id,buildAudience:mode==='post'?'APP_STORE_ELIGIBLE':null,ownerOnly:true,candidateGroups,externalTesterCount:0,publicLink:false,oldGroupsUnchanged:true,appStoreUnchanged:true,protected20141:true,existingPilotReview:review.attributes.betaReviewState,generalState,generalSubmissionState:gsub.attributes.state,generalItemState:q.data[0].attributes.state,noExternalAssignment:true,noCandidateAppStoreAttachment:true,writes:0}));
}
try{await audit(process.argv[2]);}catch(e){console.error('Next general upload audit blocked: '+(String(e.message).match(/HTTP \d{3}$/)?.[0]??e.message));process.exitCode=1;}
