import {createClient} from "npm:@supabase/supabase-js@2.120.0";
import {friendDuel} from "./controller.mjs";
const cors={"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"authorization, apikey, content-type, x-client-info"};
const headers={...cors,"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"};
const respond=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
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
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),token=request.headers.get("authorization")??"";
 if(Deno.env.get("MUSHIVERSE_FRIEND_DUEL_ENABLED")!=="true"||Deno.env.get("MUSHIVERSE_MUTUAL_FRIENDS_ENABLED")!=="true"||!url||!anon||!service||!/^Bearer\s+\S+$/i.test(token))return respond({ok:false,reason:"unavailable"},503);
 try {
  const client=createClient(url,anon,{global:{headers:{Authorization:token}}});
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user||user.is_anonymous===true||!user.email_confirmed_at||user.app_metadata?.mushiverse_friends_eligible!==true)return respond({ok:false,reason:"unavailable"});
  const input=await requestBody(request);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  return respond(await friendDuel(async (args:Record<string,unknown>)=>{const {data,error}=await admin.rpc("friend_duel_v1",args);if(error)throw Error("RPC failed");return data},user.id,input));
 } catch {return respond({ok:false,reason:"unavailable"},503);}
});
