// Fixed public GitHub origin. Do not forward operator tokens, free text or author data.
let cached;
export async function progress(request=fetch,now=Date.now()){
  if(cached && now-cached.at<300000)return cached.value;
  const value={asOf:new Date(now).toISOString(),branches:{}};
  try{
    const res=await request('https://api.github.com/repos/zeazzi244-jpg/mushiverse/branches?per_page=100',{
      headers:{accept:'application/vnd.github+json','user-agent':'MushiverseConnect/0.2'},
      signal:AbortSignal.timeout(3000),redirect:'error'
    });
    if(!res.ok)throw Error('unavailable');
    const branches=await res.json();
    for(const key of ['main','dev/mushiverse-connect','dev/next-growth','dev/1.1.0-profile-social']){
      const sha=branches.find(b=>b.name===key)?.commit?.sha;
      value.branches[key]=/^[a-f0-9]{40}$/.test(sha)?sha:null;
    }
    if(!value.branches.main)throw Error('unavailable');
    cached={at:now,value};
    return value;
  }catch{return null;}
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
