// Owner approved 1.0.15 draft metadata/creative refresh only. Never submit, release, or mutate a live version here.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const APP='6826061606',LIVE='68c54414-a7ee-4a36-aec5-d5925aa8df78',LIVE_BUILD='bdaad45b-c8a0-4d23-8d7b-2320f9c54baa';
const REF='refs/heads/dev/rikuto2-general15-store-media-20270101',NOTES='バトル画面の表示と操作性を改善しました。対戦の安定性を向上し、App Storeの紹介画像を刷新しました。';
const TYPES={phone:'APP_IPHONE_67',pad:'APP_IPAD_PRO_3GEN_129'};
const names=['01_battle','02_gacha','03_cards','04_detail','05_kuromu'];
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ok=(v,m)=>{if(!v)throw Error(m)};
const read=p=>apple(p,'GET'),data=async p=>(await read(p)).data,list=(p,q={})=>all(p,q,read);
const f=(type,...keys)=>({['fields['+type+']']:keys.join(',')});
const rel=(type,id)=>({data:{type,id}});
const state=v=>v.attributes?.appVersionState??v.attributes?.appStoreState;
const sort=x=>x.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let writes=0;
async function write(p,m,b){const r=await apple(p,m,b);writes++;return r}
async function inventory(ver){
 const locs=await list('appStoreVersions/'+ver.id+'/appStoreVersionLocalizations',f('appStoreVersionLocalizations','locale','whatsNew','description','keywords','supportUrl'));
 const result=[];
 for(const loc of locs){
  const sets=await list('appStoreVersionLocalizations/'+loc.id+'/appScreenshotSets',f('appScreenshotSets','screenshotDisplayType'));
  const previews=await list('appStoreVersionLocalizations/'+loc.id+'/appPreviewSets',f('appPreviewSets','previewType'));
  const screens=[],videos=[];
  for(const set of sets){
   const shots=await list('appScreenshotSets/'+set.id+'/appScreenshots',f('appScreenshots','fileName','fileSize','sourceFileChecksum','assetDeliveryState'));
   screens.push({id:set.id,type:set.attributes.screenshotDisplayType,shots});
  }
  for(const set of previews){
   const ps=await list('appPreviewSets/'+set.id+'/appPreviews',f('appPreviews','fileName','fileSize','sourceFileChecksum','assetDeliveryState'));
   videos.push({id:set.id,type:set.attributes.previewType,previews:ps});
  }
  result.push({loc,screens,videos});
 }
 return result;
}
function mediaKeys(i){return i.flatMap(l=>[l.loc.id,...l.screens.flatMap(s=>[s.id,...s.shots.map(x=>x.id)]),...l.videos.flatMap(s=>[s.id,...s.previews.map(x=>x.id)])]);}
function fingerprint(i){return sha(sort(i.map(l=>[l.loc.id,l.loc.attributes.locale,sha(l.loc.attributes),sort(l.screens.map(s=>[s.id,s.type,sort(s.shots.map(x=>[x.id,x.attributes.fileName,x.attributes.fileSize,x.attributes.sourceFileChecksum,x.attributes.assetDeliveryState?.state]))])),sort(l.videos.map(s=>[s.id,s.type,sort(s.previews.map(x=>[x.id,x.attributes.fileName,x.attributes.fileSize,x.attributes.sourceFileChecksum,x.attributes.assetDeliveryState?.state]))]))])));}
async function categories(){
 const infos=await list('apps/'+APP+'/appInfos'); const rows=[];
 for(const i of infos){
  const values={};for(const k of ['primaryCategory','primarySubcategoryOne','primarySubcategoryTwo','secondaryCategory']){
    let x;try{x=await data('appInfos/'+i.id+'/relationships/'+k)}catch(e){if(!/HTTP 404$/.test(String(e.message))||k==='primaryCategory')throw e;x=null}
    values[k]=x?.id??null;
  }
  rows.push({id:i.id,state:i.attributes.appInfoState??i.attributes.appStoreState,values});
 }
 return rows;
}
async function source(dir,prefix){
 const rows=[];for(const n of names){
  const fileName=prefix+n+'.jpg',bytes=await readFile(join(dir,fileName));
  ok(bytes.length>10000&&bytes.length<10000000&&bytes[0]===0xff&&bytes[1]===0xd8,'ASSET_FILE_INVALID');
  rows.push({fileName,bytes,checksum:createHash('md5').update(bytes).digest('hex')});
 }
 return rows;
}
async function upload(set,asset){
 const old=await list('appScreenshotSets/'+set+'/appScreenshots',f('appScreenshots','fileName','fileSize','sourceFileChecksum','assetDeliveryState'));
 const matches=old.filter(x=>x.attributes.fileName===asset.fileName);
 if(matches.length){ok(matches.length===1&&matches[0].attributes.fileSize===asset.bytes.length&&matches[0].attributes.sourceFileChecksum===asset.checksum&&matches[0].attributes.assetDeliveryState?.state==='COMPLETE','EXISTING_ASSET_NOT_IDENTICAL');return matches[0].id;}
 ok(old.length<10,'SCREENSHOT_CAPACITY');
 const result=await write('appScreenshots','POST',{data:{type:'appScreenshots',attributes:{fileName:asset.fileName,fileSize:asset.bytes.length},relationships:{appScreenshotSet:rel('appScreenshotSets',set)}}});
 const rec=result?.data,ops=rec?.attributes?.uploadOperations;
 ok(rec?.type==='appScreenshots'&&typeof rec.id==='string'&&Array.isArray(ops)&&ops.length>0,'UPLOAD_RESERVATION_FAILED');
 let pos=0;
 for(const op of [...ops].sort((a,b)=>a.offset-b.offset)){
  const u=new URL(op.url);
  ok(u.protocol==='https:'&&u.hostname.endsWith('.apple.com')&&!u.username&&!u.password&&!u.hash&&op.method==='PUT'&&Number.isSafeInteger(op.offset)&&Number.isSafeInteger(op.length)&&op.offset===pos&&op.length>0&&pos+op.length<=asset.bytes.length&&Array.isArray(op.requestHeaders),'UNSAFE_UPLOAD_OPERATION');
  const headers=new Headers();for(const h of op.requestHeaders){ok(typeof h.name==='string'&&typeof h.value==='string'&&!/^(authorization|cookie|proxy-authorization)$/i.test(h.name),'UNSAFE_UPLOAD_HEADER');headers.set(h.name,h.value);}
  const response=await fetch(u,{method:'PUT',headers,body:asset.bytes.subarray(pos,pos+op.length),redirect:'error',signal:AbortSignal.timeout(120000)});
  ok(response.ok,'ASSET_UPLOAD_FAILED');pos+=op.length;
 }
 ok(pos===asset.bytes.length,'UPLOAD_SIZE_MISMATCH');
 await write('appScreenshots/'+rec.id,'PATCH',{data:{type:'appScreenshots',id:rec.id,attributes:{uploaded:true,sourceFileChecksum:asset.checksum}}});
 return rec.id;
}
async function waitComplete(ids){
 for(let i=0;i<25;i++){
  const rows=await Promise.all(ids.map(id=>data('appScreenshots/'+id+'?fields%5BappScreenshots%5D=fileName%2CfileSize%2CsourceFileChecksum%2CassetDeliveryState')));
  ok(rows.every(x=>!['FAILED','ERROR','INVALID'].includes(x.attributes?.assetDeliveryState?.state)),'ASSET_PROCESSING_FAILED');
  if(rows.every(x=>x.attributes?.assetDeliveryState?.state==='COMPLETE'))return rows;
  await delay(3000);
 }
 throw Error('ASSET_PROCESSING_PENDING');
}
async function run(){
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF===REF&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.MEDIA_PROOF==='true','MEDIA_GUARD');
 const apps=await list('apps',{'filter[bundleId]':'com.rikuto.mushiverse',...f('apps','bundleId')});
 ok(apps.length===1&&apps[0].id===APP,'APP_MISMATCH');
 const versions=(await list('apps/'+APP+'/appStoreVersions',f('appStoreVersions','versionString','platform','appStoreState','appVersionState','releaseType'))).filter(v=>v.attributes.platform==='IOS');
 const live=versions.find(v=>v.id===LIVE),drafts=versions.filter(v=>v.attributes.versionString==='1.0.15');
 ok(live?.attributes.versionString==='1.0.14'&&state(live)==='READY_FOR_DISTRIBUTION'&&live.attributes.releaseType==='MANUAL'&&(await data('appStoreVersions/'+LIVE+'/relationships/build'))?.id===LIVE_BUILD,'LIVE_VERSION_MISMATCH');
 ok(drafts.length===1&&state(drafts[0])==='PREPARE_FOR_SUBMISSION'&&drafts[0].attributes.releaseType==='MANUAL','DRAFT_MISMATCH');
 const draft=drafts[0];ok((await data('appStoreVersions/'+draft.id+'/relationships/build'))===null,'DRAFT_ALREADY_ATTACHED');
 const locs=await inventory(draft);ok(locs.length===1&&locs[0].loc.attributes.locale==='ja','DRAFT_LOCALE_MISMATCH');
 const d=locs[0],loc=d.loc;
 const liveBefore=await inventory(live),liveHash=fingerprint(liveBefore),protectedIds=new Set();
 for(const v of versions.filter(x=>x.id!==draft.id)){const i=v.id===live.id?liveBefore:await inventory(v);for(const id of mediaKeys(i))protectedIds.add(id)}
 ok(mediaKeys(locs).every(id=>!protectedIds.has(id)),'DRAFT_ASSETS_SHARED_WITH_OLD_VERSION');
 const expectedOld=[[ 'APP_IPHONE_61',5],['APP_IPHONE_65',1],['APP_IPAD_PRO_3GEN_129',1]];
 ok(JSON.stringify(sort(d.screens.map(s=>[s.type,s.shots.length])))===JSON.stringify(sort(expectedOld))&&d.videos.length===1&&d.videos[0].type==='IPHONE_61'&&d.videos[0].previews.length===1,'DRAFT_MEDIA_BASELINE_CHANGED');
 const cs=await categories();const editable=cs.filter(x=>x.state==='PREPARE_FOR_SUBMISSION'),current=cs.filter(x=>x.state==='READY_FOR_SALE'||x.state==='READY_FOR_DISTRIBUTION');
 ok(editable.length===1&&current.length===1&&editable[0].values.primaryCategory==='GAMES'&&editable[0].values.primarySubcategoryOne==='GAMES_CARD'&&[null,'GAMES_STRATEGY'].includes(editable[0].values.primarySubcategoryTwo)&&editable[0].values.secondaryCategory===null,'DRAFT_CATEGORY_MISMATCH');
 const liveCategoryHash=sha(current),info=editable[0];
 const phone=await source('media/phone/store-iphone','MUSHIVERSE_AppStore_'),pad=await source('media/pad/store-ipad','MUSHIVERSE_iPad_');
 console.log(JSON.stringify({stage:'draft-media-preflight',draftVersion:draft.id,locale:loc.id,appInfo:info.id,oldMediaDisjoint:true,phone:phone.length,pad:pad.length,writes}));
 if(info.values.primarySubcategoryTwo!=='GAMES_STRATEGY'){
  await write('appInfos/'+info.id,'PATCH',{data:{type:'appInfos',id:info.id,relationships:{primaryCategory:rel('appCategories','GAMES'),primarySubcategoryOne:rel('appCategories','GAMES_CARD'),primarySubcategoryTwo:rel('appCategories','GAMES_STRATEGY')}}});
 }
 const newc=await categories();
 ok(sha(newc.filter(x=>x.state==='READY_FOR_SALE'||x.state==='READY_FOR_DISTRIBUTION'))===liveCategoryHash&&newc.some(x=>x.id===info.id&&x.values.primaryCategory==='GAMES'&&x.values.primarySubcategoryOne==='GAMES_CARD'&&x.values.primarySubcategoryTwo==='GAMES_STRATEGY'),'CATEGORY_POSTCHECK_FAILED');
 const ps=await write('appScreenshotSets','POST',{data:{type:'appScreenshotSets',attributes:{screenshotDisplayType:TYPES.phone},relationships:{appStoreVersionLocalization:rel('appStoreVersionLocalizations',loc.id)}}});
 const phoneSet=ps?.data?.id,padSet=d.screens.find(s=>s.type===TYPES.pad);
 ok(typeof phoneSet==='string'&&!protectedIds.has(phoneSet)&&padSet&&padSet.shots.length===1,'NEW_SET_MISMATCH');
 const phoneIds=[],padIds=[];
 for(const a of phone)phoneIds.push(await upload(phoneSet,a));
 for(const a of pad)padIds.push(await upload(padSet.id,a));
 const completed=await waitComplete([...phoneIds,...padIds]);
 ok(completed.length===10&&completed.every((x,i)=>x.attributes.fileName===[...phone,...pad][i].fileName&&x.attributes.fileSize===[...phone,...pad][i].bytes.length&&(!x.attributes.sourceFileChecksum||x.attributes.sourceFileChecksum===[...phone,...pad][i].checksum)),'COMPLETE_ASSET_MISMATCH');
 console.log(JSON.stringify({stage:'new-assets-complete',phone:phoneIds.length,pad:padIds.length,writes}));
 // Re-verify the editable version and asset disjointness before removing only draft media.
 const verifyDraft=await data('appStoreVersions/'+draft.id+'?fields%5BappStoreVersions%5D=versionString%2CappVersionState%2CappStoreState%2CreleaseType');
 ok(verifyDraft.attributes.versionString==='1.0.15'&&state(verifyDraft)==='PREPARE_FOR_SUBMISSION'&&verifyDraft.attributes.releaseType==='MANUAL'&&fingerprint(await inventory(live))===liveHash,'LIVE_OR_DRAFT_CHANGED');
 const latest=await inventory(draft),ld=latest[0];
 ok(latest.length===1&&ld.loc.id===loc.id&&mediaKeys(latest).every(id=>!protectedIds.has(id)),'DRAFT_ASSET_SCOPE_CHANGED');
 for(const s of d.screens.filter(x=>x.type!==TYPES.pad)){
  ok(ld.screens.some(x=>x.id===s.id&&x.shots.length===s.shots.length),'OLD_PHONE_SET_CHANGED');
  await write('appScreenshotSets/'+s.id,'DELETE');
 }
 const oldPadId=padSet.shots[0].id;ok(ld.screens.some(x=>x.id===padSet.id&&x.shots.some(y=>y.id===oldPadId))&&!padIds.includes(oldPadId),'OLD_PAD_SCOPE_CHANGED');
 await write('appScreenshots/'+oldPadId,'DELETE');
 for(const s of d.videos){ok(ld.videos.some(x=>x.id===s.id&&x.previews.length===s.previews.length),'OLD_VIDEO_CHANGED');await write('appPreviewSets/'+s.id,'DELETE')}
 // Preserve creator order in each set.
 for(const [set,ids] of [[phoneSet,phoneIds],[padSet.id,padIds]]){
  const actual=await list('appScreenshotSets/'+set+'/appScreenshots',f('appScreenshots','fileName','assetDeliveryState'));
  ok(actual.length===5&&actual.every(x=>ids.includes(x.id)&&x.attributes.assetDeliveryState?.state==='COMPLETE'),'NEW_SET_COUNT_MISMATCH');
  if(JSON.stringify(actual.map(x=>x.id))!==JSON.stringify(ids))await write('appScreenshotSets/'+set+'/relationships/appScreenshots','PATCH',{data:ids.map(id=>({type:'appScreenshots',id}))});
 }
 if(loc.attributes.whatsNew!==NOTES)await write('appStoreVersionLocalizations/'+loc.id,'PATCH',{data:{type:'appStoreVersionLocalizations',id:loc.id,attributes:{whatsNew:NOTES}}});
 const final=await inventory(draft);
 ok(final.length===1&&final[0].screens.length===2&&final[0].videos.length===0&&final[0].loc.attributes.whatsNew===NOTES&&final[0].screens.every(s=>s.shots.length===5&&s.shots.every(x=>x.attributes.assetDeliveryState?.state==='COMPLETE'))&&fingerprint(await inventory(live))===liveHash,'FINAL_MEDIA_VERIFY_FAILED');
 const checked=await categories();
 ok(sha(checked.filter(x=>x.state==='READY_FOR_SALE'||x.state==='READY_FOR_DISTRIBUTION'))===liveCategoryHash&&checked.some(x=>x.id===info.id&&x.values.primaryCategory==='GAMES'&&x.values.primarySubcategoryOne==='GAMES_CARD'&&x.values.primarySubcategoryTwo==='GAMES_STRATEGY'),'FINAL_CATEGORY_VERIFY_FAILED');
 console.log(JSON.stringify({stage:'draft-media-verified',draftVersion:draft.id,locale:loc.id,primary:'GAMES',subcategories:['GAMES_CARD','GAMES_STRATEGY'],screenshots:final[0].screens.map(x=>[x.type,x.shots.length]),previews:0,manual:true,liveUnchanged:true,writes}));
}
try{await run()}catch(e){const m=String(e?.message??'UNKNOWN');console.error('Draft media blocked: '+(/^[A-Z_]+$/.test(m)?m:m.match(/HTTP \d{3}$/)?.[0]??'UNKNOWN')+'; writes acknowledged '+writes);process.exitCode=1}
