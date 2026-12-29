import {fileURLToPath} from 'node:url';
import {apple,token} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {APP,VERSION,BUILD,LOC,NOTES,checkVersionRows,checkReviewItems} from './submit-general-19041.mjs';
export const BRANCH='dev/rikuto2-general-review-resume-19041-20261229', SID='1a544437-3792-4e93-a401-0116fe2fb3b3';
const OLD=["08099335-248f-46b3-a198-d7a65d289853","2293bf30-cce3-4610-8553-a373485c8778","3ae31f97-d4af-4b6f-a338-c8bb11d9404f","3fd00b7c-a2b5-43e3-997a-9844e4ad159c","5f2db998-b373-4a2d-b2d4-8d036caf7309","8256bd7d-cdfa-44bc-b270-2467738e878d","a05bab72-e269-45c0-810c-280679e1ddaf","ab412324-6723-4fd9-8f6f-5a7cd92acd69","c013c60b-0b09-4168-8b13-9c968732d3fd","e6a806a1-dee4-4ce5-bb15-aecb21ef2ac0"];
const ok=(x,m)=>{if(!x)throw Error(m)},rel=(type,id)=>({data:{type,id}});
export function mode(e=process.env){return e.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&e.GITHUB_REF==='refs/heads/'+BRANCH&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_RUN_ATTEMPT==='1'&&e.RESUME_REVIEW_APPROVED==='true'&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')&&e.RESUME_REVIEW_GUARD_SHA===e.GITHUB_SHA}
async function readVersions(read){const list=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform,appVersionState,appStoreState,releaseType'},read),out=[];for(const v of list.filter(x=>x.attributes.platform==='IOS')){const b=(await read('appStoreVersions/'+v.id+'/relationships/build')).data;out.push([v.id,v.attributes.versionString,v.attributes.appVersionState??v.attributes.appStoreState,v.attributes.releaseType,b?.id??null])}return out;}
async function readItems(read){return all('reviewSubmissions/'+SID+'/items',{'fields[reviewSubmissionItems]':'state,appStoreVersion'},read)}
const exact=(x)=>x?.attributes?.platform==='IOS'&&x.id===SID;
export async function resume({get=apple,add=undefined,env=process.env,report=console.log}={}){
 ok(mode(env),'EXACT_RESUME_MODE_REQUIRED');
 const read=p=>get(p,'GET');
 const bs=await all('builds',{'filter[app]':APP,'filter[version]':'19041','fields[builds]':'version,processingState,buildAudienceType,expired,usesNonExemptEncryption'},read);
 ok(bs.length===1&&bs[0].id===BUILD&&bs[0].attributes.processingState==='VALID'&&bs[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&bs[0].attributes.expired===false&&bs[0].attributes.usesNonExemptEncryption===false,'BUILD_IDENTITY_CHANGED');
 checkVersionRows(await readVersions(read),{attached:true,states:['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW']});
 const loc=(await read('appStoreVersionLocalizations/'+LOC+'?fields%5BappStoreVersionLocalizations%5D=whatsNew')).data;
 ok(loc?.attributes?.whatsNew===NOTES,'RELEASE_NOTES_CHANGED');
 const allSubs=(await all('apps/'+APP+'/reviewSubmissions',{'fields[reviewSubmissions]':'platform,state,submittedDate'},read)).filter(x=>x.attributes.platform==='IOS');
 const prior=allSubs.filter(x=>x.id!==SID);
 ok(prior.length===OLD.length&&prior.every(x=>OLD.includes(x.id)&&x.attributes.state==='COMPLETE'),'OTHER_SUBMISSION_CHANGED');
 const active=allSubs.filter(x=>x.id===SID);
 ok(active.length===1&&exact(active[0])&&active[0].attributes.state==='READY_FOR_REVIEW'&&!active[0].attributes.submittedDate,'EXACT_UNSUBMITTED_DRAFT_REQUIRED');
 let items=await readItems(read);
 if(items.length===0){
  report('Exact existing 19041 draft still empty; one item-only retry.');
  const payload={data:{type:'reviewSubmissionItems',relationships:{reviewSubmission:rel('reviewSubmissions',SID),appStoreVersion:rel('appStoreVersions',VERSION)}}};
  const item=await (add??((p,b)=>get(p,'POST',b)))('reviewSubmissionItems',payload);
  ok(item?.data?.type==='reviewSubmissionItems','ITEM_RESPONSE_UNVERIFIED');
  items=await readItems(read);
 }
 checkReviewItems(items);
 checkVersionRows(await readVersions(read),{attached:true,states:['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW']});
 report('Verified exactly one App Store version item, no IAP; submitting previously approved draft.');
 await get('reviewSubmissions/'+SID,'PATCH',{data:{type:'reviewSubmissions',id:SID,attributes:{submitted:true}}});
 for(let i=0;i<6;i++){
  const sub=(await read('reviewSubmissions/'+SID+'?fields%5BreviewSubmissions%5D=platform%2Cstate')).data;
  if(exact(sub)&&['WAITING_FOR_REVIEW','IN_REVIEW'].includes(sub.attributes.state)){
   checkVersionRows(await readVersions(read),{attached:true,states:['WAITING_FOR_REVIEW','IN_REVIEW']});
   checkReviewItems(await readItems(read));
   return {submissionId:SID,reviewState:sub.attributes.state,build:'19041',version:'1.0.12',manualRelease:true,publicRelease:false};
  }
  if(i<5)await new Promise(r=>setTimeout(r,3000));
 }
 throw Error('SUBMISSION_SENT_BUT_STATUS_UNVERIFIED');
}
export function errorInfo(payload){
 const clean=x=>typeof x==='string'&&/^[A-Za-z0-9_.:/\[\]-]{1,160}$/.test(x)?x:null;
 return (payload?.errors??[]).map(e=>({code:clean(e.code),sourcePointer:clean(e.source?.pointer),detailIndicators:['privacy','age rating','content rights','export compliance','encryption','screenshot','localization','app review information','build','version','agreement','account','metadata','submission','already','required','missing','invalid','unavailable','review'].filter(k=>String(e.detail??'').toLowerCase().includes(k)),associatedKeys:Object.keys(e.meta?.associatedErrors??{}).map(clean).filter(Boolean),associatedCodes:Object.values(e.meta?.associatedErrors??{}).flat().map(v=>clean(v?.code)).filter(Boolean)}));
}
async function addWithDiagnostic(path,body){
 const response=await fetch('https://api.appstoreconnect.apple.com/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 const data=await response.json();
 if(!response.ok){console.log(JSON.stringify({itemRetryHTTP:response.status,errors:errorInfo(data)}));throw Error('APPLE_ITEM_REJECTED');}
 return data;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await resume({add:addWithDiagnostic})));}
 catch(e){const m=String(e?.message??'');console.error(/^[A-Z_]+$/.test(m)?m:/HTTP \d+$/.test(m)?'Apple API '+m.match(/HTTP \d+$/)[0]:'Resume stopped; inspect exact partial state.');process.exitCode=1;}
}
