// Strict GET-only audience and association audit; this script cannot submit review or invite.
import {createHash} from 'node:crypto';
import {appendFileSync} from 'node:fs';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {nextGeneralMode} from './check-next-general-upload-guard.mjs';
const APP='6826061606',OLD='cb853442-17aa-45f3-82a7-cf927b7d9fd8',OLD_BUILD='03885c47-8d45-4c3b-9b89-88181fb18d9c',PILOT='2501575e-7505-4628-8d8d-36d0eec2a48e',PILOT_BUILD='0bc3e730-232d-4cc7-b593-c5b30fc25ef0';
const OWNER_BUILD='482a7de7-19b1-4f46-bf19-51a656293de4';
const VERSION_HASH='d191446777317b20b594d03c8c37dc0601c2fbedd0a549a213f64df95e945d1f',PRIOR_GROUP_HASH='32fc3dfbb5e311cd1dea0c6173d43e7d9943fc7360999dedddb4722b56ae758f';
const ok=(v,m)=>{if(!v)throw Error(m)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const address=x=>typeof x==='string'&&x.includes('@')?x.trim().toLowerCase():null;
const emailHash=x=>createHash('sha256').update(address(x)??'').digest('hex');
async function audit(mode){
 ok(nextGeneralMode(process.env,{proof:true})&&['pre','post'].includes(mode),'Upload guard missing');
 const read=p=>apple(p,'GET');
 const data=async p=>(await read(p)).data;
 const list=(p,q={})=>all(p,q,read);
 const f=(type,...cols)=>({['fields['+type+']']:cols.join(',')});
 const apps=await list('apps',{'filter[bundleId]':'com.rikuto.mushiverse',...f('apps','bundleId')});
 ok(apps.length===1&&apps[0].id===APP,'App mismatch');
 const owners=(await list('users',f('users','username','roles'))).filter(x=>x.attributes.roles?.includes('ACCOUNT_HOLDER'));
 ok(owners.length===1&&address(owners[0].attributes.username),'Owner missing');
 const owner=address(owners[0].attributes.username),number=process.env.SIGNED_BUILD_NUMBER;
 ok(/^[0-9]+$/.test(number??'')&&Number(number)>19741,'Unexpected build number');
 const builds=await list('builds',{'filter[app]':APP,'filter[version]':number,...f('builds','version','processingState','buildAudienceType','expired')});
 let id=null;
 if(mode==='pre')ok(builds.length===0,'Candidate already exists; no second upload');
 else{
  ok(builds.length===1&&builds[0].attributes.version===number&&builds[0].attributes.processingState==='VALID'&&builds[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&builds[0].attributes.expired===false,'Not verified App Store eligible');
  id=builds[0].id;
  const release=await data('builds/'+id+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');
  ok(release.attributes.version==='1.0.13'&&release.attributes.platform==='IOS','Candidate version mismatch');
  const d=await data('builds/'+id+'/buildBetaDetail');
  ok(d.attributes.internalBuildState==='IN_BETA_TESTING'||d.attributes.internalBuildState==='READY_FOR_BETA_TESTING','Candidate internal state unexpected');
  ok((await list('builds/'+id+'/relationships/individualTesters')).length===0&&(await data('builds/'+id+'/relationships/betaAppReviewSubmission'))===null,'Candidate unexpected assignment or submission');
 }
 const ownerBuild=await data('builds/'+OWNER_BUILD+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType%2Cexpired');
 ok(ownerBuild.attributes.version==='19741'&&ownerBuild.attributes.processingState==='VALID'&&ownerBuild.attributes.buildAudienceType==='INTERNAL_ONLY'&&ownerBuild.attributes.expired===false,'Protected 19741 changed');
 const ownerDetail=await data('builds/'+OWNER_BUILD+'/buildBetaDetail');
 ok(ownerDetail.attributes.internalBuildState==='IN_BETA_TESTING'&&ownerDetail.attributes.externalBuildState==='NOT_APPLICABLE'&&(await list('builds/'+OWNER_BUILD+'/relationships/individualTesters')).length===0&&(await data('builds/'+OWNER_BUILD+'/relationships/betaAppReviewSubmission'))===null,'Protected owner build audience changed');
 const groups=await list('apps/'+APP+'/betaGroups',f('betaGroups','name','isInternalGroup','hasAccessToAllBuilds','publicLinkEnabled','publicLink'));
 let ownerGroups=0,prior=0,pilot=0,candidateGroups=0;const rows=[];
 for(const g of groups){
  const a=g.attributes;
  ok([false,null,undefined].includes(a.publicLinkEnabled)&&[null,undefined,''].includes(a.publicLink),'Public link changed');
  let gb;try{gb=await list('betaGroups/'+g.id+'/builds',f('builds','version'))}catch(e){if(!/HTTP (403|404)$/.test(e.message))throw e;gb=await list('betaGroups/'+g.id+'/relationships/builds')}
  const ids=gb.map(x=>x.id).sort(),testers=await list('betaGroups/'+g.id+'/betaTesters',f('betaTesters','email','inviteType'));
  if(id&&ids.includes(id)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Candidate external relation');candidateGroups++}
  if(g.id===PILOT){
   ok(a.name==='MUSHIVERSE Online Pilot 19641'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&ids.length===1&&ids[0]===PILOT_BUILD&&testers.length===0,'Current friend beta group changed');pilot++;continue;
  }
  if(a.isInternalGroup===true){
   ok(a.hasAccessToAllBuilds===true&&testers.length===1&&address(testers[0].attributes.email)===owner&&ids.includes(PILOT_BUILD)&&ids.includes(OWNER_BUILD),'Unexpected owner audience');ownerGroups++;
  }else{
   ok(g.id===OLD&&a.name==='MUSHIVERSE Online Pilot 18241'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&ids.length===1&&ids[0]===OLD_BUILD&&testers.length===2,'Older beta group changed');prior++;
  }
  rows.push([g.id,a.name,a.isInternalGroup,a.hasAccessToAllBuilds,a.publicLinkEnabled??null,ids.filter(x=>x!==id&&x!==PILOT_BUILD&&x!==OWNER_BUILD),testers.map(t=>[t.id,emailHash(t.attributes.email),t.attributes.inviteType??null]).sort()]);
 }
 ok(ownerGroups===1&&prior===1&&pilot===1&&candidateGroups<=(mode==='post'?1:0)&&hash(rows.sort((a,b)=>a[0].localeCompare(b[0])))===PRIOR_GROUP_HASH,'Protected distribution mismatch');
 for(const b of [OLD_BUILD,PILOT_BUILD]){
  ok((await data('builds/'+b+'/buildBetaDetail')).attributes.autoNotifyEnabled===false&&(await list('builds/'+b+'/relationships/individualTesters')).length===0,'Existing external build audience changed');
 }
 const sub=await data('builds/'+PILOT_BUILD+'/relationships/betaAppReviewSubmission');
 ok(sub?.type==='betaAppReviewSubmissions','Existing 19641 review not linked');
 const review=await data('betaAppReviewSubmissions/'+sub.id+'?fields%5BbetaAppReviewSubmissions%5D=betaReviewState');
 ok(['WAITING_FOR_REVIEW','IN_REVIEW','APPROVED','REJECTED'].includes(review.attributes.betaReviewState),'Unknown existing review state');
 const vers=await list('apps/'+APP+'/appStoreVersions',f('appStoreVersions','versionString','platform','appStoreState','appVersionState','releaseType'));
 const attachments=[];let live=0;
 for(const v of vers.filter(x=>x.attributes.platform==='IOS')){
  const a=v.attributes,link=await data('appStoreVersions/'+v.id+'/relationships/build');
  ok(a.versionString!=='1.0.13'&&(!id||link?.id!==id)&&link?.id!==PILOT_BUILD&&link?.id!==OLD_BUILD&&link?.id!==OWNER_BUILD,'Unexpected App Store attachment');
  if(v.id==='ad159757-29ff-4e8d-8d7e-cce53e4ab776'){ok(a.versionString==='1.0.12'&&a.releaseType==='MANUAL'&&(a.appVersionState??a.appStoreState)==='READY_FOR_DISTRIBUTION'&&link?.id==='6ba8b716-93a0-42a6-bac2-5510e9f50866','Current general build changed');live++}
  attachments.push([v.id,a.versionString,a.appVersionState??a.appStoreState,a.releaseType??null,link?.id??null]);
 }
 ok(live===1&&hash(attachments.sort((a,b)=>a[0].localeCompare(b[0])))===VERSION_HASH,'App Store baseline changed');
 console.log(JSON.stringify({mode,build:number,candidateId:id,buildAudience:mode==='post'?'APP_STORE_ELIGIBLE':null,ownerOnly:true,candidateGroups,externalTesterCount:0,publicLink:false,oldGroupsUnchanged:true,appStoreUnchanged:true,existingPilotReview:review.attributes.betaReviewState,noExternalAssignment:true,noCandidateAppStoreAttachment:true,writes:0}));
}
try{await audit(process.argv[2]);}catch(e){console.error('Next general upload audit blocked: '+(String(e.message).match(/HTTP \d{3}$/)?.[0]??e.message));process.exitCode=1;}
