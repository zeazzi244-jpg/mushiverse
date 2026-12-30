// One-time exact 1.0.14/20241 general App Review, owner approved. No release endpoint.
import {createHash} from 'node:crypto';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const APP='6826061606',OLD='cb853442-17aa-45f3-82a7-cf927b7d9fd8',OLD_BUILD='03885c47-8d45-4c3b-9b89-88181fb18d9c',PILOT='2501575e-7505-4628-8d8d-36d0eec2a48e',PILOT_BUILD='0bc3e730-232d-4cc7-b593-c5b30fc25ef0';
const OWNER_20141='644defb1-1b09-4a45-a5c7-56e75cfadf92';
const PRIOR_KUROMU='66fd1cea-11d5-4566-8bfd-fc5d9233a37a',PRIOR_RECOVERY='9843c0a6-9e79-41b4-9b1e-6d4e35f7104a';
const OWNER_BUILD='482a7de7-19b1-4f46-bf19-51a656293de4',GENERAL_BUILD='650b439c-ed13-4fc7-86ef-b49bad7fc974',GENERAL_VERSION='0bc0ef11-5d80-4944-88b8-503794be553e',GENERAL_SID='bdb526c1-4fc7-4289-8039-b8b6f81633b5',GENERAL_ITEM='YmRiNTI2YzEtNGZjNy00Mjg5LTgwMzktYjhiNmY4MTYzM2I1fDZ8ODk5Mjk5NTc2';
const OLD_VERSION=GENERAL_VERSION,OLD_STORE_BUILD=GENERAL_BUILD,LEGACY_VERSION='ad159757-29ff-4e8d-8d7e-cce53e4ab776',LEGACY_STORE_BUILD='6ba8b716-93a0-42a6-bac2-5510e9f50866';
const NUMBER='20241',EXACT_BUILD='bdaad45b-c8a0-4d23-8d7b-2320f9c54baa';
const NOTES='公式ナビゲーター「クロム」が登場し、バトルやガチャでボイス演出を追加しました。音声再生と動作の安定性を改善しました。';
const VERSION_HASH='d191446777317b20b594d03c8c37dc0601c2fbedd0a549a213f64df95e945d1f',GROUP_HASH='32fc3dfbb5e311cd1dea0c6173d43e7d9943fc7360999dedddb4722b56ae758f';
const ok=(v,m)=>{if(!v)throw Error(m)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const address=s=>typeof s==='string'&&s.includes('@')?s.trim().toLowerCase():null;
const emailHash=x=>createHash('sha256').update(address(x)??'').digest('hex');
const PRIOR_GROUP_HASH=GROUP_HASH;
const rel=(type,id)=>({data:{type,id}});
const f=(type,...cols)=>({['fields['+type+']']:cols.join(',')});
const read=p=>apple(p,'GET'),data=async p=>(await read(p)).data,list=(p,q={})=>all(p,q,read);
const present=s=>typeof s==='string'&&s.trim().length>0;
const idOk=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]+$/.test(s);
const state=a=>a.appVersionState??a.appStoreState;
const stable=x=>JSON.stringify(x.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
async function versions(target=null,build=null,states=[]){
 const rows=await list('apps/'+APP+'/appStoreVersions',f('appStoreVersions','versionString','platform','appStoreState','appVersionState','releaseType'));
 const old=[];let legacy=0,live=0,found=0;
 for(const v of rows.filter(x=>x.attributes.platform==='IOS')){
  const a=v.attributes,l=await data('appStoreVersions/'+v.id+'/relationships/build');
  ok(l===null||(l.type==='builds'&&idOk(l.id)),'Build relation unverifiable');
  if(a.versionString==='1.0.14'){ok(target&&v.id===target&&a.releaseType==='MANUAL'&&states.includes(state(a))&&(l?.id??null)===build,'Unexpected target draft state');found++;continue;}
  if(a.versionString==='1.0.13'){ok(v.id===OLD_VERSION&&a.releaseType==='MANUAL'&&state(a)==='READY_FOR_DISTRIBUTION'&&l?.id===OLD_STORE_BUILD,'Current published general version changed');live++;continue;}
  ok(![EXACT_BUILD,OWNER_BUILD,OWNER_20141,PRIOR_KUROMU,PRIOR_RECOVERY,GENERAL_BUILD,PILOT_BUILD,OLD_BUILD].includes(l?.id),'Protected build attached elsewhere');
  if(v.id===LEGACY_VERSION){ok(a.versionString==='1.0.12'&&a.releaseType==='MANUAL'&&state(a)==='READY_FOR_DISTRIBUTION'&&l?.id===LEGACY_STORE_BUILD,'Prior published version changed');legacy++;}
  old.push([v.id,a.versionString,state(a),a.releaseType??null,l?.id??null]);
 }
 ok(live===1&&legacy===1&&found===(target?1:0)&&hash(old.sort((a,b)=>a[0].localeCompare(b[0])))===VERSION_HASH,'Existing versions changed');
}
async function verifyBuild(){
 const apps=await list('apps',{'filter[bundleId]':'com.rikuto.mushiverse',...f('apps','bundleId')});
 ok(apps.length===1&&apps[0].id===APP,'App mismatch');
 const owners=(await list('users',f('users','username','roles'))).filter(x=>x.attributes.roles?.includes('ACCOUNT_HOLDER'));
 ok(owners.length===1&&address(owners[0].attributes.username),'Owner missing');
 const owner=address(owners[0].attributes.username),number=NUMBER;
 const builds=await list('builds',{'filter[app]':APP,'filter[version]':number,...f('builds','version','processingState','buildAudienceType','expired')});
 ok(builds.length===1&&builds[0].id===EXACT_BUILD&&builds[0].attributes.version===number&&builds[0].attributes.processingState==='VALID'&&builds[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&builds[0].attributes.expired===false,'Exact candidate not eligible');
 const id=builds[0].id;
 const release=await data('builds/'+id+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');
 ok(release.attributes.version==='1.0.14'&&release.attributes.platform==='IOS','Candidate version mismatch');
 const d=await data('builds/'+id+'/buildBetaDetail');
 ok(['IN_BETA_TESTING','READY_FOR_BETA_TESTING'].includes(d.attributes.internalBuildState),'Candidate internal state unexpected');
 ok((await list('builds/'+id+'/relationships/individualTesters')).length===0&&(await data('builds/'+id+'/relationships/betaAppReviewSubmission'))===null,'Candidate unexpected assignment or submission');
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
  if(id&&ids.includes(id)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Candidate external relation');candidateGroups++}
  if(g.id===PILOT){
   ok(a.name==='MUSHIVERSE Online Pilot 19641'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&ids.length===1&&ids[0]===PILOT_BUILD&&testers.length===0,'Current friend beta group changed');pilot++;continue;
  }
  if(a.isInternalGroup===true){
   ok(a.hasAccessToAllBuilds===true&&testers.length===1&&address(testers[0].attributes.email)===owner&&ids.includes(PILOT_BUILD)&&ids.includes(OWNER_BUILD)&&ids.includes(GENERAL_BUILD)&&ids.includes(PRIOR_KUROMU)&&ids.includes(PRIOR_RECOVERY)&&ids.includes(OWNER_20141),'Unexpected owner audience');ownerGroups++;
  }else{
   ok(g.id===OLD&&a.name==='MUSHIVERSE Online Pilot 18241'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&ids.length===1&&ids[0]===OLD_BUILD&&testers.length===2,'Older beta group changed');prior++;
  }
  rows.push([g.id,a.name,a.isInternalGroup,a.hasAccessToAllBuilds,a.publicLinkEnabled??null,ids.filter(x=>x!==id&&x!==PILOT_BUILD&&x!==OWNER_BUILD&&x!==GENERAL_BUILD&&x!==PRIOR_KUROMU&&x!==PRIOR_RECOVERY&&x!==OWNER_20141),testers.map(t=>[t.id,emailHash(t.attributes.email),t.attributes.inviteType??null]).sort()]);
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
 const q=await read('reviewSubmissions/'+GENERAL_SID+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200');
 ok(!q.links?.next&&q.data?.length===1&&q.data[0].id===GENERAL_ITEM&&q.data[0].relationships?.appStoreVersion?.data?.id===GENERAL_VERSION&&q.included?.length===1&&q.included[0].id===GENERAL_VERSION&&q.included[0].attributes.releaseType==='MANUAL','Exact general review item changed');
 const gsub=await data('reviewSubmissions/'+GENERAL_SID+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion');
 ok(gsub.id===GENERAL_SID&&gsub.attributes.platform==='IOS'&&gsub.relationships?.appStoreVersionForReview?.data?.id===GENERAL_VERSION&&gsub.relationships?.items?.data?.length===1&&gsub.relationships.items.data[0].id===GENERAL_ITEM&&gsub.attributes.state==='COMPLETE'&&q.data[0].attributes.state==='APPROVED','Exact general submission changed');
 return id;
}
async function subs(){return (await list('apps/'+APP+'/reviewSubmissions',f('reviewSubmissions','platform','state','submittedDate'))).filter(s=>s.attributes.platform==='IOS')}
async function metadata(version){
 const locs=await list('appStoreVersions/'+version+'/appStoreVersionLocalizations',f('appStoreVersionLocalizations','locale','description','keywords','supportUrl','whatsNew'));
 ok(locs.length===1&&locs[0].attributes.locale==='ja'&&['description','keywords','supportUrl'].every(k=>present(locs[0].attributes[k])),'Inherited Japanese metadata incomplete');
 const loc=locs[0],sets=await list('appStoreVersionLocalizations/'+loc.id+'/appScreenshotSets',f('appScreenshotSets','screenshotDisplayType'));const counts=[];
 for(const set of sets){const shots=await list('appScreenshotSets/'+set.id+'/appScreenshots',f('appScreenshots','assetDeliveryState'));ok(shots.length>0&&shots.every(x=>x.attributes?.assetDeliveryState?.state==='COMPLETE'),'Screenshot not complete');counts.push([set.attributes.screenshotDisplayType,shots.length]);}
 ok(stable(counts)===stable([['APP_IPHONE_61',5],['APP_IPHONE_65',1],['APP_IPAD_PRO_3GEN_129',1]]),'Inherited screenshot set differs');
 const previewSets=await list('appStoreVersionLocalizations/'+loc.id+'/appPreviewSets',f('appPreviewSets','previewType'));
 const previews=[];for(const set of previewSets){const ps=await list('appPreviewSets/'+set.id+'/appPreviews',f('appPreviews','assetDeliveryState','videoDeliveryState','videoUrl','fileSize'));for(const p of ps)previews.push([set.attributes.previewType,p.attributes?.assetDeliveryState?.state,!!p.attributes?.videoUrl,p.attributes?.videoDeliveryState?.state,p.attributes?.fileSize]);}
 ok(previews.every(p=>p[1]==='COMPLETE'&&p[2]&&p[3]==='COMPLETE'),'Preview not complete; check only new draft');
 const details=await data('appStoreVersions/'+version+'/appStoreReviewDetail?fields%5BappStoreReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactEmail%2CcontactPhone%2CdemoAccountRequired%2CdemoAccountName%2CdemoAccountPassword');
 ok(details?.attributes.demoAccountRequired===true&&['contactFirstName','contactLastName','contactEmail','contactPhone','demoAccountName','demoAccountPassword'].every(k=>present(details.attributes[k])),'Review contact/demo access incomplete');
 return {loc,counts,previews};
}
async function main(){
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/dev/rikuto2-general-20241-review-20261231'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.EXACT_REVIEW_UPLOAD_PROOF==='true','Review guard missing');
 await versions();const build=await verifyBuild();const prior=await subs();ok(JSON.stringify(prior.map(x=>x.id).sort())===JSON.stringify(["08099335-248f-46b3-a198-d7a65d289853","1a544437-3792-4e93-a401-0116fe2fb3b3","2293bf30-cce3-4610-8553-a373485c8778","3fd00b7c-a2b5-43e3-997a-9844e4ad159c","5f2db998-b373-4a2d-b2d4-8d036caf7309","8256bd7d-cdfa-44bc-b270-2467738e878d","a05bab72-e269-45c0-810c-280679e1ddaf","ab412324-6723-4fd9-8f6f-5a7cd92acd69","c013c60b-0b09-4168-8b13-9c968732d3fd","e6a806a1-dee4-4ce5-bb15-aecb21ef2ac0","bdb526c1-4fc7-4289-8039-b8b6f81633b5"].sort())&&prior.every(x=>x.attributes.state==='COMPLETE'),'Existing review submission not complete');
 const previous=await metadata(OLD_VERSION);
 const old=await data('appStoreVersions/'+OLD_VERSION+'?fields%5BappStoreVersions%5D=copyright%2CusesIdfa');
 const attributes={platform:'IOS',versionString:'1.0.14',releaseType:'MANUAL'};
 if(present(old.attributes.copyright))attributes.copyright=old.attributes.copyright;
 if(typeof old.attributes.usesIdfa==='boolean')attributes.usesIdfa=old.attributes.usesIdfa;
 const draft=await apple('appStoreVersions','POST',{data:{type:'appStoreVersions',attributes,relationships:{app:rel('apps',APP)}}});
 const version=draft?.data?.id;ok(draft?.data?.type==='appStoreVersions'&&idOk(version),'New version ID missing');console.log(JSON.stringify({createdVersion:version,build,manual:true}));
 await versions(version,null,['PREPARE_FOR_SUBMISSION']);
 const newMeta=await metadata(version);
 ok(stable(previous.counts)===stable(newMeta.counts)&&stable(previous.previews)===stable(newMeta.previews),'Inherited media differs');
 for(const k of ['description','keywords','supportUrl'])ok(previous.loc.attributes[k]===newMeta.loc.attributes[k],'Inherited metadata differs');
 if(newMeta.loc.attributes.whatsNew!==NOTES){
  await apple('appStoreVersionLocalizations/'+newMeta.loc.id,'PATCH',{data:{type:'appStoreVersionLocalizations',id:newMeta.loc.id,attributes:{whatsNew:NOTES}}});
  ok((await data('appStoreVersionLocalizations/'+newMeta.loc.id+'?fields%5BappStoreVersionLocalizations%5D=whatsNew')).attributes.whatsNew===NOTES,'Release notes not verified');
 }
 await apple('appStoreVersions/'+version+'/relationships/build','PATCH',rel('builds',build));
 await versions(version,build,['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW']);console.log(JSON.stringify({attachedVersion:version,build,manual:true}));
 const after=await subs();ok(stable(after.map(s=>s.id))===stable(prior.map(s=>s.id))&&after.every(x=>x.attributes.state==='COMPLETE'),'Review history changed');
 const created=await apple('reviewSubmissions','POST',{data:{type:'reviewSubmissions',attributes:{platform:'IOS'},relationships:{app:rel('apps',APP)}}});
 const sid=created?.data?.id;ok(created?.data?.type==='reviewSubmissions'&&idOk(sid),'New submission ID missing');console.log(JSON.stringify({newSubmission:sid}));
 const item=await apple('reviewSubmissionItems','POST',{data:{type:'reviewSubmissionItems',relationships:{reviewSubmission:rel('reviewSubmissions',sid),appStoreVersion:rel('appStoreVersions',version)}}});
 ok(item?.data?.type==='reviewSubmissionItems'&&idOk(item.data.id),'Item ID missing');
 const exactItems=async()=>{
  const q=await read('reviewSubmissions/'+sid+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200');
  ok(!q.links?.next&&q.data?.length===1&&q.data[0].type==='reviewSubmissionItems'&&q.data[0].id===item.data.id&&q.data[0].relationships?.appStoreVersion?.data?.type==='appStoreVersions'&&q.data[0].relationships.appStoreVersion.data.id===version,'Exact single review item required');
  ok(q.included?.length===1&&q.included[0].id===version&&q.included[0].type==='appStoreVersions'&&q.included[0].attributes.versionString==='1.0.14'&&q.included[0].attributes.platform==='IOS'&&q.included[0].attributes.releaseType==='MANUAL','Exact included manual version required');
  const sub=await data('reviewSubmissions/'+sid+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion');
  ok(sub.id===sid&&sub.attributes.platform==='IOS'&&sub.relationships?.appStoreVersionForReview?.data?.id===version&&sub.relationships?.items?.data?.length===1&&sub.relationships.items.data[0].id===item.data.id,'Exact review submission changed');
  return {item:item.data.id,itemState:q.data[0].attributes.state,versionState:q.included[0].attributes.appVersionState,submissionState:sub.attributes.state};
 };
 let exact=null;
 for(let i=0;i<10;i++){exact=await exactItems();if(exact.itemState==='READY_FOR_REVIEW'&&exact.versionState==='READY_FOR_REVIEW'&&exact.submissionState==='READY_FOR_REVIEW')break;await new Promise(r=>setTimeout(r,2000));}
 ok(exact?.itemState==='READY_FOR_REVIEW'&&exact.versionState==='READY_FOR_REVIEW'&&exact.submissionState==='READY_FOR_REVIEW','Exact ready item required');
 await versions(version,build,['READY_FOR_REVIEW']);ok(await verifyBuild()===build,'Build identity changed before submission');console.log(JSON.stringify({submission:sid,version,build,...exact,manualRelease:true}));
 await apple('reviewSubmissions/'+sid,'PATCH',{data:{type:'reviewSubmissions',id:sid,attributes:{submitted:true}}});
 console.log(JSON.stringify({submitted:true,submission:sid,version,build,manual:true,publicRelease:false}));
 for(let i=0;i<10;i++){
  const v=await data('appStoreVersions/'+version+'?fields%5BappStoreVersions%5D=versionString%2CappVersionState%2CappStoreState%2CreleaseType');
  const s=await data('reviewSubmissions/'+sid+'?fields%5BreviewSubmissions%5D=state%2Cplatform');
  if(['WAITING_FOR_REVIEW','IN_REVIEW'].includes(s.attributes.state)&&['WAITING_FOR_REVIEW','IN_REVIEW'].includes(state(v.attributes))){await versions(version,build,['WAITING_FOR_REVIEW','IN_REVIEW']);const final=await exactItems();ok(await verifyBuild()===build,'Protected groups changed after submission');console.log(JSON.stringify({reviewState:s.attributes.state,version,build,buildNumber:NUMBER,manual:true,publicRelease:false,submission:sid,...final}));return;}
  await new Promise(r=>setTimeout(r,4000));
 }
 throw Error('Submission sent but confirmation pending; do not repost');
}
try{await main()}catch(e){const m=String(e.message);console.error('Review stopped: '+(/HTTP \d+$/.test(m)?m.match(/HTTP \d+$/)[0]:m));process.exitCode=1}
