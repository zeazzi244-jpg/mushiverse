import {createPrivateKey,sign} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const URL_BASE='https://api.appstoreconnect.apple.com/v1/salesReports';
const limits={compressed:8*1024*1024,raw:32*1024*1024};
const freq={day:'DAILY',week:'WEEKLY',month:'MONTHLY'};
const dateOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');

export function makeToken({keyId,issuer,key},now=Math.floor(Date.now()/1000)){
 if(!/^[A-Z0-9]{10}$/.test(keyId)||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(issuer))throw Error('Invalid dedicated Sales and Reports key metadata');
 let privateKey;
 try{privateKey=createPrivateKey(key)}catch{throw Error('Invalid dedicated Sales and Reports private key')}
 if(privateKey.asymmetricKeyType!=='ec'||privateKey.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Expected a P-256 Apple key');
 const body=b64({alg:'ES256',kid:keyId,typ:'JWT'})+'.'+b64({iss:issuer,iat:now,exp:now+300,aud:'appstoreconnect-v1'});
 return body+'.'+sign('sha256',Buffer.from(body),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
export function reportURL(kind,vendor,date){
 if(!Object.hasOwn(freq,kind)||!/^[0-9]{5,20}$/.test(vendor)||!dateOK(date))throw Error('Invalid report period or vendor number');
 const url=new URL(URL_BASE);
 for(const [key,value] of Object.entries({frequency:freq[kind],reportType:'SALES',reportSubType:'SUMMARY',vendorNumber:vendor,version:'1_0',reportDate:date}))url.searchParams.set('filter['+key+']',value);
 return url;
}
async function limitedBody(response){
 if(!response.body)throw Error('Missing Apple report body');
 const chunks=[];let n=0;
 const reader=response.body.getReader();
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limits.compressed){await reader.cancel();throw Error('Apple report exceeds compressed size limit')}chunks.push(value)}}finally{reader.releaseLock()}
 const zipped=Buffer.concat(chunks);
 if(zipped.length<3||zipped[0]!==0x1f||zipped[1]!==0x8b)throw Error('Expected gzip Apple report');
 try{return gunzipSync(zipped,{maxOutputLength:limits.raw})}catch{throw Error('Invalid or oversized Apple gzip report')}
}
function summarize(tsv,parent){
 const dir=mkdtempSync(join(tmpdir(),'mv-sales-'));
 try{
  const path=join(dir,'report.tsv');writeFileSync(path,tsv,{mode:0o600});
  const script=fileURLToPath(new URL('./summarize-apple-japan-sales.py',import.meta.url));
  // The existing audited parser receives no signing key or token.
  const r=spawnSync('python3',[script,path,'--parent',parent,'--worldwide'],{encoding:'utf8',timeout:20000,maxBuffer:2*1024*1024,env:{PATH:process.env.PATH??'/usr/bin:/bin',LC_ALL:'C.UTF-8'}});
  if(r.status!==0)throw Error('Apple summary report rejected by parser');
  return JSON.parse(r.stdout);
 }finally{rmSync(dir,{recursive:true,force:true})}
}
function matchesPeriod(kind,date,period){
 if(!Array.isArray(period)||period.length!==2||!period.every(dateOK))return false;
 const [a,b]=period,days=(Date.parse(b)-Date.parse(a))/86400000+1;
 if(date<a||date>b)return false;
 if(kind==='day')return a===date&&b===date;
 if(kind==='week')return days===7;
 const next=new Date(Date.parse(a));next.setUTCMonth(next.getUTCMonth()+1);
 return a.endsWith('-01')&&Date.parse(b)===next.getTime()-86400000;
}
export async function fetchSales({vendor,parent,credentials,dates},request=fetch){
 if(typeof parent!=='string'||!parent.trim()||parent.length>256)throw Error('Missing App Store app SKU');
 const result={day:null,week:null,month:null};
 for(const kind of Object.keys(result)){
  const date=dates[kind];if(date==null)continue;
  const url=reportURL(kind,vendor,date);
  let response;
  try{response=await request(url,{method:'GET',headers:{authorization:'Bearer '+makeToken(credentials),accept:'application/a-gzip'},redirect:'error',signal:AbortSignal.timeout(30000)})}catch{throw Error('Apple sales request unavailable ('+kind+')')}
  if(response.status===404){await response.body?.cancel();continue}
  if(!response.ok){await response.body?.cancel();throw Error('Apple sales request rejected ('+kind+', HTTP '+response.status+')')}
  const summary=summarize(await limitedBody(response),parent);
  if(!summary.has_matching_rows)continue;
  if(!matchesPeriod(kind,date,summary.period))throw Error('Apple report period mismatch ('+kind+')');
  if(summary.alerts?.length)throw Error('Apple report requires review ('+kind+')');
  result[kind]=summary;
 }
 return result;
}

async function main(){
 // File path only: private material must never be accepted as an argument or printed.
 const {ASC_SALES_KEY_FILE,ASC_SALES_KEY_ID,ASC_SALES_ISSUER_ID,ASC_SALES_VENDOR_NUMBER,ASC_SALES_APP_SKU,ASC_SALES_DAY,ASC_SALES_WEEK,ASC_SALES_MONTH}=process.env;
 const dates={day:ASC_SALES_DAY,week:ASC_SALES_WEEK,month:ASC_SALES_MONTH};
 if(!ASC_SALES_KEY_FILE||!ASC_SALES_KEY_ID||!ASC_SALES_ISSUER_ID||!ASC_SALES_VENDOR_NUMBER||!ASC_SALES_APP_SKU||!Object.values(dates).some(Boolean))throw Error('Configure dedicated Sales and Reports credentials, vendor, app SKU and report dates');
 let key;try{key=readFileSync(ASC_SALES_KEY_FILE)}catch{throw Error('Cannot read dedicated key file')}
 const data=await fetchSales({vendor:ASC_SALES_VENDOR_NUMBER,parent:ASC_SALES_APP_SKU,credentials:{keyId:ASC_SALES_KEY_ID,issuer:ASC_SALES_ISSUER_ID,key},dates});
 process.stdout.write(JSON.stringify(data)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
