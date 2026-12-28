import { createPrivateKey, sign } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6826061606';
const BUNDLE = 'com.rikuto.mushiverse';
const EXPECTED = [100,300,500,1200,2500,5500,12000].map(n=>'mushiverse.coins.'+n);
const FUTURE = ['mushiverse.coins.24000','mushiverse.coins.48000'];
const CANDIDATES = [15000,30000];

function requireSafe(condition, category) {
  if (!condition) throw new Error(category);
}

function tokenFor(env) {
  requireSafe(env.ASC_KEY_ID && env.ASC_ISSUER_ID && env.ASC_API_KEY_P8_BASE64, 'ASC_CREDENTIALS_UNAVAILABLE');
  const part = value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now()/1000);
  const body=part({alg:'ES256',kid:env.ASC_KEY_ID,typ:'JWT'})+'.'+part({iss:env.ASC_ISSUER_ID,iat:now,exp:now+120,aud:'appstoreconnect-v1'});
  // API authentication only; no signing certificate, app signature, or key file.
  return body+'.'+sign('sha256',Buffer.from(body),{key:createPrivateKey(Buffer.from(env.ASC_API_KEY_P8_BASE64,'base64')),dsaEncoding:'ieee-p1363'}).toString('base64url');
}

function validateURL(url, expectedPath) {
  requireSafe(url.origin===ORIGIN && url.pathname===expectedPath && !url.username && !url.password && !url.hash, 'ASC_URL_REJECTED');
  requireSafe(/^\/v1\/apps\/6826061606(?:\/inAppPurchasesV2)?$/.test(expectedPath) ||
      /^\/v2\/inAppPurchases\/[0-9]+\/pricePoints$/.test(expectedPath), 'ASC_PATH_REJECTED');
}

function createGetter(env,fetcher=fetch) {
  return async url => {
    validateURL(url,url.pathname);
    const response=await fetcher(url,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+tokenFor(env),Accept:'application/json'},signal:AbortSignal.timeout(30000)});
    requireSafe(response.ok,'ASC_HTTP_'+response.status);
    const raw=await response.text();
    requireSafe(raw.length<10000000,'ASC_RESPONSE_TOO_LARGE');
    return JSON.parse(raw);
  };
}

async function collect(get,path,params) {
  let url=new URL(path,ORIGIN);
  for(const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
  const output=[],seen=new Set(),ids=new Set();
  while(url) {
    validateURL(url,path);
    requireSafe(!seen.has(url.href)&&seen.size<100,'ASC_PAGINATION_REJECTED');
    seen.add(url.href);
    const page=await get(url);
    requireSafe(Array.isArray(page?.data),'ASC_RESPONSE_INVALID');
    for(const row of page.data) {
      requireSafe(typeof row.id==='string'&&!ids.has(row.id),'ASC_DUPLICATE_ID');
      ids.add(row.id);output.push({row,included:page.included??[]});
    }
    if(page.links?.next) {
      url=new URL(page.links.next);
      validateURL(url,path);
      if(params['filter[territory]']) requireSafe(url.searchParams.get('filter[territory]')===params['filter[territory]'],'ASC_TERRITORY_FILTER_MISSING');
    } else url=null;
  }
  return output;
}

export async function inspectJpyPricePoints(get) {
  const appURL=new URL('/v1/apps/'+APP_ID,ORIGIN);
  appURL.searchParams.set('fields[apps]','bundleId');
  const app=await get(appURL);
  requireSafe(app.data?.id===APP_ID&&app.data?.attributes?.bundleId===BUNDLE,'ASC_APP_MISMATCH');
  const products=(await collect(get,'/v1/apps/'+APP_ID+'/inAppPurchasesV2',{'fields[inAppPurchases]':'productId,inAppPurchaseType,state',limit:'200'})).map(x=>x.row);
  const chosen=EXPECTED.map(productId=>{
    const rows=products.filter(r=>r.attributes?.productId===productId);
    requireSafe(rows.length===1&&rows[0].attributes?.inAppPurchaseType==='CONSUMABLE'&&rows[0].attributes?.state==='APPROVED'&&/^\d+$/.test(rows[0].id),'ASC_EXISTING_CATALOG_MISMATCH');
    return rows[0];
  });
  const newProductsRegistered=products.filter(p=>FUTURE.includes(p.attributes?.productId)).length;
  const sets=[];
  for(const product of chosen) {
    const rows=await collect(get,'/v2/inAppPurchases/'+product.id+'/pricePoints',{'filter[territory]':'JPN',include:'territory','fields[inAppPurchasePricePoints]':'customerPrice,territory','fields[territories]':'currency',limit:'8000'});
    requireSafe(rows.length>0,'ASC_PRICE_POINTS_EMPTY');
    const values=new Set();
    for(const {row,included} of rows) {
      requireSafe(row.relationships?.territory?.data?.id==='JPN','ASC_TERRITORY_MISMATCH');
      const territory=included.find(x=>x.type==='territories'&&x.id==='JPN');
      requireSafe(territory?.attributes?.currency==='JPY','ASC_CURRENCY_MISMATCH');
      const value=Number(row.attributes?.customerPrice);
      requireSafe(typeof row.attributes?.customerPrice==='string'&&/^\d+(?:\.0+)?$/.test(row.attributes.customerPrice)&&Number.isSafeInteger(value)&&value>=0,'ASC_PRICE_FORMAT_INVALID');
      values.add(value);
    }
    sets.push(values);
  }
  const common=[...sets[0]].filter(p=>sets.every(s=>s.has(p))).sort((a,b)=>a-b);
  requireSafe(common.length>0,'ASC_NO_COMMON_PRICES');
  const candidates=CANDIDATES.map(jpy=>({jpy,existingProductsOfferingPoint:sets.filter(s=>s.has(jpy)).length,
    exactAcrossAllSeven:common.includes(jpy),nearestCommonLower:common.filter(p=>p<jpy).at(-1)??null,
    nearestCommonHigher:common.find(p=>p>jpy)??null}));
  return {referenceProductCount:chosen.length,newProductsRegistered,commonPointCount:common.length,candidates};
}
const safeErrors=/^(?:ASC_[A-Z_]+|ASC_HTTP_[1-5][0-9]{2})$/;
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  try {
    const report=await inspectJpyPricePoints(createGetter(process.env));
    console.log('Read-only Apple JPY price-point evidence: '+JSON.stringify(report));
  } catch(error) {
    // Never log raw Apple response, URLs, keys, IDs, tokens, or stack traces.
    console.error('Read-only Apple audit blocked: '+(safeErrors.test(error?.message??'')?error.message:'ASC_UNEXPECTED_ERROR'));
    process.exitCode=1;
  }
}
