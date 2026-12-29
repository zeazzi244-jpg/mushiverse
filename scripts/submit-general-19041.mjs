// Exact manual App Review for owner-authorized 1.0.12/19041 only. No release endpoint.
import {fileURLToPath} from 'node:url';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {verifyGeneralASC} from './check-general-upload-asc.mjs';
export const BRANCH='dev/rikuto2-general-review-submit-19041-20261229', APP='6826061606', VERSION='ad159757-29ff-4e8d-8d7e-cce53e4ab776', BUILD='6ba8b716-93a0-42a6-bac2-5510e9f50866', LOC='e512e42d-b392-4aa3-a80e-6f0a18752c87';
export const NOTES='・10連ガチャの開封演出を刷新し、カプセルを一つずつ開封できるようにしました。\n・バトルの効果音と操作画面を改善しました。\n・ホームにお知らせを追加しました。\n・図鑑とランキングの収集数が一致しない不具合を修正しました。\n・その他、動作の安定性を向上しました。';
const BASE=[["ad159757-29ff-4e8d-8d7e-cce53e4ab776","1.0.12","PREPARE_FOR_SUBMISSION","MANUAL",null],["894e663d-8b04-47f8-97fe-ca0e46570807","1.0.11","READY_FOR_DISTRIBUTION","MANUAL","ea1823ab-9c0a-4507-907c-6d34cfe85338"],["05c58436-2df0-4226-8d58-5d98528032f5","1.0.9","READY_FOR_DISTRIBUTION","MANUAL","97c061b9-5938-4b9c-8ca3-65e6270d281c"],["c550c1e6-7eaa-4924-8f3c-f4f4d5b2fa01","1.0.8","READY_FOR_DISTRIBUTION","AFTER_APPROVAL","ac23d0ff-70e5-4cb0-9a9f-bd90a6958646"],["cf4c3af2-37cd-4221-905b-d7cb7a637271","1.0.6","READY_FOR_DISTRIBUTION","MANUAL","a75ad00d-f064-4c1d-a48d-9fcce49a1420"],["2d85ce5d-d441-4303-b3c2-91f6b58060e1","1.0.5","READY_FOR_DISTRIBUTION","MANUAL","926f8bde-5dda-4cc2-91a6-2fcccf4d49e9"],["88963e15-016b-4d4e-872b-bc82a1cb02df","1.0.4","READY_FOR_DISTRIBUTION","MANUAL","5c40fa95-a328-4106-9a36-b494001d00f3"],["ee531c7c-0199-46bc-beff-0fe15786e06c","1.0.3","READY_FOR_DISTRIBUTION","MANUAL","42197dde-edab-4505-8818-ad5b63a5bea8"],["d8de52d6-fc01-491c-9814-1c3de179a8cc","1.0.2","READY_FOR_DISTRIBUTION","MANUAL","a83940d1-882e-42e4-b9b7-b07fea7b7353"],["688f2178-178f-4537-af4b-46b31b17df0c","1.0.1","READY_FOR_DISTRIBUTION","MANUAL","dc50166d-f48c-412a-9015-f9a852b23157"],["31f77498-47de-4b04-b6a6-14029ee981f2","1.0","READY_FOR_DISTRIBUTION","MANUAL","88de9a3b-7940-4a54-b3f4-2931ab1be238"]];
const SUBS=["08099335-248f-46b3-a198-d7a65d289853","2293bf30-cce3-4610-8553-a373485c8778","3ae31f97-d4af-4b6f-a338-c8bb11d9404f","3fd00b7c-a2b5-43e3-997a-9844e4ad159c","5f2db998-b373-4a2d-b2d4-8d036caf7309","8256bd7d-cdfa-44bc-b270-2467738e878d","a05bab72-e269-45c0-810c-280679e1ddaf","ab412324-6723-4fd9-8f6f-5a7cd92acd69","c013c60b-0b09-4168-8b13-9c968732d3fd","e6a806a1-dee4-4ce5-bb15-aecb21ef2ac0"];
const ok=(x,m)=>{if(!x)throw Error(m)}, present=x=>typeof x==='string'&&x.trim().length>0;
const eq=(a,b)=>JSON.stringify([...a].sort((x,y)=>JSON.stringify(x).localeCompare(JSON.stringify(y))))===JSON.stringify([...b].sort((x,y)=>JSON.stringify(x).localeCompare(JSON.stringify(y))));
const rel=(type,id)=>({data:{type,id}});
const idOk=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]+$/.test(x);
export function mode(env=process.env){return env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&env.GITHUB_REF==='refs/heads/'+BRANCH&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GENERAL_REVIEW_APPROVED==='true'&&/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??'')&&env.GENERAL_REVIEW_GUARD_SHA===env.GITHUB_SHA}
export function checkVersionRows(rows,{attached=false,states=['PREPARE_FOR_SUBMISSION']}={}){
 const target=rows.filter(r=>r[0]===VERSION);ok(target.length===1&&target[0][1]==='1.0.12'&&states.includes(target[0][2])&&target[0][3]==='MANUAL'&&target[0][4]===(attached?BUILD:null),'EXACT_VERSION_MANUAL_STATE');
 ok(eq(rows.filter(r=>r[0]!==VERSION),BASE.filter(r=>r[0]!==VERSION)),'OTHER_APP_STORE_VERSION_CHANGED');
}
export function checkReviewItems(items){ok(items.length===1&&items[0].relationships?.appStoreVersion?.data?.id===VERSION&&items[0].relationships.appStoreVersion.data.type==='appStoreVersions','EXACT_SINGLE_REVIEW_ITEM_REQUIRED')}
async function readVersions(read){
 const rows=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform,appVersionState,appStoreState,releaseType'},read);
 const out=[];for(const v of rows.filter(x=>x.attributes.platform==='IOS')){const build=(await read('appStoreVersions/'+v.id+'/relationships/build')).data;ok(build===null||build?.type==='builds'&&idOk(build.id),'BUILD_RELATION_UNVERIFIED');out.push([v.id,v.attributes.versionString,v.attributes.appVersionState??v.attributes.appStoreState,v.attributes.releaseType,build?.id??null]);}return out;
}
async function readSubs(read){return (await all('apps/'+APP+'/reviewSubmissions',{'fields[reviewSubmissions]':'platform,state,submittedDate'},read)).filter(r=>r.attributes.platform==='IOS')}
async function checkMetadata(read){
 const locs=await all('appStoreVersions/'+VERSION+'/appStoreVersionLocalizations',{'fields[appStoreVersionLocalizations]':'locale,description,keywords,supportUrl,whatsNew'},read);
 ok(locs.length===1&&locs[0].id===LOC&&locs[0].attributes.locale==='ja'&&['description','keywords','supportUrl'].every(k=>present(locs[0].attributes[k])),'EXACT_JAPANESE_METADATA');
 const sets=await all('appStoreVersionLocalizations/'+LOC+'/appScreenshotSets',{'fields[appScreenshotSets]':'screenshotDisplayType'},read);
 const counts=[];for(const set of sets){const shots=await all('appScreenshotSets/'+set.id+'/appScreenshots',{'fields[appScreenshots]':'assetDeliveryState'},read);ok(shots.length>0&&shots.every(x=>x.attributes?.assetDeliveryState?.state==='COMPLETE'),'SCREENSHOT_NOT_COMPLETE');counts.push([set.attributes.screenshotDisplayType,shots.length]);}
 ok(eq(counts,[['APP_IPHONE_61',5],['APP_IPHONE_65',1],['APP_IPAD_PRO_3GEN_129',1]]),'EXISTING_SCREENSHOTS_CHANGED');
 // Review account and contact are already configured on this exact draft; do not alter
 // or disclose credentials. Read only a presence check in the ephemeral runner.
 const detail=(await read('appStoreVersions/'+VERSION+'/appStoreReviewDetail?fields%5BappStoreReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactEmail%2CcontactPhone%2CdemoAccountRequired%2CdemoAccountName%2CdemoAccountPassword')).data;
 ok(detail?.id==='8ffb0987-d35e-4c53-a9ce-34e562b3e5d2'&&['contactFirstName','contactLastName','contactEmail','contactPhone','demoAccountName','demoAccountPassword'].every(k=>present(detail.attributes?.[k]))&&detail.attributes.demoAccountRequired===true,'EXISTING_REVIEW_ACCESS_NOT_COMPLETE');
 return locs[0].attributes.whatsNew;
}
export async function submit({get=apple,env=process.env,verifyUpload=verifyGeneralASC,report=console.log}={}){
 ok(mode(env),'EXACT_OWNER_APPROVED_MANUAL_MODE_ONLY');
 const read=p=>get(p,'GET');
 const sha='370e8eabddda14834550f9f9dea0668139c01bc7';
 await verifyUpload({get,mode:'post',env:{GITHUB_REF:'refs/heads/dev/rikuto2-general-candidate-20261229',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:sha,GENERAL_CANDIDATE:'true',REVIEW_CANDIDATE:'true',TESTFLIGHT_INTERNAL:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',REQUESTED_CANDIDATE_VERSION:'1.0.12',GENERAL_GUARD_SHA:sha,SIGNED_BUILD_NUMBER:'19041',GENERAL_ASC_ATTACHMENTS_SHA:'fd02e5ab74aee3ffaf7afd34a1219de3ba571c71316a1fbd8f0a84f66e6571f1',GENERAL_ASC_GROUPS_SHA:'7372d07c29a09d525d8d0a680e8dc567d889c92304d8fc0ad50078da8707ba69'}});
 checkVersionRows(await readVersions(read));
 const subs=await readSubs(read);ok(eq(subs.map(x=>x.id),SUBS)&&subs.every(x=>x.attributes.state==='COMPLETE'),'UNEXPECTED_EXISTING_REVIEW_SUBMISSION');
 const notes=await checkMetadata(read);
 if(notes!==NOTES){
  await get('appStoreVersionLocalizations/'+LOC,'PATCH',{data:{type:'appStoreVersionLocalizations',id:LOC,attributes:{whatsNew:NOTES}}});
  ok((await read('appStoreVersionLocalizations/'+LOC+'?fields%5BappStoreVersionLocalizations%5D=whatsNew')).data?.attributes?.whatsNew===NOTES,'RELEASE_NOTES_NOT_VERIFIED');
 }
 report('Release notes and existing reviewer metadata verified; manual release unchanged.');
 await get('appStoreVersions/'+VERSION+'/relationships/build','PATCH',rel('builds',BUILD));
 checkVersionRows(await readVersions(read),{attached:true});
 report('Exact 19041 attached to manual 1.0.12 draft.');
 const create=await get('reviewSubmissions','POST',{data:{type:'reviewSubmissions',attributes:{platform:'IOS'},relationships:{app:rel('apps',APP)}}});
 const sid=create?.data?.id;ok(create?.data?.type==='reviewSubmissions'&&idOk(sid),'NEW_REVIEW_SUBMISSION_ID_UNVERIFIED');
 report('New review submission created ID '+sid);
 const created=await get('reviewSubmissionItems','POST',{data:{type:'reviewSubmissionItems',relationships:{reviewSubmission:rel('reviewSubmissions',sid),appStoreVersion:rel('appStoreVersions',VERSION)}}});
 ok(created?.data?.type==='reviewSubmissionItems'&&idOk(created.data.id),'NEW_ITEM_ID_UNVERIFIED');
 const items=await all('reviewSubmissions/'+sid+'/items',{'fields[reviewSubmissionItems]':'appStoreVersion'},read);
 checkReviewItems(items);
 checkVersionRows(await readVersions(read),{attached:true,states:['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW']});
 report('Review draft contains one item: exact manual 1.0.12 (19041), no IAP.');
 await get('reviewSubmissions/'+sid,'PATCH',{data:{type:'reviewSubmissions',id:sid,attributes:{submitted:true}}});
 for(let i=0;i<6;i++){
  const current=(await read('reviewSubmissions/'+sid+'?fields%5BreviewSubmissions%5D=state%2Cplatform')).data;
  const state=current?.attributes?.state;
  const rows=await readVersions(read);
  if(['WAITING_FOR_REVIEW','IN_REVIEW'].includes(state)){
   checkVersionRows(rows,{attached:true,states:['WAITING_FOR_REVIEW','IN_REVIEW']});
   checkReviewItems(await all('reviewSubmissions/'+sid+'/items',{'fields[reviewSubmissionItems]':'appStoreVersion'},read));
   return {submissionId:sid,reviewState:state,build:'19041',version:'1.0.12',versionId:VERSION,manualRelease:true,publicRelease:false};
  }
  if(i<5)await new Promise(r=>setTimeout(r,3000));
 }
 throw Error('REVIEW_SUBMISSION_SENT_BUT_STATE_UNVERIFIED');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await submit()));}
 catch(e){const m=String(e?.message??'');console.error(/^[A-Z_]+$/.test(m)?m:/HTTP \d+$/.test(m)?'Apple API '+m.match(/HTTP \d+$/)[0]:'General review stopped; inspect confirmed prior step.');process.exitCode=1}
}
