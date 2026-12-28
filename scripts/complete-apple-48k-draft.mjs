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
const POST_PATHS=new Set(['/v1/inAppPurchaseVersions','/v2/inAppPurchaseLocalizations']);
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
const ID24='6853069197',ID48='6853072561',VERSION24='44bc7d51-8b13-4fd0-9859-9a5bf8735b1d';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const expectedVersion=p=>p===PROPOSED[0]?VERSION24:null;
const versionPayload=()=>({data:{type:'inAppPurchaseVersions',relationships:{inAppPurchase:rel('inAppPurchases',ID48)}}});
const localePayload=version=>({data:{type:'inAppPurchaseLocalizations',attributes:{locale:'ja',name:PROPOSED[1].name,description:PROPOSED[1].description},relationships:{version:rel('inAppPurchaseVersions',version)}}});
async function versionsOf(request,id) {
  return rawRows(request,'/v2/inAppPurchases/'+id+'/versions',{'fields[inAppPurchaseVersions]':'state',limit:'200'});
}
async function localesOf(request,id) {
  return rawRows(request,'/v1/inAppPurchaseVersions/'+id+'/localizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,version',limit:'200'});
}
const exactLocale=(row,p)=>row.attributes?.locale==='ja'&&row.attributes?.name===p.name&&row.attributes?.description===p.description;
async function draftInfo(request,rows,p,id){
  const matches=rows.filter(x=>x.attributes?.productId===p.sku);
  check(matches.length===1&&matches[0].id===id&&matches[0].attributes?.inAppPurchaseType==='CONSUMABLE'&&DRAFT_STATES.has(matches[0].attributes.state),'ASC_KNOWN_DRAFT_MISMATCH');
  const item=matches[0],price=await schedule(request,id),point=await pricePoint(request,id,p.jpy),avail=await availability(request,id);
  check(price?.base==='JPN'&&price.manual.some(r=>r[1]==='JPN'&&r[2]===point&&Number(r[3])===p.jpy&&r[5]===null),'ASC_KNOWN_DRAFT_PRICE_MISMATCH');
  check(avail===null||(!avail.newTerritories&&avail.territories.length===0),'ASC_KNOWN_DRAFT_AVAILABILITY');
  const versions=await versionsOf(request,id);
  check(versions.length<=1&&versions.every(v=>v.attributes?.state==='PREPARE_FOR_SUBMISSION'),'ASC_KNOWN_VERSION_STATE_MISMATCH');
  if(expectedVersion(p))check(versions.length===1&&versions[0].id===expectedVersion(p),'ASC_24_VERSION_MISMATCH');
  const locales=versions.length===1?await localesOf(request,versions[0].id):[];
  check(locales.length<=1&&locales.every(l=>exactLocale(l,p)),'ASC_KNOWN_LOCALE_MISMATCH');
  const legacy=await rawRows(request,'/v2/inAppPurchases/'+id+'/inAppPurchaseLocalizations',{'fields[inAppPurchaseLocalizations]':'locale,name,description,state',limit:'200'});
  check(legacy.length===locales.length&&legacy.every(l=>exactLocale(l,p)),'ASC_LOCALIZATION_VIEWS_MISMATCH');
  if(p===PROPOSED[0])check(locales.length===1,'ASC_24_METADATA_MISSING');
  return {sku:p.sku,id,state:item.attributes.state,price,avail,versions,locales,legacy,report:{sku:p.sku,id,jpy:p.jpy,state:item.attributes.state,availabilityConfigured:false,submitted:false,versionCount:versions.length,versionId:versions[0]?.id??null,versionState:versions[0]?.attributes?.state??null,jaMetadataVerified:locales.length===1}};
}
async function snapshot(request){
  await appVerified(request);
  const rows=await products(request),candidates=candidateRows(rows);
  check(candidates.length===2,'ASC_EXPECTED_TWO_DRAFTS');
  const a=await draftInfo(request,rows,PROPOSED[0],ID24);
  const b=await draftInfo(request,rows,PROPOSED[1],ID48);
  const base=await fingerprint(request,rows);
  const unchanged={...base,full24:digest(a),priceAvailability48:digest({price:b.price,avail:b.avail})};
  return {a,b,unchanged};
}
export async function complete48(request,{write=false,expectedFingerprint=null,report=console.log,delay=wait}={}){
  const before=await snapshot(request);
  if(expectedFingerprint)check(equal(before.unchanged,expectedFingerprint),'ASC_BASELINE_CHANGED');
  report('ASC 48-only preflight: '+JSON.stringify({existingApproved:7,first:before.a.report,second:before.b.report,fingerprints:before.unchanged,write}));
  if(!write)return {before:before.unchanged};
  check(expectedFingerprint!==null,'ASC_EXPECTED_BASELINE_REQUIRED');
  if(before.b.locales.length===1){report('ASC 48-only already complete; zero POSTs');return {before:before.unchanged,postCount:0}}
  let err=null,postCount=0,version=before.b.versions[0]?.id??null;
  async function limitedPost(path,body){
    let expected;
    if(path==='/v1/inAppPurchaseVersions'){
      check(!version,'ASC_DUPLICATE_VERSION_REJECTED');
      const fresh=await versionsOf(request,ID48);check(fresh.length===0,'ASC_DUPLICATE_VERSION_REJECTED');
      expected=versionPayload();
    }else if(path==='/v2/inAppPurchaseLocalizations'){
      check(version&&version!==VERSION24,'ASC_24_WRITE_REJECTED');
      const fresh=await versionsOf(request,ID48);
      check(fresh.length===1&&fresh[0].id===version&&fresh[0].attributes?.state==='PREPARE_FOR_SUBMISSION','ASC_DRAFT_VERSION_CHANGED');
      check((await localesOf(request,version)).length===0,'ASC_DUPLICATE_LOCALIZATION_REJECTED');
      expected=localePayload(version);
    }else throw Error('ASC_POST_BLOCKED');
    check(equal(body,expected),'ASC_POST_PAYLOAD_REJECTED');
    postCount++;
    return request('POST',makeUrl(path),body);
  }
  try{
    if(!version){
      // One creation attempt only. If Apple returns an ambiguous error, verify
      // by GET; never repeat POST. Do not proceed on a credentials denial.
      let createError=null,createdVersion=null;
      try{
        const made=validateResponseData((await limitedPost('/v1/inAppPurchaseVersions',versionPayload())).data);
        check(made.id!==VERSION24&&made.attributes?.state==='PREPARE_FOR_SUBMISSION','ASC_NEW_VERSION_INVALID');
        createdVersion=made.id;
      }catch(e){
        createError=e;
        if(/^ASC_HTTP_(401|403)$/.test(e.message))throw e;
      }
      for(let i=0;i<18;i++){
        const found=await versionsOf(request,ID48);
        check(found.length<=1&&found.every(v=>v.id!==VERSION24&&v.attributes?.state==='PREPARE_FOR_SUBMISSION'),'ASC_NEW_VERSION_AMBIGUOUS');
        if(found.length===1){
          version=found[0].id;
          if(createdVersion)check(version===createdVersion,'ASC_DRAFT_VERSION_CHANGED');
          break;
        }
        await delay(5000);
      }
      if(!version)throw createError??Error('ASC_DRAFT_VERSION_NOT_VISIBLE');
      report('ASC 48-only draft version verified: '+JSON.stringify({id:ID48,versionId:version,state:'PREPARE_FOR_SUBMISSION'}));
    }
    const loc=validateResponseData((await limitedPost('/v2/inAppPurchaseLocalizations',localePayload(version))).data);
    check(exactLocale(loc,PROPOSED[1]),'ASC_LOCALIZATION_CREATE_INVALID');
    const local=await localesOf(request,version);
    check(local.length===1&&exactLocale(local[0],PROPOSED[1]),'ASC_LOCALIZATION_NOT_VERIFIED');
  }catch(e){err=e}
  try{
    const after=await snapshot(request);
    const unchanged=equal(before.unchanged,after.unchanged);
    report('ASC 48-only after: '+JSON.stringify({existingSevenUnchanged:before.unchanged.seven===after.unchanged.seven,appVersionsUnchanged:before.unchanged.appVersions===after.unchanged.appVersions,firstDraftUnchanged:before.unchanged.full24===after.unchanged.full24,secondPriceAndAvailabilityUnchanged:before.unchanged.priceAvailability48===after.unchanged.priceAvailability48,first:after.a.report,second:after.b.report,postCount}));
    check(unchanged,'ASC_BASELINE_CHANGED_AFTER');
    if(!err)check(after.b.locales.length===1,'ASC_LOCALIZATION_NOT_VERIFIED');
  }catch(e){if(!err)err=e}
  if(err)throw err;
  return {before:before.unchanged,postCount};
}
const safe=/^(?:ASC_[A-Z_]+|ASC_HTTP_[1-5][0-9]{2})$/;
if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{
    const write=process.argv[2]==='--apply-approved-48k-metadata';
    check(!write||process.env.ASC_DRAFT_WRITE_APPROVAL==='20261228-48k-metadata-only','ASC_WRITE_DISABLED');
    const baseline=write?JSON.parse(process.env.ASC_EXPECTED_BASELINE_JSON??'null'):null;
    await complete48(apiRequest(process.env,write),{write,expectedFingerprint:baseline});
  }catch(error){
    console.error('ASC 48-only halted: '+(safe.test(error?.message??'')?error.message:'ASC_UNEXPECTED_ERROR'));
    process.exitCode=1;
  }
}
