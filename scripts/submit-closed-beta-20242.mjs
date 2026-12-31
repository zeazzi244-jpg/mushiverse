// Narrow author-approved 20242 beta submission; no tester invitations, no App Store writes.
import {createHash} from 'node:crypto';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const APP='6826061606',BUILD='e2aa7f16-bde3-49e4-b3cf-c7d73bda0656',N='20242',VER='1.0.14';
const OLDGROUP='cb853442-17aa-45f3-82a7-cf927b7d9fd8',OLDBUILD='03885c47-8d45-4c3b-9b89-88181fb18d9c';
const GROUP='MUSHIVERSE Online Pilot 20242', BRANCH='refs/heads/dev/rikuto2-beta-review-20242-20261231';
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
async function audit(){
 const apps=await list('apps',{'filter[bundleId]':'com.rikuto.mushiverse',...fields('apps','bundleId')});
 ok(apps.length===1&&apps[0].id===APP&&apps[0].attributes.bundleId==='com.rikuto.mushiverse','APP_MISMATCH');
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
 const rows=[];let newGroup=null,oldCount=0,ownerMemberships=0,priorCount=0;
 for(const g of groups){
   const a=g.attributes, ids=await getGroupBuilds(g.id), testers=await groupTesters(g.id);
   ok(typeof a.isInternalGroup==='boolean'&&[false,null,undefined].includes(a.publicLinkEnabled)&&[null,undefined,''].includes(a.publicLink),'UNSAFE_PUBLIC_GROUP');
   if(a.name===GROUP){
     ok(newGroup===null&&a.isInternalGroup===false&&[false,null].includes(a.hasAccessToAllBuilds)&&a.publicLinkEnabled===false&&testers.length===0&&ids.length<=1&&ids.every(x=>x===BUILD),'NEW_GROUP_MISMATCH');
     newGroup={id:g.id,assigned:ids.includes(BUILD)};continue;
   }
   if(g.id===PRIOR_GROUP){
     ok(a.name==='MUSHIVERSE Online Pilot 19641'&&a.isInternalGroup===false&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&testers.length===0&&ids.length===1&&ids[0]===PRIOR_PILOT,'PRIOR_GROUP_CHANGED');priorCount++;continue;
   }
   if(a.isInternalGroup){
     ok(testers.length===1&&em(testers[0].attributes.email)===holder&&typeof a.hasAccessToAllBuilds==='boolean','OWNER_GROUP_CHANGED');
     if(ids.includes(BUILD)){ok(a.hasAccessToAllBuilds===true,'OWNER_GROUP_ACCESS_MISMATCH');ownerMemberships++}
   }else{
     ok(g.id===OLDGROUP&&a.name==='MUSHIVERSE Online Pilot 18241'&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&testers.length===2&&ids.length===1&&ids[0]===OLDBUILD,'OLD_GROUP_CHANGED');oldCount++;
   }
   rows.push([g.id,a.name,a.isInternalGroup,a.hasAccessToAllBuilds,a.publicLinkEnabled??null,ids.filter(x=>!EXCLUDED_OWNER_BUILDS.has(x)),testers.map(t=>[t.id,hashEmail(t.attributes?.email),t.attributes?.inviteType??null]).sort()]);
 }
 ok(oldCount===1&&priorCount===1&&ownerMemberships===1&&sha(rows.sort((a,b)=>a[0].localeCompare(b[0])))===GROUPHASH,'PROTECTED_GROUPS_CHANGED');
 for(const id of [BUILD,OLDBUILD,PRIOR_PILOT,GENERAL19841,GENERAL20241])ok((await list('builds/'+id+'/relationships/individualTesters')).length===0,'INDIVIDUAL_ASSIGNMENT');
 ok((await data('builds/'+OLDBUILD+'/buildBetaDetail')).attributes.autoNotifyEnabled===false,'OLD_NOTIFY_CHANGED');
 ok((await data('builds/'+PRIOR_PILOT+'/buildBetaDetail')).attributes.autoNotifyEnabled===false,'PRIOR_NOTIFY_CHANGED');
 const priorSub=await data('builds/'+PRIOR_PILOT+'/relationships/betaAppReviewSubmission');
 ok(priorSub?.type==='betaAppReviewSubmissions'&&(await data('betaAppReviewSubmissions/'+priorSub.id)).attributes.betaReviewState==='APPROVED','PRIOR_REVIEW_CHANGED');
 const versions=await list('apps/'+APP+'/appStoreVersions',fields('appStoreVersions','versionString','platform','appStoreState','appVersionState','releaseType'));
 const vrows=[];let live=0,gen13=0,gen14=0;
 for(const v of versions.filter(x=>x.attributes.platform==='IOS')){
  const a=v.attributes,link=await data('appStoreVersions/'+v.id+'/relationships/build');
  ok(link?.id!==BUILD&&link?.id!==OLDBUILD&&link?.id!==PRIOR_PILOT,'UNAUTHORIZED_APP_STORE_ASSOCIATION');
  if(a.versionString==='1.0.13'){ok(v.id==='0bc0ef11-5d80-4944-88b8-503794be553e'&&a.releaseType==='MANUAL'&&link?.id===GENERAL19841&&['READY_FOR_DISTRIBUTION','REPLACED_WITH_NEW_VERSION'].includes(a.appVersionState??a.appStoreState),'GENERAL_13_CHANGED');gen13++;continue;}
  if(a.versionString==='1.0.14'){ok(v.id==='68c54414-a7ee-4a36-aec5-d5925aa8df78'&&a.releaseType==='MANUAL'&&link?.id===GENERAL20241&&['WAITING_FOR_REVIEW','IN_REVIEW','PENDING_DEVELOPER_RELEASE','PROCESSING_FOR_APP_STORE','READY_FOR_DISTRIBUTION'].includes(a.appVersionState??a.appStoreState),'GENERAL_14_CHANGED');gen14++;continue;}
  if(v.id==='ad159757-29ff-4e8d-8d7e-cce53e4ab776'){
    ok(a.versionString==='1.0.12'&&a.releaseType==='MANUAL'&&(a.appVersionState??a.appStoreState)==='READY_FOR_DISTRIBUTION'&&link?.id==='6ba8b716-93a0-42a6-bac2-5510e9f50866','LIVE_VERSION_CHANGED');live++;
  }
  vrows.push([v.id,a.versionString,a.appVersionState??a.appStoreState,a.releaseType??null,link?.id??null]);
 }
 ok(live===1&&gen13===1&&gen14===1&&sha(vrows.sort((a,b)=>a[0].localeCompare(b[0])))===VERSIONHASH,'APP_STORE_BASELINE_CHANGED');
 const appLoc=await list('apps/'+APP+'/betaAppLocalizations',fields('betaAppLocalizations','locale','description','feedbackEmail'));
 ok(appLoc.length===2&&appLoc.every(x=>present(x.attributes.description)&&present(x.attributes.feedbackEmail)&&Object.hasOwn(expected,x.attributes.locale))&&new Set(appLoc.map(x=>x.attributes.locale)).size===2,'APP_LOCALIZATIONS_INCOMPLETE');
 const contact=await data('apps/'+APP+'/betaAppReviewDetail?fields%5BbetaAppReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactPhone%2CcontactEmail%2CdemoAccountRequired%2CdemoAccountName');
 ok(['contactFirstName','contactLastName','contactPhone','contactEmail'].every(k=>present(contact.attributes[k]))&&contact.attributes.demoAccountRequired===true&&present(contact.attributes.demoAccountName),'REVIEW_CONTACT_INCOMPLETE');
 const loc=await list('builds/'+BUILD+'/betaBuildLocalizations',fields('betaBuildLocalizations','locale','whatsNew'));
 ok(loc.every(x=>Object.hasOwn(expected,x.attributes.locale))&&new Set(loc.map(x=>x.attributes.locale)).size===loc.length,'UNKNOWN_BUILD_LOCALE');
 return {details,sub,review,newGroup,loc};
}
function report(s,stage,writes){console.log(JSON.stringify({stage,build:N,review:s.review,external:s.details.attributes.externalBuildState,autoNotify:s.details.attributes.autoNotifyEnabled,newGroupId:s.newGroup?.id??null,assigned:s.newGroup?.assigned??false,externalTesterCount:0,publicLink:false,ownerOnly:true,oldGroupUnchanged:true,appStoreUnchanged:true,locales:s.loc.map(x=>x.attributes.locale).sort(),writes}));}
let writes=0;
async function main(){
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF===BRANCH&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.BETA_UPLOAD_PROOF==='true','WORKFLOW_GUARD');
 let s=await audit();report(s,'preflight',writes);
 if(process.env.GITHUB_RUN_ATTEMPT!=='1'){report(s,'read-only-status',writes);return;}
 ok(s.sub===null&&s.newGroup===null,'EXISTING_SUBMISSION_OR_GROUP_NO_WRITE');
 // Only these exact, scoped Apple writes are possible; no retries.
 if(s.details.attributes.autoNotifyEnabled===true){
  await apple('buildBetaDetails/'+s.details.id,'PATCH',{data:{type:'buildBetaDetails',id:s.details.id,attributes:{autoNotifyEnabled:false}}});writes++;
 }
 for(const [locale,whatsNew] of Object.entries(expected)){
  const existing=s.loc.find(x=>x.attributes.locale===locale);
  if(!existing){await apple('betaBuildLocalizations','POST',{data:{type:'betaBuildLocalizations',attributes:{locale,whatsNew},relationships:{build:{data:{type:'builds',id:BUILD}}}}});writes++}
  else if(existing.attributes.whatsNew!==whatsNew){await apple('betaBuildLocalizations/'+existing.id,'PATCH',{data:{type:'betaBuildLocalizations',id:existing.id,attributes:{whatsNew}}});writes++}
 }
 const created=await apple('betaGroups','POST',{data:{type:'betaGroups',attributes:{name:GROUP,isInternalGroup:false,publicLinkEnabled:false},relationships:{app:{data:{type:'apps',id:APP}}}}});writes++;
 s=await audit();report(s,'group-created',writes);
 ok(s.newGroup?.id===created.data?.id&&s.newGroup.assigned===false&&s.details.attributes.autoNotifyEnabled===false&&s.loc.length===2&&s.loc.every(x=>x.attributes.whatsNew===expected[x.attributes.locale]),'GROUP_SETUP_NOT_VERIFIED');
 await apple('betaGroups/'+s.newGroup.id+'/relationships/builds','POST',{data:[{type:'builds',id:BUILD}]});writes++;
 s=await audit();report(s,'group-build-linked',writes);
 ok(s.newGroup?.assigned===true&&s.details.attributes.autoNotifyEnabled===false&&s.loc.length===2&&s.loc.every(x=>x.attributes.whatsNew===expected[x.attributes.locale]),'SUBMISSION_PREFLIGHT_FAILED');
 // Apple may already have produced a submission when the build was associated.
 if(s.sub===null){await apple('betaAppReviewSubmissions','POST',{data:{type:'betaAppReviewSubmissions',relationships:{build:{data:{type:'builds',id:BUILD}}}}});writes++}
 // No retries of a write when the result is ambiguous.
 for(let i=0;i<4;i++){
   if(i)await new Promise(r=>setTimeout(r,5000));
   s=await audit();
   if(s.sub){ok(s.newGroup?.assigned===true&&s.details.attributes.autoNotifyEnabled===false,'POST_SUBMIT_AUDIENCE_CHANGED');report(s,'submitted-verified',writes);return;}
 }
 throw Error('SUBMISSION_RELATION_NOT_YET_VISIBLE');
}
main().catch(e=>{const msg=String(e?.message??'');console.error('20242 beta step blocked: '+(/^[A-Z_]+$/.test(msg)?msg:msg.match(/HTTP \d{3}$/)?.[0]??'UNKNOWN')+'; successful writes='+writes+'; do not retry blindly');process.exitCode=1});
