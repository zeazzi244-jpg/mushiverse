// Strict diagnostic only: no POST/PATCH/DELETE, signing or assignment.
import {apple} from './restore-ios-signing.mjs';
import {all,verifyOwnerGroups} from './check-owner-testflight.mjs';
const APP='6826061606',BUNDLE='com.rikuto.mushiverse';
const expected={'15741':'40c22296-2100-4976-baaa-595635e4791b','15441':null};
const get=(path,method='GET')=>{if(method!=='GET')throw Error('Mutation forbidden');return apple(path,'GET');};
const status=e=>String(e?.message).match(/HTTP (\d{3})$/)?.[1]??'unavailable';
const attempt=async fn=>{try{return {ok:true,value:await fn()};}catch(e){return {ok:false,status:status(e)};}};
const enumValue=x=>typeof x==='string'&&/^[A-Z][A-Z0-9_]{0,100}$/.test(x)?x:null;
const version=x=>typeof x==='string'&&/^\d+(?:\.\d+){0,3}$/.test(x)?x:null;
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():null;
const bool=x=>typeof x==='boolean'?x:null;
const unwrap=(r,fn)=>r.ok?fn(r.value):{unavailable:r.status};
const args='version,uploadedDate,expirationDate,expired,minOsVersion,processingState,buildAudienceType,usesNonExemptEncryption';
const apps=await attempt(()=>all('apps',{'filter[bundleId]':BUNDLE,'fields[apps]':'bundleId'},get));
if(!apps.ok||apps.value.length!==1||apps.value[0].id!==APP||apps.value[0].attributes?.bundleId!==BUNDLE){
 console.log(JSON.stringify({appIdentityVerified:false,status:apps.status??'unexpected'}));process.exit(1);
}
const ownerResult=await attempt(()=>verifyOwnerGroups(get));
const ownerGroups=ownerResult.ok?ownerResult.value:null;
console.log(JSON.stringify({appIdentityVerified:true,ownerOnlyAudience:ownerResult.ok,
 safeInternalGroups:ownerGroups?.safe.length??null,internalGroupCount:ownerGroups?.internal.length??null,status:ownerResult.status??null}));
