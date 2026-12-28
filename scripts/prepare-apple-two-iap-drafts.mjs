import { createPrivateKey, sign, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ORIGIN='https://api.appstoreconnect.apple.com';
const APP='6826061606', BUNDLE='com.rikuto.mushiverse';
const EXISTING=[100,300,500,1200,2500,5500,12000];
const PROPOSED=[{coins:24000,jpy:15000},{coins:48000,jpy:30000}].map(p=>Object.freeze({...p,sku:'mushiverse.coins.'+p.coins,reference:'MUSHIVERSE '+p.coins+' Coins',name:p.coins.toLocaleString('ja-JP')+'ムシコイン',description:p.coins.toLocaleString('ja-JP')+'枚のムシコインです。'}));
const DRAFT_STATES=new Set(['MISSING_METADATA','READY_TO_SUBMIT','PREPARE_FOR_SUBMISSION']);
const REVIEW_NOTE='Consumable virtual Mushi Coins. Draft only. No availability or review submission in this operation.';

function check(x,code){if(!x)throw Error(code)}
const isId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]+$/.test(s);
const rel=(type,id)=>({data:{type,id}});
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sort=x=>x.slice().sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function apiToken(env) {
  check(env.ASC_KEY_ID&&env.ASC_ISSUER_ID&&env.ASC_API_KEY_P8_BASE64,'ASC_CREDENTIALS_UNAVAILABLE');
  const part=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const now=Math.floor(Date.now()/1000);
  const body=part({alg:'ES256',kid:env.ASC_KEY_ID,typ:'JWT'})+'.'+part({iss:env.ASC_ISSUER_ID,iat:now,exp:now+120,aud:'appstoreconnect-v1'});
  return body+'.'+sign('sha256',Buffer.from(body),{key:createPrivateKey(Buffer.from(env.ASC_API_KEY_P8_BASE64,'base64')),dsaEncoding:'ieee-p1363'}).toString('base64url');
}
const GET_PATHS=[
  /^\/v1\/apps\/6826061606(?:\/inAppPurchasesV2|\/appStoreVersions)?$/,
  /^\/v2\/inAppPurchases\/[A-Za-z0-9_-]+(?:\/pricePoints|\/iapPriceSchedule|\/inAppPurchaseAvailability|\/versions|\/inAppPurchaseLocalizations)?$/,
  /^\/v1\/inAppPurchasePriceSchedules\/[A-Za-z0-9_-]+\/(?:manualPrices|automaticPrices)$/,
  /^\/v1\/inAppPurchaseAvailabilities\/[A-Za-z0-9_-]+\/availableTerritories$/,
  /^\/v1\/inAppPurchaseVersions\/[A-Za-z0-9_-]+\/localizations$/,
];
const POST_PATHS=new Set(['/v2/inAppPurchases','/v1/inAppPurchasePriceSchedules','/v2/inAppPurchaseLocalizations']);
function verifyUrl(url,method,path) {
  check(url.origin===ORIGIN&&url.pathname===path&&!url.username&&!url.password&&!url.hash,'ASC_URL_REJECTED');
  check(method==='GET'?GET_PATHS.some(r=>r.test(path)):method==='POST'&&POST_PATHS.has(path)&&!url.search,'ASC_ENDPOINT_REJECTED');
}
function apiRequest(env,allowWrites=false,fetcher=fetch) {
  return async(method,url,body)=>{
    verifyUrl(url,method,url.pathname);
    check(method==='GET'?!body:allowWrites&&!!body,'ASC_WRITE_DISABLED');
    const result=await fetcher(url,{method,redirect:'error',headers:{Authorization:'Bearer '+apiToken(env),Accept:'application/json',...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
    if(!result.ok){
      // Error codes only, never request/response data or identifiers.
      let code='';try{const err=await result.json();const candidate=err.errors?.[0]?.code;if(typeof candidate==='string'&&/^[A-Z0-9_.]{1,100}$/.test(candidate))code=candidate}catch{}
      if(method==='POST')console.error('ASC rejected POST category: '+url.pathname+' HTTP '+result.status+' '+code);
      throw Error('ASC_HTTP_'+result.status);
    }
    check(method!=='POST'||result.status===201,'ASC_POST_UNEXPECTED_STATUS');
    const raw=await result.text();
    check(raw.length<12000000,'ASC_RESPONSE_TOO_LARGE');
    return JSON.parse(raw);
  };
}
const makeUrl=(path,params={})=>{const u=new URL(path,ORIGIN);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);return u};
function validateResponseData(x) { check(x&&isId(x.id),'ASC_RESOURCE_INVALID');return x; }
async function get(request,path,params={}){const u=makeUrl(path,params);verifyUrl(u,'GET',path);return request('GET',u)}
async function optionalGet(request,path,params={}) {
  try{return await get(request,path,params)}catch(e){if(e.message==='ASC_HTTP_404')return null;throw e}
}
async function collect(request,path,params={}) {
  let u=makeUrl(path,params),out=[],seen=new Set(),ids=new Set();
  while(u){
    verifyUrl(u,'GET',path);check(!seen.has(u.href)&&seen.size<100,'ASC_PAGINATION_REJECTED');seen.add(u.href);
    const page=await request('GET',u);check(Array.isArray(page.data),'ASC_RESPONSE_INVALID');
    for(const row of page.data){
      validateResponseData(row);check(!ids.has(row.id),'ASC_DUPLICATE_ID');ids.add(row.id);
      out.push({row,included:page.included??[]});
    }
    if(page.links?.next){
      u=new URL(page.links.next);verifyUrl(u,'GET',path);
      if(params['filter[territory]'])check(u.searchParams.get('filter[territory]')===params['filter[territory]'],'ASC_FILTER_LOST');
    }else u=null;
  }
  return out;
}
const rawRows=async(...args)=>(await collect(...args)).map(x=>x.row);
async function appVerified(request) {
  const r=await get(request,'/v1/apps/'+APP,{'fields[apps]':'bundleId'});
  check(r.data?.id===APP&&r.data?.attributes?.bundleId===BUNDLE,'ASC_APP_MISMATCH');
}
async function products(request) {
  return rawRows(request,'/v1/apps/'+APP+'/inAppPurchasesV2',{'fields[inAppPurchases]':'productId,inAppPurchaseType,state',limit:'200'});
}
function existingProducts(rows) {
  return EXISTING.map(n=>{
    const found=rows.filter(p=>p.attributes?.productId==='mushiverse.coins.'+n);
    check(found.length===1&&found[0].attributes?.inAppPurchaseType==='CONSUMABLE'&&found[0].attributes?.state==='APPROVED','ASC_SEVEN_CATALOG_MISMATCH');
    return found[0];
  });
}
function candidateRows(rows) {return rows.filter(p=>PROPOSED.some(s=>s.sku===p.attributes?.productId))}
async function availability(request,id) {
  const av=await optionalGet(request,'/v2/inAppPurchases/'+id+'/inAppPurchaseAvailability',{'fields[inAppPurchaseAvailabilities]':'availableInNewTerritories,availableTerritories'});
  if(!av||!av.data)return null;
  const resource=validateResponseData(av.data);
  const rows=await rawRows(request,'/v1/inAppPurchaseAvailabilities/'+resource.id+'/availableTerritories',{'fields[territories]':'currency',limit:'200'});
  check(typeof resource.attributes?.availableInNewTerritories==='boolean','ASC_AVAILABILITY_INVALID');
  return {id:resource.id,newTerritories:resource.attributes.availableInNewTerritories,territories:sort(rows.map(r=>[r.id,r.attributes?.currency??null]))};
}
async function schedule(request,id) {
  const r=await optionalGet(request,'/v2/inAppPurchases/'+id+'/iapPriceSchedule',{'fields[inAppPurchasePriceSchedules]':'baseTerritory,manualPrices,automaticPrices',include:'baseTerritory'});
  if(!r||!r.data)return null;
  const s=validateResponseData(r.data),base=s.relationships?.baseTerritory?.data?.id;
  check(typeof base==='string','ASC_PRICE_BASE_INVALID');
  const params={'fields[inAppPurchasePrices]':'startDate,endDate,manual,inAppPurchasePricePoint,territory','fields[inAppPurchasePricePoints]':'customerPrice,territory','fields[territories]':'currency',include:'inAppPurchasePricePoint,territory',limit:'200'};
  const groups=[];
  for(const category of ['manualPrices','automaticPrices']){
    const rows=await collect(request,'/v1/inAppPurchasePriceSchedules/'+s.id+'/'+category,params);
    const normalized=rows.map(({row,included})=>{
      const point=row.relationships?.inAppPurchasePricePoint?.data?.id;
      const detail=included.find(x=>x.type==='inAppPurchasePricePoints'&&x.id===point);
      const territory=row.relationships?.territory?.data?.id??detail?.relationships?.territory?.data?.id;
      check(typeof point==='string'&&typeof territory==='string'&&typeof detail?.attributes?.customerPrice==='string','ASC_PRICE_DETAIL_INVALID');
      return [row.id,territory,point,detail.attributes.customerPrice,row.attributes?.startDate??null,row.attributes?.endDate??null,row.attributes?.manual??null];
    });
    groups.push(sort(normalized));
  }
  return {id:s.id,base,manual:groups[0],automatic:groups[1]};
}
async function appVersions(request) {
  const rows=await collect(request,'/v1/apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,appStoreState,appVersionState,platform,build','fields[builds]':'version,processingState',include:'build',limit:'200'});
  check(rows.length>0,'ASC_APP_VERSIONS_EMPTY');
  return sort(rows.map(({row,included})=>{
    const id=row.relationships?.build?.data?.id??null;
    const build=included.find(r=>r.type==='builds'&&r.id===id);
    return [row.id,row.attributes?.versionString,row.attributes?.platform,row.attributes?.appStoreState,row.attributes?.appVersionState,id,build?.attributes?.version??null,build?.attributes?.processingState??null];
  }));
}
async function fingerprint(request,rows) {
  const seven=existingProducts(rows);
  const all=[];
  for(const p of seven) {
    const a=await availability(request,p.id),s=await schedule(request,p.id);
    check(a&&s&&s.manual.length+s.automatic.length>0,'ASC_SEVEN_FINGERPRINT_INCOMPLETE');
    all.push({id:p.id,sku:p.attributes.productId,state:p.attributes.state,type:p.attributes.inAppPurchaseType,availability:a,schedule:s});
  }
  const versions=await appVersions(request);
  return {seven:digest(all),appVersions:digest(versions)};
}
async function pricePoint(request,id,jpy) {
  const rows=await collect(request,'/v2/inAppPurchases/'+id+'/pricePoints',{'filter[territory]':'JPN',include:'territory','fields[inAppPurchasePricePoints]':'customerPrice,territory','fields[territories]':'currency',limit:'8000'});
  const matched=rows.filter(({row,included})=>row.relationships?.territory?.data?.id==='JPN'&&included.some(x=>x.id==='JPN'&&x.type==='territories'&&x.attributes?.currency==='JPY')&&Number(row.attributes?.customerPrice)===jpy);
  check(matched.length===1,'ASC_EXACT_JPY_PRICE_UNAVAILABLE');return matched[0].row.id;
}
const productBody=p=>({data:{type:'inAppPurchases',attributes:{name:p.reference,productId:p.sku,inAppPurchaseType:'CONSUMABLE',reviewNote:REVIEW_NOTE},relationships:{app:rel('apps',APP)}}});
const priceBody=(id,point)=>{const inline='${price1}';return {data:{type:'inAppPurchasePriceSchedules',relationships:{inAppPurchase:rel('inAppPurchases',id),baseTerritory:rel('territories','JPN'),manualPrices:{data:[{type:'inAppPurchasePrices',id:inline}]}}},included:[{type:'inAppPurchasePrices',id:inline,attributes:{startDate:null},relationships:{inAppPurchaseV2:rel('inAppPurchases',id),inAppPurchasePricePoint:rel('inAppPurchasePricePoints',point)}}]}};
const localizationBody=(p,id)=>({data:{type:'inAppPurchaseLocalizations',attributes:{locale:'ja',name:p.name,description:p.description},relationships:{version:rel('inAppPurchaseVersions',id)}}});
const RESUME_ID='6853069197',RESUME_VERSION='44bc7d51-8b13-4fd0-9859-9a5bf8735b1d';
export async function runDraftRegistration(request,{write=false,resume=false,expectedFingerprint=null,report=console.log}={}) {
  await appVerified(request);
  let listed=await products(request);
  const seven=existingProducts(listed),oldIds=new Set(listed.filter(x=>!resume||x.id!==RESUME_ID).map(x=>x.id));
  const candidates=candidateRows(listed);
  if(resume){
    check(candidates.length===1&&candidates[0].id===RESUME_ID&&candidates[0].attributes?.productId===PROPOSED[0].sku&&candidates[0].attributes?.inAppPurchaseType==='CONSUMABLE'&&DRAFT_STATES.has(candidates[0].attributes.state),'ASC_RESUME_DRAFT_MISMATCH');
    const partialSchedule=await schedule(request,RESUME_ID),partialPoint=await pricePoint(request,RESUME_ID,15000),partialAvailability=await availability(request,RESUME_ID);
    check(partialSchedule?.base==='JPN'&&partialSchedule.manual.some(r=>r[1]==='JPN'&&r[2]===partialPoint&&Number(r[3])===15000&&r[5]===null),'ASC_RESUME_PRICE_MISMATCH');
    check(partialAvailability===null||(!partialAvailability.newTerritories&&partialAvailability.territories.length===0),'ASC_NEW_AVAILABILITY_UNEXPECTED');
    const v=await rawRows(request,'/v2/inAppPurchases/'+RESUME_ID+'/versions',{'fields[inAppPurchaseVersions]':'state',limit:'200'});
    const l=await rawRows(request,'/v2/inAppPurchases/'+RESUME_ID+'/inAppPurchaseLocalizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,state',limit:'200'});
    check(v.length===1&&v[0].id===RESUME_VERSION&&v[0].attributes?.state==='PREPARE_FOR_SUBMISSION'&&l.length===0,'ASC_RESUME_METADATA_STATE_MISMATCH');
    const versionLocales=await rawRows(request,'/v1/inAppPurchaseVersions/'+RESUME_VERSION+'/localizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,version',limit:'200'});
    check(versionLocales.length===0,'ASC_RESUME_METADATA_ALREADY_PRESENT');
    report('ASC resume verified: '+JSON.stringify({sku:PROPOSED[0].sku,id:RESUME_ID,jpy:15000,versionState:'PREPARE_FOR_SUBMISSION',locales:0,available:false}));
  }else check(candidates.length===0,'ASC_DRAFT_ALREADY_EXISTS');
  const baseline=await fingerprint(request,listed);
  check(!expectedFingerprint||equal(expectedFingerprint,baseline),'ASC_BASELINE_CHANGED');
  for(const p of PROPOSED) await pricePoint(request,seven.at(-1).id,p.jpy);
  report('ASC preflight: '+JSON.stringify({existingApproved:7,existingCatalogHash:baseline.seven,appVersionHash:baseline.appVersions,candidatesAbsent:resume?1:2,resumeExistingPriceVerified:resume,referenceJapanesePricePointsVerified:true,write}));
  if(!write)return {baseline};
  check(expectedFingerprint!==null,'ASC_EXPECTED_BASELINE_REQUIRED');
  const created=new Map(resume?[[PROPOSED[0].sku,RESUME_ID]]:[]),points=new Map(),versions=new Map(resume?[[PROPOSED[0].sku,RESUME_VERSION]]:[]),done=new Set(resume?[PROPOSED[0].sku+':price']:[]);
  let postCount=0,err=null;
  async function guardedPost(path,p,body){
    check(PROPOSED.includes(p)&&POST_PATHS.has(path),'ASC_POST_BLOCKED');
    const id=created.get(p.sku),point=points.get(p.sku),version=versions.get(p.sku);
    let expected;
    if(path==='/v2/inAppPurchases'){
      check(!id,'ASC_DUPLICATE_POST');
      const live=await products(request);check(!live.some(r=>r.attributes?.productId===p.sku),'ASC_DRAFT_ALREADY_EXISTS');
      expected=productBody(p);
    }else{
      check(id&&!oldIds.has(id),'ASC_OLD_PRODUCT_WRITE_REJECTED');
      if(path==='/v1/inAppPurchasePriceSchedules'){check(point&&!done.has(p.sku+':price'),'ASC_PRICE_POST_BLOCKED');expected=priceBody(id,point)}
      if(path==='/v2/inAppPurchaseLocalizations'){check(version&&done.has(p.sku+':price')&&!done.has(p.sku+':locale'),'ASC_LOCALIZATION_POST_BLOCKED');expected=localizationBody(p,version)}
    }
    check(equal(body,expected),'ASC_POST_PAYLOAD_REJECTED');
    postCount++;
    return request('POST',makeUrl(path),body);
  }
  async function verifyNew(p,id) {
    const item=(await get(request,'/v2/inAppPurchases/'+id,{'fields[inAppPurchases]':'productId,inAppPurchaseType,state'})).data;
    check(item?.id===id&&item.attributes?.productId===p.sku&&item.attributes?.inAppPurchaseType==='CONSUMABLE'&&DRAFT_STATES.has(item.attributes.state),'ASC_NEW_DRAFT_STATE_INVALID');
    const av=await availability(request,id);
    check(av===null||(!av.newTerritories&&av.territories.length===0),'ASC_NEW_AVAILABILITY_UNEXPECTED');
    return item.attributes.state;
  }
  try {
    for(const p of PROPOSED) {
      let id=created.get(p.sku);
      if(!id){
        const response=await guardedPost('/v2/inAppPurchases',p,productBody(p));
        const item=validateResponseData(response.data);
        check(!oldIds.has(item.id)&&![...created.values()].includes(item.id)&&item.attributes?.productId===p.sku&&item.attributes?.inAppPurchaseType==='CONSUMABLE'&&DRAFT_STATES.has(item.attributes.state),'ASC_CREATED_PRODUCT_INVALID');
        id=item.id;created.set(p.sku,id);
        report('ASC created draft: '+JSON.stringify({sku:p.sku,id,state:item.attributes.state}));
        await verifyNew(p,id);
        const beforePrice=await schedule(request,id);
        check(beforePrice===null||beforePrice.manual.length+beforePrice.automatic.length===0,'ASC_NEW_PRICE_ALREADY_PRESENT');
        const point=await pricePoint(request,id,p.jpy);points.set(p.sku,point);
        const priced=await guardedPost('/v1/inAppPurchasePriceSchedules',p,priceBody(id,point));
        check(priced.data?.type==='inAppPurchasePriceSchedules','ASC_PRICE_CREATE_INVALID');
        done.add(p.sku+':price');
      }
      const point=await pricePoint(request,id,p.jpy);
      const verified=await schedule(request,id);
      check(verified?.base==='JPN'&&verified.manual.some(r=>r[1]==='JPN'&&r[2]===point&&Number(r[3])===p.jpy&&r[5]===null),'ASC_JPY_PRICE_NOT_VERIFIED');
      // Apple created the initial draft version automatically. Never POST a
      // new version: reuse the sole editable draft or stop before metadata.
      let existingVersions=[];
      for(let attempt=0;attempt<12;attempt++){
        existingVersions=await rawRows(request,'/v2/inAppPurchases/'+id+'/versions',{'fields[inAppPurchaseVersions]':'state',limit:'200'});
        if(existingVersions.length>0)break;
        await new Promise(resolve=>setTimeout(resolve,5000));
      }
      check(existingVersions.length===1&&existingVersions[0].attributes?.state==='PREPARE_FOR_SUBMISSION','ASC_NEW_VERSION_AMBIGUOUS');
      const version=existingVersions[0].id;
      check(!versions.has(p.sku)||versions.get(p.sku)===version,'ASC_DRAFT_VERSION_CHANGED');
      versions.set(p.sku,version);
      const locales=await rawRows(request,'/v1/inAppPurchaseVersions/'+version+'/localizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,version',limit:'200'});
      check(locales.length===0,'ASC_NEW_LOCALIZATION_ALREADY_PRESENT');
      const loc=validateResponseData((await guardedPost('/v2/inAppPurchaseLocalizations',p,localizationBody(p,version))).data);
      check(loc.attributes?.locale==='ja'&&loc.attributes?.name===p.name&&loc.attributes?.description===p.description,'ASC_LOCALIZATION_CREATE_INVALID');
      done.add(p.sku+':locale');
      const verifyLoc=await rawRows(request,'/v1/inAppPurchaseVersions/'+version+'/localizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,version',limit:'200'});
      check(verifyLoc.length===1&&verifyLoc[0].attributes?.locale==='ja'&&verifyLoc[0].attributes?.name===p.name&&verifyLoc[0].attributes?.description===p.description,'ASC_LOCALIZATION_NOT_VERIFIED');
      const state=await verifyNew(p,id);
      report('ASC draft verified: '+JSON.stringify({sku:p.sku,id,jpy:p.jpy,baseTerritory:'JPN',state,locale:'ja',versionState:'PREPARE_FOR_SUBMISSION',availabilityConfigured:false,submitted:false}));
    }
  }catch(e){err=e}
  // Always read after any attempted write, including partial failure, before reporting.
  try{
    listed=await products(request);
    const after=await fingerprint(request,listed);
    const preserved=equal(baseline,after);
    const observed=candidateRows(listed).map(p=>({sku:p.attributes.productId,id:p.id,state:p.attributes.state}));
    report('ASC after: '+JSON.stringify({oldCatalogUnchanged:baseline.seven===after.seven,appVersionsUnchanged:baseline.appVersions===after.appVersions,candidates:observed,postCount}));
    check(preserved,'ASC_BASELINE_CHANGED_AFTER');
    if(!err)check(observed.length===2&&observed.every(p=>created.get(p.sku)===p.id&&DRAFT_STATES.has(p.state)),'ASC_FINAL_DRAFT_COUNT_MISMATCH');
  }catch(e){if(!err)err=e}
  if(err)throw err;
  return {baseline,postCount};
}
export async function auditKnownDrafts(request,report=console.log){
 await appVerified(request);
 const listed=await products(request),candidates=candidateRows(listed);
 check(candidates.length===2,'ASC_EXPECTED_TWO_DRAFTS');
 for(const [p,id] of [[PROPOSED[0],'6853069197'],[PROPOSED[1],'6853072561']]){
   const item=candidates.find(x=>x.id===id&&x.attributes?.productId===p.sku);
   check(item&&item.attributes?.inAppPurchaseType==='CONSUMABLE'&&DRAFT_STATES.has(item.attributes.state),'ASC_KNOWN_DRAFT_MISMATCH');
   const s=await schedule(request,id),point=await pricePoint(request,id,p.jpy),a=await availability(request,id);
   check(s?.base==='JPN'&&s.manual.some(r=>r[1]==='JPN'&&r[2]===point&&Number(r[3])===p.jpy&&r[5]===null),'ASC_KNOWN_DRAFT_PRICE_MISMATCH');
   check(a===null||(!a.newTerritories&&a.territories.length===0),'ASC_KNOWN_DRAFT_AVAILABILITY');
   const versions=await rawRows(request,'/v2/inAppPurchases/'+id+'/versions',{'fields[inAppPurchaseVersions]':'state',limit:'200'});
   const legacy=await rawRows(request,'/v2/inAppPurchases/'+id+'/inAppPurchaseLocalizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,state',limit:'200'});
   const info={sku:p.sku,id,jpy:p.jpy,state:item.attributes.state,available:false,versionCount:versions.length,versions:versions.map(v=>({id:v.id,state:v.attributes?.state})),legacyLocales:legacy.length};
   for(const v of versions){
     try{
       const locales=await rawRows(request,'/v1/inAppPurchaseVersions/'+v.id+'/localizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,version',limit:'200'});
       info.locales=(info.locales??[]).concat(locales.map(l=>({locale:l.attributes?.locale,nameMatches:l.attributes?.name===p.name,descriptionMatches:l.attributes?.description===p.description})));
     }catch(e){info.localeGetStatus=/^ASC_HTTP_[0-9]{3}$/.test(e.message)?e.message:'ASC_LOCALE_GET_FAILED'}
   }
   report('ASC known draft audit: '+JSON.stringify(info));
 }
 const baseline=await fingerprint(request,listed);
 report('ASC known drafts original fingerprint: '+JSON.stringify(baseline));
 return baseline;
}
const safe=/^(?:ASC_[A-Z_]+|ASC_HTTP_[1-5][0-9]{2})$/;
if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{
    if(process.argv.includes('--audit-both-known'))await auditKnownDrafts(apiRequest(process.env,false));
    else {
    const write=process.argv[2]==='--apply-approved-two-drafts';
    const resume=process.argv.includes('--resume-known-24000');
    check(!write||process.env.ASC_DRAFT_WRITE_APPROVAL==='20261228-two-drafts-only','ASC_WRITE_DISABLED');
    const expectedFingerprint=write?JSON.parse(process.env.ASC_EXPECTED_BASELINE_JSON??'null'):null;
    await runDraftRegistration(apiRequest(process.env,write),{write,resume,expectedFingerprint});
    }
  }catch(error){
    console.error('ASC operation halted: '+(safe.test(error?.message??'')?error.message:'ASC_UNEXPECTED_ERROR'));
    process.exitCode=1;
  }
}
