// GET-only general 1.0.15 upload guard: protects current store and closed test groups.
import {createHash} from 'node:crypto';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
// Exact draft+signed candidate review only; no release endpoint.
const GENERAL_NUMBER='20441',GENERAL_ID='561170d6-174c-4f9d-8218-e679fbd7c419',DRAFT_ID='7c784c78-d7ac-40da-8049-9ac34e3850c2';
const REVIEW_BRANCH='dev/rikuto2-general-20441-review-20270101';
const APP='6826061606',BUILD='e2aa7f16-bde3-49e4-b3cf-c7d73bda0656',N='20242',VER='1.0.14';
const OLDGROUP='cb853442-17aa-45f3-82a7-cf927b7d9fd8',OLDBUILD='03885c47-8d45-4c3b-9b89-88181fb18d9c';
const GROUP='MUSHIVERSE Online Pilot 20242', BRANCH='refs/heads/dev/rikuto2-general-1.0.15-upload-20270101';
const PRIOR_PILOT='0bc3e730-232d-4cc7-b593-c5b30fc25ef0',PRIOR_GROUP='2501575e-7505-4628-8d8d-36d0eec2a48e',GENERAL20241='bdaad45b-c8a0-4d23-8d7b-2320f9c54baa',GENERAL19841='650b439c-ed13-4fc7-86ef-b49bad7fc974';
const EXCLUDED_OWNER_BUILDS=new Set([BUILD,PRIOR_PILOT,GENERAL20241,GENERAL19841,'482a7de7-19b1-4f46-bf19-51a656293de4','66fd1cea-11d5-4566-8bfd-fc5d9233a37a','9843c0a6-9e79-41b4-9b1e-6d4e35f7104a','644defb1-1b09-4a45-a5c7-56e75cfadf92']);
const GROUPHASH='32fc3dfbb5e311cd1dea0c6173d43e7d9943fc7360999dedddb4722b56ae758f';
const VERSIONHASH='d191446777317b20b594d03c8c37dc0601c2fbedd0a549a213f64df95e945d1f';
const expected={'ja':'2人限定テスト版。オンライン対戦の準備、30秒の選択、必殺技、両者の手・勝敗・HPの同期、切断復帰を改善しました。通信対戦は現在無効です。CPU対戦、ストーリー、カード図鑑、ガチャは通常通り確認できます。クロムの案内音声も含まれます。',
'en-US':'Two-player limited test: improved ready checks, 30-second hand selection, special moves, shared results and HP, and reconnection. Online play is currently disabled. CPU battles, story, collection, gacha and Kuromu voice guidance are available for testing.'};
const ok=(x,s)=>{if(!x)throw Error(s)};
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const em=x=>typeof x==='string'&&x.includes('@')?x.trim().toLowerCase():null;
const hashEmail=x=>createHash('sha256').update(em(x)??'').digest('hex');
const targetMatch=t=>createHash('sha256').update('mushiverse-20242-invite-9f4b7c8ed3f06bd12cb4d37dc1735a90:'+(em(t?.attributes?.email)??'')).digest('hex')==='94d566d61eb726d81fcf909376759bb0b2b1bea3e3cf46b94fb5ca32eb09b7a4';
const present=x=>typeof x==='string'&&x.trim().length>0;
const read=p=>apple(p,'GET');
const list=(p,q={})=>all(p,q,read);
const data=async p=>(await read(p)).data;
const fields=(type,...names)=>({['fields['+type+']']:names.join(',')});
const getGroupBuilds=async id=>{
 let rows;try{rows=await list('betaGroups/'+id+'/builds',fields('builds','version'))}
 catch(e){if(!/HTTP (403|404)$/.test(e.message))throw e;rows=await list('betaGroups/'+id+'/relationships/builds')}
 const ids=rows.map(x=>x.id).sort();ok(new Set(ids).size===ids.length,'DUPLICATE_BUILD_RELATION');return ids;
};
const groupTesters=id=>list('betaGroups/'+id+'/betaTesters',fields('betaTesters','email','inviteType'));
async function audit(attached,allowedStates){
 const mode='post';
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/'+REVIEW_BRANCH&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.EXACT_REVIEW_UPLOAD_PROOF==='true','REVIEW_GUARD');
 const apps=await list('apps',{'filter[bundleId]':'com.rikuto.mushiverse',...fields('apps','bundleId')});
 ok(apps.length===1&&apps[0].id===APP&&apps[0].attributes.bundleId==='com.rikuto.mushiverse','APP_MISMATCH');
 const number=GENERAL_NUMBER;
 ok(/^\d+$/.test(number??'')&&Number(number)>20242,'UNEXPECTED_BUILD_NUMBER');
 const candidateRows=await list('builds',{'filter[app]':APP,'filter[version]':number,...fields('builds','version','processingState','buildAudienceType','expired','usesNonExemptEncryption')});
 let candidateId=null,candidateGroups=0;
 if(mode==='pre')ok(candidateRows.length===0,'CANDIDATE_EXISTS');
 else {
  const c=candidateRows[0];ok(candidateRows.length===1&&c.attributes.version===number&&c.attributes.processingState==='VALID'&&c.attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&c.attributes.expired===false&&c.attributes.usesNonExemptEncryption===false,'CANDIDATE_NOT_VALID');
  candidateId=c.id;ok(candidateId===GENERAL_ID,'EXACT_CANDIDATE_ID_MISMATCH');
  const pre=await data('builds/'+candidateId+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');
  ok(pre.attributes.version==='1.0.15'&&pre.attributes.platform==='IOS','CANDIDATE_VERSION_MISMATCH');
  const detail=await data('builds/'+candidateId+'/buildBetaDetail');
  ok(['IN_BETA_TESTING','READY_FOR_BETA_TESTING'].includes(detail.attributes.internalBuildState),'CANDIDATE_INTERNAL_STATE');
  ok((await list('builds/'+candidateId+'/relationships/individualTesters')).length===0&&(await data('builds/'+candidateId+'/relationships/betaAppReviewSubmission'))===null,'CANDIDATE_UNEXPECTED_TESTER');
 }
 const builds=await list('builds',{'filter[app]':APP,'filter[version]':N,...fields('builds','version','processingState','buildAudienceType','expired','usesNonExemptEncryption')});
 const b=builds[0];ok(builds.length===1&&b.id===BUILD&&b.attributes.version===N&&b.attributes.processingState==='VALID'&&b.attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&b.attributes.expired===false&&b.attributes.usesNonExemptEncryption===false,'BUILD_OR_COMPLIANCE_MISMATCH');
 const pre=await data('builds/'+BUILD+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');
 ok(pre.attributes.version===VER&&pre.attributes.platform==='IOS','VERSION_MISMATCH');
 const details=await data('builds/'+BUILD+'/buildBetaDetail');
 ok(details.type==='buildBetaDetails'&&typeof details.id==='string'&&typeof details.attributes.autoNotifyEnabled==='boolean'&&details.attributes.internalBuildState==='IN_BETA_TESTING','BETA_DETAILS_MISMATCH');
 const sub=await data('builds/'+BUILD+'/relationships/betaAppReviewSubmission');
 let review=null;
 if(sub!==null){
  ok(sub.type==='betaAppReviewSubmissions','REVIEW_RELATION_MISMATCH');
  const rec=await data('betaAppReviewSubmissions/'+sub.id+'?fields%5BbetaAppReviewSubmissions%5D=betaReviewState%2CsubmittedDate');
  const link=await data('betaAppReviewSubmissions/'+sub.id+'/relationships/build');
  ok(rec.id===sub.id&&link?.type==='builds'&&link.id===BUILD&&['WAITING_FOR_REVIEW','IN_REVIEW','APPROVED','REJECTED'].includes(rec.attributes.betaReviewState),'REVIEW_STATE_MISMATCH');
  review=rec.attributes.betaReviewState;
 }else ok(details.attributes.externalBuildState==='READY_FOR_BETA_SUBMISSION','CANDIDATE_NOT_READY');
 const holders=(await list('users',fields('users','username','roles'))).filter(x=>x.attributes.roles?.includes('ACCOUNT_HOLDER'));
 ok(holders.length===1&&em(holders[0].attributes.username),'OWNER_UNVERIFIED');const holder=em(holders[0].attributes.username);
 const groups=await list('apps/'+APP+'/betaGroups',fields('betaGroups','name','isInternalGroup','hasAccessToAllBuilds','publicLinkEnabled','publicLink'));
 const rows=[];let newGroup=null,oldCount=0,ownerMemberships=0,priorCount=0,target=null,newTesters=[];
 for(const g of groups){
   const a=g.attributes, ids=await getGroupBuilds(g.id), testers=await groupTesters(g.id);
   if(candidateId&&ids.includes(candidateId)){ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'CANDIDATE_EXTERNAL_RELATION');candidateGroups++;}
   ok(typeof a.isInternalGroup==='boolean'&&[false,null,undefined].includes(a.publicLinkEnabled)&&[null,undefined,''].includes(a.publicLink),'UNSAFE_PUBLIC_GROUP');
   if(a.name===GROUP){
     ok(newGroup===null&&a.isInternalGroup===false&&[false,null].includes(a.hasAccessToAllBuilds)&&a.publicLinkEnabled===false&&testers.length===1&&testers.every(targetMatch)&&ids.length===1&&ids[0]===BUILD,'NEW_GROUP_MISMATCH');
     newGroup={id:g.id,assigned:ids.includes(BUILD)};newTesters=testers;continue;
   }
   if(g.id===PRIOR_GROUP){
     ok(a.name==='MUSHIVERSE Online Pilot 19641'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&testers.length===0&&ids.length===1&&ids[0]===PRIOR_PILOT,'PRIOR_GROUP_CHANGED');priorCount++;continue;
   }
   if(a.isInternalGroup){
     ok(testers.length===1&&em(testers[0].attributes.email)===holder&&typeof a.hasAccessToAllBuilds==='boolean','OWNER_GROUP_CHANGED');
     if(ids.includes(BUILD)){ok(a.hasAccessToAllBuilds===true,'OWNER_GROUP_ACCESS_MISMATCH');ownerMemberships++}
   }else{
     ok(g.id===OLDGROUP&&a.name==='MUSHIVERSE Online Pilot 18241'&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&testers.length===2&&ids.length===1&&ids[0]===OLDBUILD,'OLD_GROUP_CHANGED');oldCount++;const matches=testers.filter(targetMatch);ok(matches.length===1,'APPROVED_TESTER_NOT_UNIQUE');target=matches[0];
   }
   rows.push([g.id,a.name,a.isInternalGroup,a.hasAccessToAllBuilds,a.publicLinkEnabled??null,ids.filter(x=>x!==candidateId&&!EXCLUDED_OWNER_BUILDS.has(x)),testers.map(t=>[t.id,hashEmail(t.attributes?.email),t.attributes?.inviteType??null]).sort()]);
 }
 ok(oldCount===1&&priorCount===1&&ownerMemberships===1&&candidateGroups===(candidateId?1:0)&&sha(rows.sort((a,b)=>a[0].localeCompare(b[0])))===GROUPHASH,'PROTECTED_GROUPS_CHANGED');
 for(const id of [BUILD,OLDBUILD,PRIOR_PILOT,GENERAL19841,GENERAL20241])ok((await list('builds/'+id+'/relationships/individualTesters')).length===0,'INDIVIDUAL_ASSIGNMENT');
 ok((await data('builds/'+OLDBUILD+'/buildBetaDetail')).attributes.autoNotifyEnabled===false,'OLD_NOTIFY_CHANGED');
 ok((await data('builds/'+PRIOR_PILOT+'/buildBetaDetail')).attributes.autoNotifyEnabled===false,'PRIOR_NOTIFY_CHANGED');
 const priorSub=await data('builds/'+PRIOR_PILOT+'/relationships/betaAppReviewSubmission');
 ok(priorSub?.type==='betaAppReviewSubmissions'&&(await data('betaAppReviewSubmissions/'+priorSub.id)).attributes.betaReviewState==='APPROVED','PRIOR_REVIEW_CHANGED');
 const versions=await list('apps/'+APP+'/appStoreVersions',fields('appStoreVersions','versionString','platform','appStoreState','appVersionState','releaseType'));
 const vrows=[];let live=0,gen13=0,gen14=0,draft15=0,draftId=null;
 for(const v of versions.filter(x=>x.attributes.platform==='IOS')){
  const a=v.attributes,link=await data('appStoreVersions/'+v.id+'/relationships/build');
  ok((a.versionString==='1.0.15'||link?.id!==candidateId)&&link?.id!==BUILD&&link?.id!==OLDBUILD&&link?.id!==PRIOR_PILOT,'UNAUTHORIZED_APP_STORE_ASSOCIATION');
  if(a.versionString==='1.0.13'){ok(v.id==='0bc0ef11-5d80-4944-88b8-503794be553e'&&a.releaseType==='MANUAL'&&link?.id===GENERAL19841&&['READY_FOR_DISTRIBUTION','REPLACED_WITH_NEW_VERSION'].includes(a.appVersionState??a.appStoreState),'GENERAL_13_CHANGED');gen13++;continue;}
  if(a.versionString==='1.0.14'){ok(v.id==='68c54414-a7ee-4a36-aec5-d5925aa8df78'&&a.releaseType==='MANUAL'&&link?.id===GENERAL20241&&(a.appVersionState??a.appStoreState)==='READY_FOR_DISTRIBUTION','GENERAL_14_CHANGED');gen14++;continue;}
  if(a.versionString==='1.0.15'){ok(v.id===DRAFT_ID&&a.releaseType==='MANUAL'&&allowedStates.includes(a.appVersionState??a.appStoreState)&&(link?.id??null)===(attached?GENERAL_ID:null),'DRAFT15_CHANGED');draft15++;draftId=v.id;continue;}
  if(v.id==='ad159757-29ff-4e8d-8d7e-cce53e4ab776'){
    ok(a.versionString==='1.0.12'&&a.releaseType==='MANUAL'&&(a.appVersionState??a.appStoreState)==='READY_FOR_DISTRIBUTION'&&link?.id==='6ba8b716-93a0-42a6-bac2-5510e9f50866','LIVE_VERSION_CHANGED');live++;
  }
  vrows.push([v.id,a.versionString,a.appVersionState??a.appStoreState,a.releaseType??null,link?.id??null]);
 }
 ok(live===1&&gen13===1&&gen14===1&&draft15===1&&sha(vrows.sort((a,b)=>a[0].localeCompare(b[0])))===VERSIONHASH,'APP_STORE_BASELINE_CHANGED');
 const appLoc=await list('apps/'+APP+'/betaAppLocalizations',fields('betaAppLocalizations','locale','description','feedbackEmail'));
 ok(appLoc.length===2&&appLoc.every(x=>present(x.attributes.description)&&present(x.attributes.feedbackEmail)&&Object.hasOwn(expected,x.attributes.locale))&&new Set(appLoc.map(x=>x.attributes.locale)).size===2,'APP_LOCALIZATIONS_INCOMPLETE');
 const contact=await data('apps/'+APP+'/betaAppReviewDetail?fields%5BbetaAppReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactPhone%2CcontactEmail%2CdemoAccountRequired%2CdemoAccountName');
 ok(['contactFirstName','contactLastName','contactPhone','contactEmail'].every(k=>present(contact.attributes[k]))&&contact.attributes.demoAccountRequired===true&&present(contact.attributes.demoAccountName),'REVIEW_CONTACT_INCOMPLETE');
 const loc=await list('builds/'+BUILD+'/betaBuildLocalizations',fields('betaBuildLocalizations','locale','whatsNew'));
 ok(loc.every(x=>Object.hasOwn(expected,x.attributes.locale))&&new Set(loc.map(x=>x.attributes.locale)).size===loc.length,'UNKNOWN_BUILD_LOCALE');
 ok(target?.type==='betaTesters'&&target.id&&newTesters.every(t=>t.id===target.id),'TARGET_RELATION_MISMATCH');
 ok(newGroup?.id==='5d09d01a-363f-46ad-ac8c-53e50a42f7b7'&&newGroup.assigned&&details.attributes.autoNotifyEnabled===false&&sub?.type==='betaAppReviewSubmissions'&&review==='APPROVED'&&details.attributes.externalBuildState==='IN_BETA_TESTING'&&newTesters.length===1,'PILOT_SCOPE_CHANGED');
 return {details,sub,review,newGroup,loc,target,newTesters,candidateId,candidateGroups,number,draftId};
}

const rel=(type,id)=>({data:{type,id}});
const state=a=>a.appVersionState??a.appStoreState;
const present2=s=>typeof s==='string'&&s.trim().length>0;
const historyIds=["08099335-248f-46b3-a198-d7a65d289853","1a544437-3792-4e93-a401-0116fe2fb3b3","2293bf30-cce3-4610-8553-a373485c8778","3fd00b7c-a2b5-43e3-997a-9844e4ad159c","5f2db998-b373-4a2d-b2d4-8d036caf7309","8256bd7d-cdfa-44bc-b270-2467738e878d","a05bab72-e269-45c0-810c-280679e1ddaf","bdb526c1-4fc7-4289-8039-b8b6f81633b5","c013c60b-0b09-4168-8b13-9c968732d3fd","e6a806a1-dee4-4ce5-bb15-aecb21ef2ac0","c6febe60-8dde-4578-884f-8d30d8b8645b"].sort();
async function subs(){return (await all('apps/'+APP+'/reviewSubmissions',fields('reviewSubmissions','platform','state','submittedDate'),read)).filter(x=>x.attributes.platform==='IOS')}
async function checkHistory(){const xs=await subs();ok(JSON.stringify(xs.map(x=>x.id).sort())===JSON.stringify(historyIds)&&xs.every(x=>x.attributes.state==='COMPLETE'),'REVIEW_HISTORY_CHANGED');}
async function checkMetadata(){
 const locs=await list('appStoreVersions/'+DRAFT_ID+'/appStoreVersionLocalizations',fields('appStoreVersionLocalizations','locale','description','keywords','supportUrl','whatsNew'));
 ok(locs.length===1&&locs[0].id==='f12309a4-caa4-4803-8196-2e5847e946bb'&&locs[0].attributes.locale==='ja'&&['description','keywords','supportUrl','whatsNew'].every(k=>present2(locs[0].attributes[k])),'DRAFT_METADATA_INCOMPLETE');
 const loc=locs[0];
 ok(loc.attributes.whatsNew==='バトル画面の表示と操作性を改善しました。対戦の安定性を向上し、App Storeの紹介画像を刷新しました。','RELEASE_NOTES_CHANGED');
 const sets=await list('appStoreVersionLocalizations/'+loc.id+'/appScreenshotSets',fields('appScreenshotSets','screenshotDisplayType'));
 ok(sets.length===2&&sets.some(x=>x.attributes.screenshotDisplayType==='APP_IPHONE_67')&&sets.some(x=>x.attributes.screenshotDisplayType==='APP_IPAD_PRO_3GEN_129'),'SCREENSHOT_SET_MISMATCH');
 for(const set of sets){
  const shots=await list('appScreenshotSets/'+set.id+'/appScreenshots',fields('appScreenshots','fileName','assetDeliveryState'));
  const prefix=set.attributes.screenshotDisplayType==='APP_IPHONE_67'?'MUSHIVERSE_AppStore_':'MUSHIVERSE_iPad_';
  const names=['01_battle','02_gacha','03_cards','04_detail','05_kuromu'].map(s=>prefix+s+'.jpg');
  ok(shots.length===5&&shots.every(x=>x.attributes.assetDeliveryState?.state==='COMPLETE')&&JSON.stringify(shots.map(x=>x.attributes.fileName))===JSON.stringify(names),'SCREENSHOT_ASSET_MISMATCH');
 }
 ok((await list('appStoreVersionLocalizations/'+loc.id+'/appPreviewSets',fields('appPreviewSets','previewType'))).length===0,'OLD_PREVIEW_STILL_PRESENT');
 const details=await data('appStoreVersions/'+DRAFT_ID+'/appStoreReviewDetail?fields%5BappStoreReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactEmail%2CcontactPhone%2CdemoAccountRequired%2CdemoAccountName%2CdemoAccountPassword');
 ok(details?.attributes.demoAccountRequired===true&&['contactFirstName','contactLastName','contactEmail','contactPhone','demoAccountName','demoAccountPassword'].every(k=>present2(details.attributes[k])),'REVIEW_DEMO_INCOMPLETE');
 const infos=await list('apps/'+APP+'/appInfos');const editable=infos.filter(i=>i.id==='2f8f050f-1af4-47c7-94b1-1b098b4ee984');
 ok(editable.length===1,'DRAFT_APP_INFO_MISSING');
 for(const [key,id] of [['primaryCategory','GAMES'],['primarySubcategoryOne','GAMES_CARD'],['primarySubcategoryTwo','GAMES_STRATEGY']]){
  ok((await data('appInfos/'+editable[0].id+'/relationships/'+key))?.id===id,'CATEGORY_MISMATCH');
 }
 return true;
}
async function main(){
 await audit(false,['PREPARE_FOR_SUBMISSION']);await checkHistory();await checkMetadata();
 console.log(JSON.stringify({stage:'review-preflight',version:DRAFT_ID,build:GENERAL_ID,buildNumber:GENERAL_NUMBER,manual:true,newScreenshots:10,oldPreviewRemoved:true,categories:'GAMES/CARD/STRATEGY',writes:0}));
 await apple('appStoreVersions/'+DRAFT_ID+'/relationships/build','PATCH',rel('builds',GENERAL_ID));
 await audit(true,['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW']);await checkHistory();
 console.log(JSON.stringify({stage:'attached',version:DRAFT_ID,build:GENERAL_ID,manual:true}));
 const created=await apple('reviewSubmissions','POST',{data:{type:'reviewSubmissions',attributes:{platform:'IOS'},relationships:{app:rel('apps',APP)}}});
 const sid=created?.data?.id;ok(created?.data?.type==='reviewSubmissions'&&typeof sid==='string','NEW_SUBMISSION_MISSING');
 console.log(JSON.stringify({stage:'submission-created',submission:sid}));
 const item=await apple('reviewSubmissionItems','POST',{data:{type:'reviewSubmissionItems',relationships:{reviewSubmission:rel('reviewSubmissions',sid),appStoreVersion:rel('appStoreVersions',DRAFT_ID)}}});
 ok(item?.data?.type==='reviewSubmissionItems'&&typeof item.data.id==='string','ITEM_MISSING');
 async function exactItems(){
  const q=await read('reviewSubmissions/'+sid+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200');
  ok(!q.links?.next&&q.data?.length===1&&q.data[0].id===item.data.id&&q.data[0].relationships?.appStoreVersion?.data?.id===DRAFT_ID,'SINGLE_REVIEW_ITEM_REQUIRED');
  ok(q.included?.length===1&&q.included[0].id===DRAFT_ID&&q.included[0].attributes.versionString==='1.0.15'&&q.included[0].attributes.platform==='IOS'&&q.included[0].attributes.releaseType==='MANUAL','INCLUDED_MANUAL_VERSION_REQUIRED');
  const sub=await data('reviewSubmissions/'+sid+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion');
  ok(sub.id===sid&&sub.attributes.platform==='IOS'&&sub.relationships?.appStoreVersionForReview?.data?.id===DRAFT_ID&&sub.relationships?.items?.data?.length===1&&sub.relationships.items.data[0].id===item.data.id,'EXACT_SUBMISSION_CHANGED');
  return {item:item.data.id,itemState:q.data[0].attributes.state,versionState:q.included[0].attributes.appVersionState,submissionState:sub.attributes.state};
 }
 let exact;
 for(let i=0;i<10;i++){exact=await exactItems();if(exact.itemState==='READY_FOR_REVIEW'&&exact.versionState==='READY_FOR_REVIEW'&&exact.submissionState==='READY_FOR_REVIEW')break;await new Promise(r=>setTimeout(r,2000))}
 ok(exact?.itemState==='READY_FOR_REVIEW'&&exact.versionState==='READY_FOR_REVIEW'&&exact.submissionState==='READY_FOR_REVIEW','EXACT_READY_ITEM_REQUIRED');
 await audit(true,['READY_FOR_REVIEW']);await checkMetadata();
 console.log(JSON.stringify({stage:'ready-for-submit',submission:sid,version:DRAFT_ID,build:GENERAL_ID,...exact,manualRelease:true}));
 await apple('reviewSubmissions/'+sid,'PATCH',{data:{type:'reviewSubmissions',id:sid,attributes:{submitted:true}}});
 console.log(JSON.stringify({stage:'submitted',submitted:true,submission:sid,version:DRAFT_ID,build:GENERAL_ID,manual:true,publicRelease:false}));
 for(let i=0;i<12;i++){
  const v=await data('appStoreVersions/'+DRAFT_ID+'?fields%5BappStoreVersions%5D=versionString%2CappVersionState%2CappStoreState%2CreleaseType');
  const review=await data('reviewSubmissions/'+sid+'?fields%5BreviewSubmissions%5D=state%2Cplatform');
  if(['WAITING_FOR_REVIEW','IN_REVIEW'].includes(review.attributes.state)&&['WAITING_FOR_REVIEW','IN_REVIEW'].includes(state(v.attributes))){
   await audit(true,['WAITING_FOR_REVIEW','IN_REVIEW']);const final=await exactItems();
   console.log(JSON.stringify({stage:'review-verified',reviewState:review.attributes.state,version:DRAFT_ID,build:GENERAL_ID,buildNumber:GENERAL_NUMBER,manual:true,publicRelease:false,submission:sid,...final}));return;
  }
  await new Promise(r=>setTimeout(r,4000));
 }
 throw Error('SUBMITTED_CONFIRMATION_PENDING');
}
try{await main()}catch(e){const msg=String(e?.message??'UNKNOWN');console.error('Review stopped: '+(/^[A-Z_]+$/.test(msg)?msg:msg.match(/HTTP \d{3}$/)?.[0]??'UNKNOWN'));process.exitCode=1;}
