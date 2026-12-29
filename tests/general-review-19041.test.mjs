import test from 'node:test';import assert from 'node:assert/strict';
import {submit,mode,checkVersionRows,checkReviewItems,BRANCH,APP,VERSION,BUILD,LOC,NOTES} from '../scripts/submit-general-19041.mjs';
const BASE=[["ad159757-29ff-4e8d-8d7e-cce53e4ab776","1.0.12","PREPARE_FOR_SUBMISSION","MANUAL",null],["894e663d-8b04-47f8-97fe-ca0e46570807","1.0.11","READY_FOR_DISTRIBUTION","MANUAL","ea1823ab-9c0a-4507-907c-6d34cfe85338"],["05c58436-2df0-4226-8d58-5d98528032f5","1.0.9","READY_FOR_DISTRIBUTION","MANUAL","97c061b9-5938-4b9c-8ca3-65e6270d281c"],["c550c1e6-7eaa-4924-8f3c-f4f4d5b2fa01","1.0.8","READY_FOR_DISTRIBUTION","AFTER_APPROVAL","ac23d0ff-70e5-4cb0-9a9f-bd90a6958646"],["cf4c3af2-37cd-4221-905b-d7cb7a637271","1.0.6","READY_FOR_DISTRIBUTION","MANUAL","a75ad00d-f064-4c1d-a48d-9fcce49a1420"],["2d85ce5d-d441-4303-b3c2-91f6b58060e1","1.0.5","READY_FOR_DISTRIBUTION","MANUAL","926f8bde-5dda-4cc2-91a6-2fcccf4d49e9"],["88963e15-016b-4d4e-872b-bc82a1cb02df","1.0.4","READY_FOR_DISTRIBUTION","MANUAL","5c40fa95-a328-4106-9a36-b494001d00f3"],["ee531c7c-0199-46bc-beff-0fe15786e06c","1.0.3","READY_FOR_DISTRIBUTION","MANUAL","42197dde-edab-4505-8818-ad5b63a5bea8"],["d8de52d6-fc01-491c-9814-1c3de179a8cc","1.0.2","READY_FOR_DISTRIBUTION","MANUAL","a83940d1-882e-42e4-b9b7-b07fea7b7353"],["688f2178-178f-4537-af4b-46b31b17df0c","1.0.1","READY_FOR_DISTRIBUTION","MANUAL","dc50166d-f48c-412a-9015-f9a852b23157"],["31f77498-47de-4b04-b6a6-14029ee981f2","1.0","READY_FOR_DISTRIBUTION","MANUAL","88de9a3b-7940-4a54-b3f4-2931ab1be238"]];
const SUBS=["08099335-248f-46b3-a198-d7a65d289853","2293bf30-cce3-4610-8553-a373485c8778","3ae31f97-d4af-4b6f-a338-c8bb11d9404f","3fd00b7c-a2b5-43e3-997a-9844e4ad159c","5f2db998-b373-4a2d-b2d4-8d036caf7309","8256bd7d-cdfa-44bc-b270-2467738e878d","a05bab72-e269-45c0-810c-280679e1ddaf","ab412324-6723-4fd9-8f6f-5a7cd92acd69","c013c60b-0b09-4168-8b13-9c968732d3fd","e6a806a1-dee4-4ce5-bb15-aecb21ef2ac0"];
const sha='a'.repeat(40),env={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/'+BRANCH,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GENERAL_REVIEW_APPROVED:'true',GITHUB_SHA:sha,GENERAL_REVIEW_GUARD_SHA:sha};
const item={id:'new-item',type:'reviewSubmissionItems',relationships:{appStoreVersion:{data:{type:'appStoreVersions',id:VERSION}}}};
test('review submit mode is exact manual only, not release or rerun',()=>{assert.equal(mode(env),true);for(const [k,v] of Object.entries({GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'2',GENERAL_REVIEW_APPROVED:'false',GENERAL_REVIEW_GUARD_SHA:'b'.repeat(40),GITHUB_REF:'refs/heads/main'}))assert.equal(mode({...env,[k]:v}),false);});
test('review submit gate rejects non-manual, wrong build, changes to prior version or non-single item',()=>{checkVersionRows(BASE);for(const changed of [BASE.map((x,i)=>i===0?[...x.slice(0,3),'AFTER_APPROVAL',null]:x),BASE.map((x,i)=>i===1?[...x.slice(0,4),'unknown']:x),BASE.map((x,i)=>i===0?[...x.slice(0,4),'wrong']:x)])assert.throws(()=>checkVersionRows(changed));checkReviewItems([item]);assert.throws(()=>checkReviewItems([item,{id:'iap'}]));});
function fixture(extra=false){
 let state='PREPARE_FOR_SUBMISSION',attached=null,notes='old',draft=false,items=false,submitted=false;const writes=[];
 const get=async(path,method='GET',body)=>{
 const [p,q]=path.split('?'),wrap=data=>({data}),a=body?.data;
 if(method!=='GET'){
 writes.push([method,p]);
 if(p==='appStoreVersionLocalizations/'+LOC&&method==='PATCH'){assert.equal(a.attributes.whatsNew,NOTES);notes=NOTES;return wrap({});}
 if(p==='appStoreVersions/'+VERSION+'/relationships/build'&&method==='PATCH'){assert.deepEqual(a,{type:'builds',id:BUILD});attached=BUILD;return wrap(a);}
 if(p==='reviewSubmissions'&&method==='POST'){assert.equal(a.relationships.app.data.id,APP);draft=true;return wrap({id:'new-sub',type:'reviewSubmissions'});}
 if(p==='reviewSubmissionItems'&&method==='POST'){assert.equal(a.relationships.appStoreVersion.data.id,VERSION);assert.equal(a.relationships.reviewSubmission.data.id,'new-sub');items=true;state='READY_FOR_REVIEW';return wrap(item);}
 if(p==='reviewSubmissions/new-sub'&&method==='PATCH'){assert.deepEqual(a.attributes,{submitted:true});assert.ok(items&&!extra);submitted=true;state='WAITING_FOR_REVIEW';return wrap({});}
 throw Error('unexpected write '+p);
 }
 if(p==='apps/'+APP+'/appStoreVersions')return wrap(BASE.map(([id,version,st,releaseType])=>({id,attributes:{versionString:version,platform:'IOS',appVersionState:id===VERSION?state:st,releaseType}})));
 if(p.startsWith('appStoreVersions/')&&p.endsWith('/relationships/build')){const id=p.split('/')[1],b=id===VERSION?attached:BASE.find(x=>x[0]===id)[4];return wrap(b?{id:b,type:'builds'}:null);}
 if(p==='apps/'+APP+'/reviewSubmissions')return wrap(SUBS.map(id=>({id,attributes:{platform:'IOS',state:'COMPLETE'}})));
 if(p==='appStoreVersions/'+VERSION+'/appStoreVersionLocalizations')return wrap([{id:LOC,attributes:{locale:'ja',description:'desc',keywords:'keys',supportUrl:'https://example.test',whatsNew:notes}}]);
 if(p==='appStoreVersionLocalizations/'+LOC+'/appScreenshotSets')return wrap([['APP_IPHONE_61',5],['APP_IPHONE_65',1],['APP_IPAD_PRO_3GEN_129',1]].map(([type,n])=>({id:'set'+n+type,attributes:{screenshotDisplayType:type}})));
 if(p.startsWith('appScreenshotSets/'))return wrap(Array.from({length:Number(p.split('/')[1][3])},(_,i)=>({id:'s'+i,attributes:{assetDeliveryState:{state:'COMPLETE'}}})));
 if(p==='appStoreVersions/'+VERSION+'/appStoreReviewDetail')return wrap({id:'8ffb0987-d35e-4c53-a9ce-34e562b3e5d2',attributes:{contactFirstName:'x',contactLastName:'x',contactEmail:'x',contactPhone:'x',demoAccountName:'x',demoAccountPassword:'x',demoAccountRequired:true}});
 if(p==='appStoreVersionLocalizations/'+LOC)return wrap({attributes:{whatsNew:notes}});
 if(p==='reviewSubmissions/new-sub/items')return wrap(items?(extra?[item,{id:'unapproved'}]:[item]):[]);
 if(p==='reviewSubmissions/new-sub')return wrap({id:'new-sub',attributes:{state:submitted?'WAITING_FOR_REVIEW':'READY_FOR_REVIEW',platform:'IOS'}});
 throw Error('unexpected read '+p);
 };
 return {get,writes};
}
test('mock exact upload to review, verifies manual and no unrelated writes; extra review item stops before submission',async()=>{const f=fixture(),out=await submit({get:f.get,env,verifyUpload:async()=>{},report:()=>{}});assert.equal(out.manualRelease,true);assert.equal(out.reviewState,'WAITING_FOR_REVIEW');assert.equal(f.writes.length,5);const bad=fixture(true);await assert.rejects(submit({get:bad.get,env,verifyUpload:async()=>{},report:()=>{}}),/EXACT_SINGLE_REVIEW_ITEM_REQUIRED/);assert.equal(bad.writes.length,4);});
