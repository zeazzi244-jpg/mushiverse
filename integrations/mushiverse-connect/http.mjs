import {rpc,failure} from './operations.mjs';
export const base='https://jhowxtdemlsmetcwhekr.supabase.co/functions/v1/mushiverse-connect';
export const resource=base+'/mcp';
export const callback='https://chatgpt.com/connector_platform_oauth_redirect';
export const client='https://chatgpt.com/oauth/client.json';
export const scope='operations.read';
const utf8=new TextEncoder();
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const sha=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(value)));
const json=(value,status=200,headers={})=>new Response(value===null?null:JSON.stringify(value),{status,headers:{
  'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff',...headers}});
async function body(req){
  const reader=req.body?.getReader();
  if(!reader)return '';
  const buf=new Uint8Array(16384);let size=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    if(size+value.length>buf.length){await reader.cancel();throw Error('size');}
    buf.set(value,size);size+=value.length;
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,size));
}
export function handler({database,issuer,log=()=>{},clock=Date.now,enrich=async s=>s}){
  if(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(issuer))throw Error('Missing consent origin');
  const meta=base+'/resource';
  const denied=()=>json({error:'invalid_token'},401,{'WWW-Authenticate':'Bearer resource_metadata="'+meta+'", scope="'+scope+'"'});
  let minute=-1,calls=0;
  async function route(req,path){
    const origin=req.headers.get('origin');
    if(origin&&origin!=='https://chatgpt.com'&&origin!==issuer)return json(null,403);
    if(req.method==='GET'&&path==='/resource')return json({
      resource,authorization_servers:[issuer],scopes_supported:[scope],bearer_methods_supported:['header']
    });
    if(req.method==='GET'&&path==='/health')return json({service:'mushiverse-connect',ready:true,mode:'read-only'});
    if(!['/mcp','/token'].includes(path))return json(null,404);
    if(req.method!=='POST')return json(null,405,{Allow:'POST'});
    const bucket=Math.floor(clock()/60000);
    if(bucket!==minute){minute=bucket;calls=0;}
    if(++calls>180)return json(null,429,{'Retry-After':'60'});
    if(Number(req.headers.get('content-length'))>16384)return json(null,413);
    const type=req.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if(path==='/token'){
      if(type!=='application/x-www-form-urlencoded')return json(null,415);
      const p=new URLSearchParams(await body(req));
      if([...p.keys()].some(k=>p.getAll(k).length!==1)||p.get('client_id')!==client||p.get('redirect_uri')!==callback||
        p.get('resource')!==resource||p.get('grant_type')!=='authorization_code'||(p.has('scope')&&p.get('scope')!==scope)||
        !/^[a-f0-9]{64}$/.test(p.get('code')||'')||!/^[A-Za-z0-9._~-]{43,128}$/.test(p.get('code_verifier')||''))
        return json({error:'invalid_request'},400);
      const challenge=btoa(String.fromCharCode(...await sha(p.get('code_verifier')))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
      const token=hex(crypto.getRandomValues(new Uint8Array(32)));
      const ok=await database('mv_connect_exchange',{p_code:p.get('code'),p_challenge:challenge,p_digest:hex(await sha(token))});
      return ok===true?json({access_token:token,token_type:'Bearer',expires_in:900,scope}):json({error:'invalid_grant'},400);
    }
    const token=/^Bearer ([a-f0-9]{64})$/i.exec(req.headers.get('authorization')||'')?.[1];
    if(!token)return denied();
    if(type!=='application/json')return json(null,415);
    let msg;
    try{msg=JSON.parse(await body(req));}catch{return json(failure(null,-32700,'Parse error'),400);}
    if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string'||(msg.params!==undefined&&
      (!msg.params||typeof msg.params!=='object'||Array.isArray(msg.params)))||
      ('id' in msg&&typeof msg.id!=='string'&&!Number.isSafeInteger(msg.id)))return json(failure(null,-32600,'Invalid request'),400);
    const {id,method,params={}}=msg;
    const version=req.headers.get('mcp-protocol-version')||'2025-03-26';
    const modern=version==='2026-07-28',metaVersion=params._meta?.['io.modelcontextprotocol/protocolVersion'];
    if((modern||metaVersion)&&(version!==metaVersion||req.headers.get('mcp-method')!==method||
      (method==='tools/call'&&req.headers.get('mcp-name')!==params.name)))return json(failure(id??null,-32020,'HeaderMismatch'),400);
    const session=await database('mv_connect_read',{p_digest:hex(await sha(token)),
      p_snapshot:'id' in msg&&method==='tools/call'&&params.name!=='mushiverse_catalogue'});
    if(session?.limited)return json(null,429,{'Retry-After':'60'});
    if(session?.authorized!==true)return denied();
    if(!('id' in msg))return json(null,202);
    const snapshot=session.snapshot&&method==='tools/call'?
      await enrich(session.snapshot,params.name):session.snapshot;
    const reply=rpc(msg,version,snapshot);
    return json(reply,modern&&reply.error?.code===-32601?404:reply.error?.code===-32022?400:200);
  }
  return async req=>{
    const url=new URL(req.url);
    const path=url.pathname.replace(/^\/(?:functions\/v1\/)?mushiverse-connect(?=\/)/,'');
    let response;
    try{response=url.search?json(null,400):await route(req,path);}
    catch{response=json({error:'temporarily_unavailable'},503);}
    log({route:['/resource','/health','/mcp','/token'].includes(path)?path:'other',status:response.status});
    return response;
  };
}