const ownerTesters=new Map(),groupReports=new Map();
if(ownerGroups)for(const [i,g] of ownerGroups.safe.entries()){
 const info=await attempt(()=>get('betaGroups/'+g+'?fields[betaGroups]=isInternalGroup,hasAccessToAllBuilds'));
 const testers=await attempt(()=>all('betaGroups/'+g+'/betaTesters',{'fields[betaTesters]':'state,inviteType'},get));
 if(testers.ok)for(const t of testers.value)ownerTesters.set(t.id,t);
 groupReports.set(g,{slot:i+1,automatic:unwrap(info,x=>bool(x.data?.attributes?.hasAccessToAllBuilds)),
  testerCount:unwrap(testers,x=>x.length),testerStates:unwrap(testers,x=>x.map(t=>({state:enumValue(t.attributes?.state),inviteType:enumValue(t.attributes?.inviteType)})))});
}
console.log(JSON.stringify({ownerGroupSummaries:[...groupReports.values()]}));
const ownerAccess=[];
for(const [id,t] of ownerTesters){
 const accessible=await attempt(()=>all('betaTesters/'+id+'/apps',{'fields[apps]':'bundleId'},get));
 const individual=await attempt(()=>all('betaTesters/'+id+'/builds',{'fields[builds]':'version'},get));
 ownerAccess.push({state:enumValue(t.attributes?.state),inviteType:enumValue(t.attributes?.inviteType),
  appAccess:unwrap(accessible,x=>x.some(a=>a.id===APP&&a.attributes?.bundleId===BUNDLE)),
  individuallyAssigned:unwrap(individual,x=>Object.fromEntries(Object.keys(expected).map(v=>[v,x.some(b=>b.attributes?.version===v)])))});
}
console.log(JSON.stringify({ownerTesterAccess:ownerAccess}));
for(const [buildNumber,expectedID] of Object.entries(expected)){
 const found=await attempt(()=>all('builds',{'filter[app]':APP,'filter[version]':buildNumber,'fields[builds]':args},get));
 if(!found.ok||found.value.length!==1||found.value[0].attributes?.version!==buildNumber||expectedID&&found.value[0].id!==expectedID){
  console.log(JSON.stringify({buildNumber,identityVerified:false,status:found.status??'unexpected'}));continue;
 }
 const b=found.value[0],id=b.id,a=b.attributes??{};
 const details=await attempt(()=>get('builds/'+id+'/buildBetaDetail'));
 const train=await attempt(()=>get('builds/'+id+'/preReleaseVersion'));
 const encryption=await attempt(()=>get('builds/'+id+'/appEncryptionDeclaration?fields[appEncryptionDeclarations]=appEncryptionDeclarationState,usesEncryption,exempt'));
 const direct=await attempt(()=>all('builds/'+id+'/betaGroups',{'fields[betaGroups]':'isInternalGroup,hasAccessToAllBuilds'},get));
 const individual=await attempt(()=>all('builds/'+id+'/individualTesters',{'fields[betaTesters]':'state,inviteType'},get));
 const membership=[];
 if(ownerGroups)for(const g of ownerGroups.internal){
  let list=await attempt(()=>all('betaGroups/'+g+'/builds',{'fields[builds]':'version'},get));
  if(!list.ok&&['403','404'].includes(list.status))list=await attempt(()=>all('betaGroups/'+g+'/relationships/builds',{},get));
  membership.push({ownerOnly:ownerGroups.safe.includes(g),available:unwrap(list,x=>x.some(item=>item.id===id))});
 }
 // The direct build relationship and group->build membership are distinct
 // read paths. Neither claims that a particular phone has installed it.
 console.log(JSON.stringify({buildNumber,identityVerified:true,processingState:enumValue(a.processingState),
  audience:enumValue(a.buildAudienceType),expired:bool(a.expired),uploadedDate:date(a.uploadedDate),expirationDate:date(a.expirationDate),
  minOsVersion:version(a.minOsVersion),usesNonExemptEncryption:bool(a.usesNonExemptEncryption),
  betaState:unwrap(details,x=>({internalBuildState:enumValue(x.data?.attributes?.internalBuildState),externalBuildState:enumValue(x.data?.attributes?.externalBuildState),autoNotifyEnabled:bool(x.data?.attributes?.autoNotifyEnabled)})),
  preReleaseVersion:unwrap(train,x=>({version:version(x.data?.attributes?.version),platform:enumValue(x.data?.attributes?.platform)})),
  encryptionDeclaration:unwrap(encryption,x=>x.data?{attached:true,state:enumValue(x.data.attributes?.appEncryptionDeclarationState),usesEncryption:bool(x.data.attributes?.usesEncryption),exempt:bool(x.data.attributes?.exempt)}:{attached:false}),
  directGroups:unwrap(direct,x=>({count:x.length,internal:x.filter(g=>g.attributes?.isInternalGroup===true).length,
   ownerOnly:ownerGroups?x.filter(g=>ownerGroups.safe.includes(g.id)).length:null,unknownOrNonOwner:ownerGroups?x.filter(g=>!ownerGroups.safe.includes(g.id)).length:null})),
  internalGroupMembership:membership,individualTesters:unwrap(individual,x=>({count:x.length,ownerCount:x.filter(t=>ownerTesters.has(t.id)).length})),
  ownerDeviceInstallationVerified:false}));
}
console.log('Read-only ASC diagnostics complete; no assignment/upload/invitation was performed.');

