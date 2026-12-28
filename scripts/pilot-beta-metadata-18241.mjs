// Exact 18241 metadata/empty group preparation. NO executable write CLI.
// Only dependency-injected writer for mocks or separately authorized future execution.
// Never reads/transfers demo login/password, never submits beta review, invites or releases.
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {auditBetaReview,APP,BUILD,BUILD_ID,GROUP} from './check-pilot-beta-review-18241.mjs';
import {fileURLToPath} from 'node:url';
export const BRANCH='dev/rikuto2-review-beta-metadata-guard-18241-20261229';
export const LOCALES=Object.freeze({
 ja:{description:'架空の昆虫カード400種類を集め、1枚編成の2Dじゃんけんバトルで遊ぶMUSHIVERSEの限定テスト版です。CPUバトル、カード図鑑、ガチャ演出、ストーリーと初回チュートリアルを確認します。通信対戦は許可された少数アカウントに限る準備段階であり、現在は無効です。一般公開や本番資産・課金内容の変更は行いません。',
 what:'ゲストでCPUお試し対戦、3つの手の選択、HPとカード表示、ガチャ確率表示、図鑑をご確認ください。ゲストのお試し対戦は報酬なしです。初回チュートリアル、カード取得やアカウント資産はログイン機能を使用します。オンライン対戦は無効のため通信対戦実動作は今回の対象外です。購入や既存資産操作は不要です。'},
 'en-US':{description:'MUSHIVERSE is a collectible game featuring 400 fictional insect cards, with one-card 2D rock-paper-scissors battles. This limited beta focuses on CPU battles, card browsing, gacha presentation, story and onboarding. The restricted online battle pilot is currently disabled. This is not a public release and no production asset or billing changes are required.',
 what:'Try a guest CPU practice battle, the three hand choices, HP and card displays, the gacha probability disclosure, and the card catalogue. Guest practice matches do not grant rewards. Onboarding, actual card acquisition and account assets require sign-in. The online pilot is OFF; live online battles are outside the present review scope. Purchases and changes to existing assets are not required.'}
});
const ok=(v,m)=>{if(!v)throw Error(m)},id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]+$/.test(x),present=x=>typeof x==='string'&&x.trim().length>0;
const CONTACT=['contactFirstName','contactLastName','contactPhone','contactEmail'];
const fields=CONTACT.join('%2C');
const link=(type,id)=>({data:{type,id}});
const body=(type,attributes,relationships={},resourceId)=>({data:{type,...(resourceId?{id:resourceId}:{}),attributes,...(Object.keys(relationships).length?{relationships}:{})}});
async function exactContacts(read){
 const b=await all('builds',{'filter[app]':APP,'filter[version]':'16841','fields[builds]':'version'},read);
 ok(b.length===1&&b[0].attributes?.version==='16841','OLD_BUILD_UNVERIFIED');
 const versions=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform'},read);
 const matches=[];
 for(const v of versions.filter(x=>x.attributes?.platform==='IOS')){
  if((await read('appStoreVersions/'+v.id+'/relationships/build')).data?.id===b[0].id)matches.push(v);
 }
 ok(matches.length===1&&matches[0].attributes.versionString==='1.0.11','OLD_VERSION_UNVERIFIED');
 const a=(await read('appStoreVersions/'+matches[0].id+'/appStoreReviewDetail?fields%5BappStoreReviewDetails%5D='+fields)).data?.attributes;
 ok(CONTACT.every(k=>present(a?.[k])),'OLD_CONTACT_MISSING');
 return Object.fromEntries(CONTACT.map(k=>[k,a[k]]));
}
async function readResources(read){
 const review=(await read('apps/'+APP+'/betaAppReviewDetail?fields%5BbetaAppReviewDetails%5D='+fields+'%2CdemoAccountRequired')).data;
 const detail=(await read('builds/'+BUILD_ID+'/buildBetaDetail?fields%5BbuildBetaDetails%5D=autoNotifyEnabled%2CexternalBuildState')).data;
 ok(id(review?.id)&&id(detail?.id)&&detail.attributes?.externalBuildState==='READY_FOR_BETA_SUBMISSION','BETA_RESOURCE_MISMATCH');
 const existingContact=review.attributes??{};
 const contactsPresent=CONTACT.filter(k=>present(existingContact[k])).length;
 ok(contactsPresent===0||contactsPresent===CONTACT.length,'PARTIAL_CONTACT_STOP');
 return {reviewId:review.id,detailId:detail.id,contactsPresent,autoNotify:detail.attributes.autoNotifyEnabled};
}
function safeBefore(a,baseline){
 ok(a?.uploadVerified===true&&a.build===BUILD&&a.buildIdMatches&&a.reviewState==='READY_FOR_BETA_SUBMISSION'&&!a.alreadySubmitted&&
  a.ownerOnlyInternal&&a.noIndividualAssignments&&a.noCandidateAppStoreAttachment&&a.exportComplianceKnown&&a.externalTesterCount===0&&
  a.protectedFingerprint===baseline,'PROTECTED_OR_BUILD_STATE_CHANGED');
}
export async function preflightBetaMetadata({get=apple,uploadVerified=false,baseline}={}){
 const read=p=>get(p,'GET');
 const a=await auditBetaReview({get,uploadVerified});
 safeBefore(a,baseline);
 const r=await readResources(read),contact=await exactContacts(read);
 return {audit:a,resources:r,contactComplete:CONTACT.every(k=>present(contact[k]))};
}
// A future supervised execution may call this only after independent review.
// Never accepts arbitrary paths, resource IDs, payloads or tester data.
export async function prepareBetaMetadata({approved=false,contactReuseApproved=false,dedicatedAccountExistsVerified=false,uploadVerified=false,baseline,request}={}){
 ok(approved===true&&contactReuseApproved===true&&dedicatedAccountExistsVerified===true&&uploadVerified===true&&typeof baseline==='string'&&typeof request==='function','PREPARATION_NOT_AUTHORIZED');
 const read=p=>request(p,'GET');
 const initial=await auditBetaReview({get:request,uploadVerified});
 safeBefore(initial,baseline);
 // Do not overwrite any previously existing beta localization/group or contact.
 ok(initial.externalGroupCount===0&&initial.appLocalizationCount===0&&initial.buildLocalizationCount===0&&!initial.contactComplete,'PARTIAL_OR_EXISTING_BETA_STATE_STOP');
 const resources=await readResources(read);
 ok(resources.contactsPresent===0&&resources.autoNotify===true,'UNEXPECTED_INITIAL_BETA_STATE');
 const contact=await exactContacts(read);
 const protect=async()=>{const a=await auditBetaReview({get:request,uploadVerified});safeBefore(a,baseline);return a};
 // Explicitly scoped and sequential; on ambiguity/error stop, never retry a partial write.
 await request('betaAppReviewDetails/'+resources.reviewId,'PATCH',body('betaAppReviewDetails',contact,{},resources.reviewId));
 let a=await protect();ok(a.contactComplete,'CONTACT_NOT_CONFIRMED');
 for(const [locale,x] of Object.entries(LOCALES)){
  await request('betaAppLocalizations','POST',body('betaAppLocalizations',{locale,description:x.description,feedbackEmail:contact.contactEmail},{app:link('apps',APP)}));
  a=await protect();
 }
 ok(a.localizationsComplete&&a.appLocalizationCount===2,'APP_LOCALIZATION_NOT_CONFIRMED');
 for(const [locale,x] of Object.entries(LOCALES)){
  await request('betaBuildLocalizations','POST',body('betaBuildLocalizations',{locale,whatsNew:x.what},{build:link('builds',BUILD_ID)}));
  a=await protect();
 }
 ok(a.whatToTestComplete&&a.buildLocalizationCount===2,'BUILD_LOCALIZATION_NOT_CONFIRMED');
 await request('buildBetaDetails/'+resources.detailId,'PATCH',body('buildBetaDetails',{autoNotifyEnabled:false},{},resources.detailId));
 a=await protect();ok(a.autoNotify===false,'AUTO_NOTIFY_NOT_DISABLED');
 const created=await request('betaGroups','POST',body('betaGroups',{name:GROUP,isInternalGroup:false,hasAccessToAllBuilds:false,publicLinkEnabled:false},{app:link('apps',APP)}));
 const groupId=created?.data?.id;
 ok(id(groupId)&&created?.data?.attributes?.name===GROUP&&created.data.attributes.isInternalGroup===false,'NEW_GROUP_NOT_VERIFIED');
 a=await protect();ok(a.externalGroupCount===1&&!a.exactClosedGroup&&a.externalTesterCount===0,'EMPTY_GROUP_NOT_CONFIRMED');
 const groups=await all('apps/'+APP+'/betaGroups',{'fields[betaGroups]':'name,isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled,publicLink'},read);
 ok(groups.filter(g=>g.id===groupId&&g.attributes?.name===GROUP&&g.attributes?.isInternalGroup===false&&g.attributes?.publicLinkEnabled===false&&g.attributes?.hasAccessToAllBuilds===false).length===1,'NEW_GROUP_ID_NOT_CONFIRMED');
 await request('betaGroups/'+groupId+'/relationships/builds','POST',{data:[{type:'builds',id:BUILD_ID}]});
 a=await protect();ok(a.exactClosedGroup&&a.externalGroupCount===1&&a.externalTesterCount===0&&!a.autoNotify&&!a.alreadySubmitted,'FINAL_EMPTY_GROUP_NOT_CONFIRMED');
 return {prepared:true,build:BUILD,dedicatedLoginVerified:false,contactComplete:a.contactComplete,appLocalizationCount:a.appLocalizationCount,buildLocalizationCount:a.buildLocalizationCount,autoNotify:false,externalGroupClosed:true,externalTesterCount:0,protectedFingerprint:a.protectedFingerprint,reviewSubmitted:false};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/'+BRANCH&&process.env.GITHUB_EVENT_NAME==='push','AUDIT_BRANCH_ONLY');
  const result=await preflightBetaMetadata({uploadVerified:process.env.PILOT_UPLOAD_VERIFIED==='true',baseline:process.env.PILOT_APPLE_BASELINE});
  console.log(JSON.stringify({build:BUILD,contactSourceComplete:result.contactComplete,betaContactsPresent:result.resources.contactsPresent,betaResourceExists:true,buildBetaResourceExists:true,appLocaleCount:result.audit.appLocalizationCount,buildLocaleCount:result.audit.buildLocalizationCount,autoNotify:result.audit.autoNotify,externalGroupCount:result.audit.externalGroupCount,protectedFingerprint:result.audit.protectedFingerprint,writePerformed:false}));
 }catch(e){console.error(/^[A-Z_]+$/.test(String(e?.message))?e.message:'PREFLIGHT_BLOCKED');process.exitCode=1}
}
