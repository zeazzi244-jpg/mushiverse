import {createClient} from "npm:@supabase/supabase-js@2.120.0";
const cors={"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"authorization, apikey, content-type, x-client-info"};
const headers={...cors,"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"};
const respond=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers});
const codePattern=/^MF-[A-F0-9]{32}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const pairActions=new Set(["accept","reject","cancel","remove","block","unblock"]);
async function requestBody(request:Request) {
 const size=request.headers.get("content-length");
 if(size!==null&&(!/^\d{1,3}$/.test(size)||Number(size)>512))throw Error("size");
 const reader=request.body?.getReader();if(!reader)throw Error("body");
 const chunks:Uint8Array[]=[];let length=0;
 try {while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>512){await reader.cancel();throw Error("size");}chunks.push(value);}}finally{reader.releaseLock();}
 if(size!==null&&Number(size)!==length)throw Error("length");
 const bytes=new Uint8Array(length);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 if(!data||typeof data!=="object"||Array.isArray(data))throw Error("body");
 return data as Record<string,unknown>;
}

Deno.serve(async(request:Request)=>{
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(request.method!=="POST")return respond({ok:false,reason:"invalid"},405);
 const token=request.headers.get("authorization")??"";
 if(!/^Bearer\s+\S+$/i.test(token))return respond({ok:false,reason:"unavailable"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(Deno.env.get("MUSHIVERSE_MUTUAL_FRIENDS_ENABLED")!=="true"||!url||!anon||!service)return respond({ok:false,reason:"unavailable"},503);
 try{
  const client=createClient(url,anon,{global:{headers:{Authorization:token}}});
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user||user.is_anonymous===true||!user.email_confirmed_at||user.app_metadata?.mushiverse_friends_eligible!==true)return respond({ok:false,reason:"unavailable"});
  const input=await requestBody(request),action=input.action;
  if(typeof action!=="string"||!["status","join","leave","search","request",...pairActions].includes(action))return respond({ok:false,reason:"invalid"},400);
  const pair=pairActions.has(action),requesting=action==="request"||action==="search";
  if(Object.keys(input).some(k=>k!=="action"&&!(pair&&k==="pair")&&!(requesting&&k==="code"))
     ||pair&&(typeof input.pair!=="string"||!uuidPattern.test(input.pair))
     ||requesting&&(typeof input.code!=="string"||!codePattern.test(input.code)))return respond({ok:false,reason:"invalid"},400);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error:rpcError}=await admin.rpc("mutual_friends_v1",{p_uid:user.id,p_action:action,p_code:requesting?input.code:null,p_pair:pair?input.pair:null});
  if(rpcError||!data||typeof data.ok!=="boolean")return respond({ok:false,reason:"unavailable"},503);
  if(!data.ok)return respond({ok:false,reason:["invalid","exists","self","rate_limited"].includes(data.reason)?data.reason:"unavailable"});
  if(action==="search"&&data.found===true)return respond({ok:true,found:true});
  if(typeof data.joined!=="boolean"||!(data.code===null||typeof data.code==="string"&&codePattern.test(data.code))||!Number.isSafeInteger(data.count)||!Number.isSafeInteger(data.pending)||!Array.isArray(data.rows))return respond({ok:false,reason:"unavailable"},503);
  const rows=data.rows.filter((r:Record<string,unknown>)=>typeof r.id==="string"&&uuidPattern.test(r.id)&&["pending","accepted","blocked"].includes(String(r.state))&&["incoming","outgoing"].includes(String(r.direction))).map((r:Record<string,unknown>)=>({id:r.id,state:r.state,direction:r.direction,label:String(r.id).slice(0,8)}));
  return respond({ok:true,joined:data.joined,code:data.code,count:data.count,pending:data.pending,rows});
 }catch{return respond({ok:false,reason:"unavailable"},503);}
});