// Public release metadata only. No submission, distribution or commerce mutation.
const versions=await attempt(()=>all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,appStoreState,appVersionState,platform,releaseType','filter[platform]':'IOS'},get));
if(versions.ok){
 for(const v of versions.value.slice(0,30)){
  const a=v.attributes??{};
  const b=await attempt(()=>get('appStoreVersions/'+v.id+'/build?fields[builds]=version,processingState,buildAudienceType'));
  console.log(JSON.stringify({storeVersion:version(a.versionString),state:enumValue(a.appStoreState),versionState:enumValue(a.appVersionState),platform:enumValue(a.platform),releaseType:enumValue(a.releaseType),attachedBuild:unwrap(b,x=>x.data?{version:version(x.data.attributes?.version),state:enumValue(x.data.attributes?.processingState),audience:enumValue(x.data.attributes?.buildAudienceType)}:null)}));
 }
}else console.log(JSON.stringify({storeVersionsUnavailable:versions.status}));
const purchases=await attempt(()=>all('apps/'+APP+'/inAppPurchasesV2',{'fields[inAppPurchases]':'productId,state,inAppPurchaseType'},get));
console.log(JSON.stringify({iap:unwrap(purchases,x=>x.map(p=>({productId:/^mushiverse\.coins\.\d+$/.test(p.attributes?.productId??'')?p.attributes.productId:'other',state:enumValue(p.attributes?.state),type:enumValue(p.attributes?.inAppPurchaseType)})))}));
const submissions=await attempt(()=>all('apps/'+APP+'/reviewSubmissions',{'fields[reviewSubmissions]':'state,platform,submittedDate'},get));
console.log(JSON.stringify({reviewSubmissions:unwrap(submissions,x=>x.slice(0,25).map(s=>({state:enumValue(s.attributes?.state),platform:enumValue(s.attributes?.platform),submittedDate:date(s.attributes?.submittedDate)})))}));

// App review metadata, with contact/login fields intentionally excluded.
const infos=await attempt(()=>all('apps/'+APP+'/appInfos',{},get));
const urlInfo=u=>{try{const v=new URL(u);return {configured:true,https:v.protocol==='https:',host:v.hostname,path:v.pathname};}catch{return {configured:!!u,https:false};}};
const mention=s=>typeof s==='string'&&/(?:\b3\s*D\b|三次元|3次元|立体(?:昆虫|バトル|モデル)|three.dimension|three dimensional)/iu.test(s);
if(infos.ok)for(const i of infos.value){
 const age=await attempt(()=>get('appInfos/'+i.id+'/ageRatingDeclaration'));
 const loc=await attempt(()=>all('appInfos/'+i.id+'/appInfoLocalizations',{'fields[appInfoLocalizations]':'locale,subtitle,privacyPolicyUrl'},get));
 console.log(JSON.stringify({appInfoState:enumValue(i.attributes?.appStoreState),ageRating:enumValue(i.attributes?.appStoreAgeRating),ageRatingV2:enumValue(i.attributes?.appStoreAgeRatingV2??i.attributes?.ageRatingV2),kidsAgeBand:enumValue(i.attributes?.kidsAgeBand),declaration:unwrap(age,x=>({lootBox:bool(x.data?.attributes?.lootBox),gambling:bool(x.data?.attributes?.gambling),gamblingSimulated:enumValue(x.data?.attributes?.gamblingSimulated),override:enumValue(x.data?.attributes?.ageRatingOverride),overrideV2:enumValue(x.data?.attributes?.ageRatingOverrideV2),kidsAgeBand:enumValue(x.data?.attributes?.kidsAgeBand)})),localizations:unwrap(loc,x=>x.map(l=>({locale:l.attributes?.locale,subtitle3D:mention(l.attributes?.subtitle),privacy:urlInfo(l.attributes?.privacyPolicyUrl)})))}));
}else console.log(JSON.stringify({appInfosUnavailable:infos.status}));
if(versions.ok)for(const v of versions.value.filter(v=>['1.0.9','1.0.10','1.0.11'].includes(v.attributes?.versionString))){
 const loc=await attempt(()=>all('appStoreVersions/'+v.id+'/appStoreVersionLocalizations',{'fields[appStoreVersionLocalizations]':'locale,description,promotionalText,whatsNew,supportUrl,marketingUrl'},get));
 console.log(JSON.stringify({storeMetadataVersion:v.attributes?.versionString,localizations:unwrap(loc,x=>x.map(l=>({locale:l.attributes?.locale,description3D:mention(l.attributes?.description),promo3D:mention(l.attributes?.promotionalText),whatsNew3D:mention(l.attributes?.whatsNew),support:urlInfo(l.attributes?.supportUrl),marketing:urlInfo(l.attributes?.marketingUrl)})))}));
}

// Unauthenticated GET only: verify these already-public support/privacy pages.
for(const path of ['contact.html','privacy.html']){
 try{const url='https://zeazzi244-jpg.github.io/mushiverse/'+path,response=await fetch(url,{method:'GET',redirect:'follow',signal:AbortSignal.timeout(15000)});const body=await response.text();
 console.log(JSON.stringify({publicPage:path,httpStatus:response.status,https:new URL(response.url).protocol==='https:',expectedTitle:path==='contact.html'?/<title[^>]*>[^<]*お問い合わせ/.test(body):/<title[^>]*>[^<]*プライバシーポリシー/.test(body),mentions3D:mention(body)}));}
 catch{console.log(JSON.stringify({publicPage:path,unavailable:true}));}
}

// Read-only suitability of review-eligible audience gate. No owner confirmation implied.
const reviewGroups=await attempt(()=>all('apps/'+APP+'/betaGroups',{'fields[betaGroups]':'isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled'},get));
console.log(JSON.stringify({reviewAudienceGateReadOnly:unwrap(reviewGroups,rows=>({groups:rows.length,external:rows.filter(g=>g.attributes?.isInternalGroup===false).length,unknownAudience:rows.filter(g=>typeof g.attributes?.isInternalGroup!=='boolean').length,publicLinkEnabled:rows.filter(g=>g.attributes?.publicLinkEnabled===true).length,nonOwnerInternal:rows.filter(g=>g.attributes?.isInternalGroup===true&&!ownerGroups?.safe.includes(g.id)).length,autoAccessUnknown:rows.filter(g=>typeof g.attributes?.hasAccessToAllBuilds!=='boolean').length})),actualOwnerDeviceVerified:false}));
