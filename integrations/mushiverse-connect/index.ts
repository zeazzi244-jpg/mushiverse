import {handler} from './http.mjs';
import {progress,sales} from './sources.mjs';
async function enrich(snapshot:Record<string,unknown>,name:string){
  if(name==='mushiverse_development'||name==='mushiverse_report')snapshot.github=await progress();
  if(name==='mushiverse_report'||name==='mushiverse_billing')snapshot.sales=sales(Deno.env.get('MV_CONNECT_SALES'));
  return snapshot;
}
const issuer=Deno.env.get('MV_CONNECT_DISABLED')==='true' ? undefined : 'https://mushiverse-connect-consent.onrender.com';
const project='https://jhowxtdemlsmetcwhekr.supabase.co';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if(!key||Deno.env.get('SUPABASE_URL')!==project)throw Error('Invalid deployment');
async function database(name:string,args:unknown){
  if(!['mv_connect_read','mv_connect_exchange'].includes(name))throw Error('Disabled');
  const res=await fetch(project+'/rest/v1/rpc/'+name,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{apikey:key!,'Authorization':'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify(args)
  });
  if(!res.ok)throw Error('Unavailable');
  return await res.json();
}
// The emergency stop keeps only the readiness endpoint available.
const serve = issuer ? handler({database,issuer,enrich,log:(row:unknown)=>console.info(JSON.stringify(row))}) : null;
Deno.serve((request:Request)=>{
  if(serve)return serve(request);
  const health=request.method==='GET' && new URL(request.url).pathname.endsWith('/health');
  return Response.json(health?{service:'mushiverse-connect',ready:false,mode:'read-only'}:{error:'temporarily_unavailable'},
    {status:health?200:503,headers:{'Cache-Control':'no-store'}});
});
