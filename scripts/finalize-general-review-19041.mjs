import {fileURLToPath} from 'node:url';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {APP,VERSION,BUILD,LOC,NOTES,checkVersionRows} from './submit-general-19041.mjs';
import {SID,GOOD_DRAFT,GOOD_PUBLIC,FAILED_PREVIEW} from './resume-general-19041.mjs';
export const BRANCH='dev/rikuto2-general-review-finalize-19041-20261229', ITEM='MWE1NDQ0MzctMzc5Mi00ZTkzLWE0MDEtMDExNmZlMmZiM2IzfDZ8ODk4OTg3NjYw';
const OLD=["08099335-248f-46b3-a198-d7a65d289853","2293bf30-cce3-4610-8553-a373485c8778","3ae31f97-d4af-4b6f-a338-c8bb11d9404f","3fd00b7c-a2b5-43e3-997a-9844e4ad159c","5f2db998-b373-4a2d-b2d4-8d036caf7309","8256bd7d-cdfa-44bc-b270-2467738e878d","a05bab72-e269-45c0-810c-280679e1ddaf","ab412324-6723-4fd9-8f6f-5a7cd92acd69","c013c60b-0b09-4168-8b13-9c968732d3fd","e6a806a1-dee4-4ce5-bb15-aecb21ef2ac0"];
const ok=(x,m)=>{if(!x)throw Error(m)};
const states=['WAITING_FOR_REVIEW','IN_REVIEW'];
export function mode(e=process.env){return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+BRANCH&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_RUN_ATTEMPT==='1'&&e.GENERAL_FINALIZE_APPROVED==='true'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&e.GENERAL_FINALIZE_GUARD_SHA===e.GITHUB_SHA}
export function verifyIncluded(q){
 ok(!q.links?.next&&Array.isArray(q.data)&&q.data.length===1&&q.data[0].id===ITEM&&q.data[0].type==='reviewSubmissionItems'&&q.data[0].relationships?.appStoreVersion?.data?.type==='appStoreVersions'&&q.data[0].relationships.appStoreVersion.data.id===VERSION,'EXACT_SINGLE_REVIEW_ITEM_REQUIRED');
 ok(q.included?.length===1&&q.included[0].id===VERSION&&q.included[0].type==='appStoreVersions'&&q.included[0].attributes?.versionString==='1.0.12'&&q.included[0].attributes.platform==='IOS'&&q.included[0].attributes.releaseType==='MANUAL','EXACT_INCLUDED_MANUAL_VERSION_REQUIRED');
 return q.included[0].attributes.appVersionState;
}
async function versions(read){const rows=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform,appVersionState,appStoreState,releaseType'},read),out=[];for(const v of rows.filter(x=>x.attributes.platform==='IOS')){const b=(await read('appStoreVersions/'+v.id+'/relationships/build')).data;out.push([v.id,v.attributes.versionString,v.attributes.appVersionState??v.attributes.appStoreState,v.attributes.releaseType,b?.id??null])}return out;}
async function checkPreviews(read){
 for(const [loc,set,id] of [[LOC,'931f4383-f46a-4c31-8657-06feba6c7837',GOOD_DRAFT],['708743fd-4f6f-41bf-9034-f0f7a7f53dc1','ab08d3dd-6323-499b-a006-d3c45dc671da',GOOD_PUBLIC]]){
  const sets=await all('appStoreVersionLocalizations/'+loc+'/appPreviewSets',{'fields[appPreviewSets]':'previewType'},read);
  ok(sets.length===1&&sets[0].id===set,'PREVIEW_SET_CHANGED');
  const p=await all('appPreviewSets/'+set+'/appPreviews',{'fields[appPreviews]':'assetDeliveryState,videoDeliveryState,videoUrl,fileSize'},read);
  ok(p.length===1&&p[0].id===id&&p[0].id!==FAILED_PREVIEW&&p[0].attributes.assetDeliveryState.state==='COMPLETE'&&p[0].attributes.videoDeliveryState.state==='COMPLETE'&&p[0].attributes.fileSize===20006218&&p[0].attributes.videoUrl,'VALID_PREVIEW_NOT_PRESERVED');
 }
}
const includeQuery='reviewSubmissions/'+SID+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200';
const submissionQuery='reviewSubmissions/'+SID+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion';
function checkSub(q){const s=q.data,rels=s?.relationships;ok(s?.id===SID&&s.attributes?.platform==='IOS'&&rels?.appStoreVersionForReview?.data?.id===VERSION&&rels.appStoreVersionForReview.data.type==='appStoreVersions'&&rels.items?.data?.length===1&&rels.items.data[0].id===ITEM,'EXACT_SUBMISSION_RELATIONSHIP_REQUIRED');return s.attributes.state;}
export async function finalize({get=apple,env=process.env,report=console.log}={}){
 ok(mode(env),'EXACT_FINALIZE_MODE_REQUIRED');const read=p=>get(p,'GET');
 const bs=await all('builds',{'filter[app]':APP,'filter[version]':'19041','fields[builds]':'version,processingState,buildAudienceType,expired,usesNonExemptEncryption'},read);
 ok(bs.length===1&&bs[0].id===BUILD&&bs[0].attributes.processingState==='VALID'&&bs[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&bs[0].attributes.expired===false&&bs[0].attributes.usesNonExemptEncryption===false,'BUILD_IDENTITY_CHANGED');
 checkVersionRows(await versions(read),{attached:true,states:['READY_FOR_REVIEW']});
 const loc=(await read('appStoreVersionLocalizations/'+LOC+'?fields%5BappStoreVersionLocalizations%5D=whatsNew')).data;
 ok(loc.attributes.whatsNew===NOTES,'RELEASE_NOTES_CHANGED');
 await checkPreviews(read);
 const subs=(await all('apps/'+APP+'/reviewSubmissions',{'fields[reviewSubmissions]':'platform,state'},read)).filter(x=>x.attributes.platform==='IOS');
 const prior=subs.filter(x=>x.id!==SID);
 ok(prior.length===OLD.length&&prior.every(x=>OLD.includes(x.id)&&x.attributes.state==='COMPLETE')&&subs.filter(x=>x.id===SID&&x.attributes.state==='READY_FOR_REVIEW').length===1,'REVIEW_SUBMISSION_SCOPE_CHANGED');
 ok(verifyIncluded(await read(includeQuery))==='READY_FOR_REVIEW'&&checkSub(await read(submissionQuery))==='READY_FOR_REVIEW','EXACT_READY_DRAFT_REQUIRED');
 report('Verified sole exact existing 19041 review item and manual release; no new draft, item or asset writes.');
 await get('reviewSubmissions/'+SID,'PATCH',{data:{type:'reviewSubmissions',id:SID,attributes:{submitted:true}}});
 for(let i=0;i<8;i++){
  const state=checkSub(await read(submissionQuery)),v=verifyIncluded(await read(includeQuery));
  if(states.includes(state)&&states.includes(v)){
   checkVersionRows(await versions(read),{attached:true,states});
   return {submissionId:SID,reviewState:state,versionState:v,build:'19041',version:'1.0.12',manualRelease:true,publicRelease:false};
  }
  if(i<7)await new Promise(r=>setTimeout(r,3000));
 }
 throw Error('SUBMISSION_SENT_BUT_STATUS_UNVERIFIED');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await finalize()));}
 catch(e){const m=String(e?.message??'');console.error(/^[A-Z_]+$/.test(m)?m:/HTTP \d+$/.test(m)?'Apple API '+m.match(/HTTP \d+$/)[0]:'Exact finalize stopped; inspect submission state.');process.exitCode=1;}
}
