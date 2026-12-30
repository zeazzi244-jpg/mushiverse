// One-time exact 1.0.13/19841 general App Review, owner approved. No release endpoint.
import {createHash} from 'node:crypto';
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const APP='6826061606',OLD_VERSION='ad159757-29ff-4e8d-8d7e-cce53e4ab776',OLD_STORE_BUILD='6ba8b716-93a0-42a6-bac2-5510e9f50866',OWNER_BUILD='482a7de7-19b1-4f46-bf19-51a656293de4',PILOT='0bc3e730-232d-4cc7-b593-c5b30fc25ef0',OLD_PILOT='03885c47-8d45-4c3b-9b89-88181fb18d9c',PILOT_GROUP='2501575e-7505-4628-8d8d-36d0eec2a48e',OLD_GROUP='cb853442-17aa-45f3-82a7-cf927b7d9fd8';
const NOTES='・バトル時のカードのレア度表示を修正し、ダブりによる強化バランスを調整しました。\n・バトルの演出と効果音、画面表示を改善しました。\n・初回プレイ時の案内を分かりやすくしました。\n・その他、動作の安定性を向上しました。';
const VERSION_HASH='d191446777317b20b594d03c8c37dc0601c2fbedd0a549a213f64df95e945d1f',GROUP_HASH='32fc3dfbb5e311cd1dea0c6173d43e7d9943fc7360999dedddb4722b56ae758f';
const ok=(v,m)=>{if(!v)throw Error(m)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const addr=s=>typeof s==='string'&&s.includes('@')?s.trim().toLowerCase():null;
const rel=(type,id)=>({data:{type,id}});
const f=(type,...cols)=>({['fields['+type+']']:cols.join(',')});
const read=p=>apple(p,'GET'),data=async p=>(await read(p)).data,list=(p,q={})=>all(p,q,read);
const present=s=>typeof s==='string'&&s.trim().length>0;
const idOk=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]+$/.test(s);
const state=a=>a.appVersionState??a.appStoreState;
const stable=x=>JSON.stringify(x.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
async function versions(target=null,build=null,states=[]){
 const rows=await list('apps/'+APP+'/appStoreVersions',f('appStoreVersions','versionString','platform','appStoreState','appVersionState','releaseType'));
 const old=[];let live=0,found=0;
 for(const v of rows.filter(x=>x.attributes.platform==='IOS')){
  const a=v.attributes,l=await data('appStoreVersions/'+v.id+'/relationships/build');
  ok(l===null||(l.type==='builds'&&idOk(l.id)),'Build relation unverifiable');
  if(a.versionString==='1.0.13'){ok(target&&v.id===target&&a.releaseType==='MANUAL'&&states.includes(state(a))&&(l?.id??null)===build,'Unexpected target draft state');found++;continue;}
  ok(![build,OWNER_BUILD,PILOT,OLD_PILOT].filter(Boolean).includes(l?.id),'Protected build attached elsewhere');
  if(v.id===OLD_VERSION){ok(a.versionString==='1.0.12'&&a.releaseType==='MANUAL'&&state(a)==='READY_FOR_DISTRIBUTION'&&l?.id===OLD_STORE_BUILD,'Current general version changed');live++;}
  old.push([v.id,a.versionString,state(a),a.releaseType??null,l?.id??null]);
 }
 ok(live===1&&found===(target?1:0)&&hash(old.sort((a,b)=>a[0].localeCompare(b[0])))===VERSION_HASH,'Existing versions changed');
}
async function verifyBuild(){
 const apps=await list('apps',{'filter[bundleId]':'com.rikuto.mushiverse',...f('apps','bundleId')});ok(apps.length===1&&apps[0].id===APP,'App mismatch');
 const builds=await list('builds',{'filter[app]':APP,'filter[version]':'19841',...f('builds','version','processingState','buildAudienceType','expired')});
 ok(builds.length===1&&builds[0].attributes.version==='19841'&&builds[0].attributes.processingState==='VALID'&&builds[0].attributes.buildAudienceType==='APP_STORE_ELIGIBLE'&&builds[0].attributes.expired===false,'19841 is not valid eligible');
 const id=builds[0].id;ok(id==='650b439c-ed13-4fc7-86ef-b49bad7fc974'&&![PILOT,OLD_PILOT,OWNER_BUILD,OLD_STORE_BUILD].includes(id),'Build identity invalid');
 const pre=await data('builds/'+id+'/preReleaseVersion?fields%5BpreReleaseVersions%5D=version%2Cplatform');ok(pre.attributes.version==='1.0.13'&&pre.attributes.platform==='IOS','Build version mismatch');
 ok((await list('builds/'+id+'/relationships/individualTesters')).length===0&&(await data('builds/'+id+'/relationships/betaAppReviewSubmission'))===null,'Candidate beta assignments not allowed');
 const owners=(await list('users',f('users','username','roles'))).filter(x=>x.attributes.roles?.includes('ACCOUNT_HOLDER'));ok(owners.length===1&&addr(owners[0].attributes.username),'Owner identity missing');
 const owner=addr(owners[0].attributes.username),groups=await list('apps/'+APP+'/betaGroups',f('betaGroups','name','isInternalGroup','hasAccessToAllBuilds','publicLinkEnabled','publicLink'));let internal=0,pilot=0,oldPilot=0;const rows=[];
 for(const g of groups){
  const a=g.attributes;ok([false,null,undefined].includes(a.publicLinkEnabled)&&[null,undefined,''].includes(a.publicLink),'Unexpected public beta link');
  let gb;try{gb=await list('betaGroups/'+g.id+'/builds',f('builds','version'))}catch(e){if(!/HTTP (403|404)$/.test(e.message))throw e;gb=await list('betaGroups/'+g.id+'/relationships/builds')}
  const ids=gb.map(x=>x.id).sort(),testers=await list('betaGroups/'+g.id+'/betaTesters',f('betaTesters','email','inviteType'));
  if(ids.includes(id))ok(a.isInternalGroup===true&&a.hasAccessToAllBuilds===true,'Candidate assigned externally');
  if(g.id===PILOT_GROUP){ok(a.isInternalGroup===false&&a.publicLinkEnabled===false&&[false,null].includes(a.hasAccessToAllBuilds)&&ids.length===1&&ids[0]===PILOT&&testers.length===0,'Protected friend group changed');pilot++;continue;}
  if(a.isInternalGroup===true){ok(a.hasAccessToAllBuilds===true&&ids.includes(PILOT)&&ids.includes(OWNER_BUILD)&&testers.length===1&&addr(testers[0].attributes.email)===owner,'Owner group changed');internal++;}
  else{ok(g.id===OLD_GROUP&&ids.length===1&&ids[0]===OLD_PILOT&&testers.length===2&&a.publicLinkEnabled===false,'Prior external group changed');oldPilot++;}
  rows.push([g.id,a.name,a.isInternalGroup,a.hasAccessToAllBuilds,a.publicLinkEnabled??null,ids.filter(x=>![id,PILOT,OWNER_BUILD].includes(x)),testers.map(t=>[t.id,createHash('sha256').update(addr(t.attributes.email)??'').digest('hex'),t.attributes.inviteType??null]).sort()]);
 }
 ok(internal===1&&pilot===1&&oldPilot===1&&hash(rows.sort((a,b)=>a[0].localeCompare(b[0])))===GROUP_HASH,'Protected beta relationships changed');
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

// Resume only the exact already-created draft. Never create another item.
const VERSION='0bc0ef11-5d80-4944-88b8-503794be553e',SID='bdb526c1-4fc7-4289-8039-b8b6f81633b5',BUILD='650b439c-ed13-4fc7-86ef-b49bad7fc974';
const includeQuery='reviewSubmissions/'+SID+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200';
const submissionQuery='reviewSubmissions/'+SID+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion';
async function exact(){
 const q=await read(includeQuery);
 ok(!q.links?.next&&Array.isArray(q.data)&&q.data.length===1&&q.data[0].type==='reviewSubmissionItems'&&idOk(q.data[0].id)&&q.data[0].relationships?.appStoreVersion?.data?.type==='appStoreVersions'&&q.data[0].relationships.appStoreVersion.data.id===VERSION,'Exact existing single item required');
 ok(q.included?.length===1&&q.included[0].id===VERSION&&q.included[0].type==='appStoreVersions'&&q.included[0].attributes.versionString==='1.0.13'&&q.included[0].attributes.platform==='IOS'&&q.included[0].attributes.releaseType==='MANUAL','Exact included manual version required');
 const s=(await read(submissionQuery)).data,rels=s?.relationships;
 ok(s?.id===SID&&s.attributes.platform==='IOS'&&rels?.appStoreVersionForReview?.data?.type==='appStoreVersions'&&rels.appStoreVersionForReview.data.id===VERSION&&rels.items?.data?.length===1&&rels.items.data[0].id===q.data[0].id,'Exact existing submission required');
 return {item:q.data[0].id,versionState:q.included[0].attributes.appVersionState,submissionState:s.attributes.state};
}
async function main(){
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/dev/rikuto2-general-19841-finalize-20261230'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.EXACT_FINALIZE_PROOF==='true','Finalize proof missing');
 ok(await verifyBuild()===BUILD,'Build identity changed');
 await versions(VERSION,BUILD,['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW','WAITING_FOR_REVIEW','IN_REVIEW']);
 const history=await subs(),prior=history.filter(x=>x.id!==SID),target=history.filter(x=>x.id===SID);
 ok(JSON.stringify(prior.map(x=>x.id).sort())===JSON.stringify(["08099335-248f-46b3-a198-d7a65d289853","1a544437-3792-4e93-a401-0116fe2fb3b3","2293bf30-cce3-4610-8553-a373485c8778","3fd00b7c-a2b5-43e3-997a-9844e4ad159c","5f2db998-b373-4a2d-b2d4-8d036caf7309","8256bd7d-cdfa-44bc-b270-2467738e878d","a05bab72-e269-45c0-810c-280679e1ddaf","ab412324-6723-4fd9-8f6f-5a7cd92acd69","c013c60b-0b09-4168-8b13-9c968732d3fd","e6a806a1-dee4-4ce5-bb15-aecb21ef2ac0"])&&prior.every(x=>x.attributes.state==='COMPLETE')&&target.length===1,'Review history changed');
 const current=await exact();
 console.log(JSON.stringify({exactItem:current.item,submission:SID,version:VERSION,build:BUILD,...current,manualRelease:true}));
 const liveMeta=await metadata(OLD_VERSION),draftMeta=await metadata(VERSION);
 ok(stable(liveMeta.counts)===stable(draftMeta.counts)&&stable(liveMeta.previews)===stable(draftMeta.previews)&&draftMeta.loc.attributes.whatsNew===NOTES,'Review media or release notes changed');
 for(const k of ['description','keywords','supportUrl'])ok(liveMeta.loc.attributes[k]===draftMeta.loc.attributes[k],'Metadata changed');
 const waiting=['WAITING_FOR_REVIEW','IN_REVIEW'];
 if(waiting.includes(current.submissionState)&&waiting.includes(current.versionState)){console.log(JSON.stringify({alreadySubmitted:true,submission:SID,version:VERSION,build:BUILD,manualRelease:true,...current,writes:0}));return}
 ok(current.submissionState==='READY_FOR_REVIEW'&&current.versionState==='READY_FOR_REVIEW'&&target[0].attributes.state==='READY_FOR_REVIEW','Exact ready draft required');
 await apple('reviewSubmissions/'+SID,'PATCH',{data:{type:'reviewSubmissions',id:SID,attributes:{submitted:true}}});
 console.log(JSON.stringify({submitted:true,submission:SID,version:VERSION,build:BUILD,manualRelease:true,publicRelease:false}));
 for(let i=0;i<10;i++){
  const result=await exact();
  if(waiting.includes(result.submissionState)&&waiting.includes(result.versionState)){
   await versions(VERSION,BUILD,['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW','WAITING_FOR_REVIEW','IN_REVIEW']);
   console.log(JSON.stringify({submission:SID,version:VERSION,build:BUILD,buildNumber:'19841',...result,manualRelease:true,publicRelease:false}));return;
  }
  await new Promise(r=>setTimeout(r,4000));
 }
 throw Error('Submission sent but confirmation pending; do not repost');
}
try{await main()}catch(e){const m=String(e.message);console.error('Finalize stopped: '+(/HTTP \d+$/.test(m)?m.match(/HTTP \d+$/)[0]:m));process.exitCode=1}
