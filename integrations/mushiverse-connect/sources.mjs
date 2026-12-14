// Fixed public GitHub origin. Do not forward operator tokens, free text or author data.
const repo='https://api.github.com/repos/zeazzi244-jpg/mushiverse';
const approvedBranches=[
  'main','dev/mushiverse-connect','dev/battle-first-navigation','dev/next-growth','dev/1.1.0-profile-social'
];
let cached,inFlight;
async function readGithub(request,path){
  try{
    const res=await request(repo+path,{
      headers:{accept:'application/vnd.github+json','user-agent':'MushiverseConnect/0.2'},
      signal:AbortSignal.timeout(3000),redirect:'error'
    });
    return res.ok?await res.json():null;
  }catch{return null;}
}
async function fetchProgress(request,now){
  const [branches,pull]=await Promise.all([
    Promise.all(approvedBranches.map(async name=>{
      const b=await readGithub(request,'/branches/'+encodeURIComponent(name));
      const sha=b?.commit?.sha;
      return [name,b?.name===name&&/^[a-f0-9]{40}$/.test(sha)?sha:null];
    })),
    readGithub(request,'/pulls/61')
  ]);
  const pullRequest61=pull?.number===61&&['open','closed'].includes(pull?.state)&&
    typeof pull?.draft==='boolean'&&typeof pull?.merged==='boolean'&&!(pull.state==='open'&&pull.merged)
    ?{number:61,state:pull.state,draft:pull.draft,merged:pull.merged}:null;
  return branches.some(([,sha])=>sha)||pullRequest61
    ?{asOf:new Date(now).toISOString(),branches:Object.fromEntries(branches),pullRequest61}
    :null;
}
export async function progress(request=fetch,now=Date.now()){
  if(request!==fetch)return fetchProgress(request,now);
  if(cached&&now>=cached.at&&now-cached.at<600000)return cached.value;
  if(inFlight)return inFlight;
  inFlight=fetchProgress(request,now).then(value=>{
    // Keep the same cache window when GitHub is down to avoid exhausting its unauthenticated rate limit.
    cached={at:now,value};return value;
  }).finally(()=>{inFlight=null;});
  return inFlight;
}

// Optional private aggregates from summarize-apple-japan-sales.py --worldwide.
// Never infer a country, currency, conversion rate or amount from a coin pack.
function currencies(obj){
  if(!obj||typeof obj!=='object'||!Object.keys(obj).length)throw Error();
  const out={};
  for(const [ccy,amount] of Object.entries(obj)){
    if(!/^[A-Z]{3}$/.test(ccy)||typeof amount!=='string'||!/^[-]?\d{1,15}(?:\.\d{1,9})?$/.test(amount))throw Error();
    out[ccy]=amount;
  }
  return out;
}
export function sales(raw){
  const result={day:null,week:null,month:null};
  if(!raw)return result;
  try{
    const exports=JSON.parse(raw);
    for(const name of Object.keys(result)){
      const row=exports[name];
      if(!row?.has_matching_rows||!Array.isArray(row.alerts)||row.alerts.length)continue;
      if(!Array.isArray(row.period)||row.period.length!==2||!row.period.every(x=>
        typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&new Date(x).toISOString().startsWith(x)))continue;
      const [a,b]=row.period;
      const days=(Date.parse(b)-Date.parse(a))/86400000+1;
      if(days<1||name==='day'&&days!==1||name==='week'&&days!==7||
         name==='month'&&(!a.endsWith('-01')||a.slice(0,7)!==b.slice(0,7)))continue;
      const customer=currencies(row.customer_net_by_currency);
      const proceeds=currencies(row.proceeds_net_by_currency);
      const countries=row.countries.map(c=>{
        if(!/^[A-Z]{2}$/.test(c.country))throw Error();
        return {country:c.country,customer:currencies(c.customer_net_by_currency),proceeds:currencies(c.proceeds_net_by_currency)};
      });
      if(!countries.length)continue;
      const targetGapJPY=name==='month'&&Object.keys(customer).length===1&&/^-?\d{1,12}$/.test(customer.JPY)?
        Math.max(0,1000000-Number(customer.JPY)):null;
      result[name]={period:row.period,customer,proceeds,countries,targetGapJPY};
    }
  }catch{return {day:null,week:null,month:null};}
  return result;
}
