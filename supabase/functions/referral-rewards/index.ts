import {createClient} from "npm:@supabase/supabase-js@2.120.0";
import {referralSubject} from "./identity.mjs";
const cors={"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"authorization, apikey, content-type, x-client-info"};
const headers={...cors,"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"};
const respond=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers});
const codePattern=/^MV-[0-9A-F]{20}$/;
const validReasons=new Set(["invalid_request","unavailable","verification_required","verification_changed","already_used_identity","new_account_only","tutorial_required","rate_limited","invalid_code","self_referral","inviter_daily_limit","inviter_monthly_limit"]);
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
 if(request.method!=="POST")return respond({ok:false,reason:"invalid_request"},405);
 const token=request.headers.get("authorization")??"";
 if(!/^Bearer\s+\S+$/i.test(token))return respond({ok:false,reason:"verification_required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const openAt=Deno.env.get("MUSHIVERSE_REFERRAL_OPEN_AT"),secret=Deno.env.get("MUSHIVERSE_REFERRAL_IDENTITY_KEY");
 const opens=Date.parse(openAt??"");
 const enabled=Deno.env.get("MUSHIVERSE_REFERRAL_REWARDS_ENABLED")==="true";
 const enabled100=Deno.env.get("MUSHIVERSE_REFERRAL_100_ENABLED")==="true";
 // Fail closed until explicit production rollout, a stable dedicated HMAC secret,
 // approved retention/abuse policy, and deployed private RPC are all ready.
 if(!enabled||!url||!anon||!service||!Number.isFinite(opens)||Date.now()<opens||!secret||! /^[0-9a-f]{64}$/i.test(secret))
   return respond({ok:false,reason:"unavailable"},503);
 try{
  const client=createClient(url,anon,{global:{headers:{Authorization:token}}});
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user)return respond({ok:false,reason:"verification_required"},401);
  if(user.is_anonymous===true||!user.email_confirmed_at||!user.email)return respond({ok:false,reason:"verification_required"});
  let input:Record<string,unknown>;
  try{input=await requestBody(request);}catch{return respond({ok:false,reason:"invalid_request"},400);}
  const action=input.action;
  if(action!=="status"&&action!=="get_code"&&action!=="claim")return respond({ok:false,reason:"invalid_request"},400);
  const keys=Object.keys(input);
  const v2=input.protocol===2;
  if(keys.includes("protocol")&&!v2)return respond({ok:false,reason:"invalid_request"},400);
  const code=action==="claim"&&typeof input.code==="string"?input.code.trim().toUpperCase():null;
  const allowed=v2?keys.filter(k=>k!=="protocol"):keys;
  if(action==="claim"?(v2?allowed.some(k=>k!=="action"&&k!=="code"):keys.some(k=>k!=="action"&&k!=="code"))||!code||!codePattern.test(code):allowed.some(k=>k!=="action"))
   return respond({ok:false,reason:"invalid_request"},400);
  // Old app versions never receive 100 behind their 50-only UI. The hint
  // is not a promise of payout: the negotiated status must pass DB gates.
  if(enabled100&&!v2)return respond({ok:false,reason:"upgrade_required",protocol:2});
  if(v2&&!enabled100)return respond({ok:false,reason:"unavailable"});
  const subject=await referralSubject(user.email,secret);
  if(!subject)return respond({ok:false,reason:"verification_required"},403);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error:rpcError}=await admin.rpc(v2?"referral_rewards_100":"referral_rewards_v1",{p_user_id:user.id,p_action:action,p_code:code,p_open_at:new Date(opens).toISOString(),p_subject:subject});
  if(rpcError||!data||typeof data.ok!=="boolean")return respond({ok:false,reason:"unavailable"},503);
  if(data.ok===false)return respond({ok:false,reason:validReasons.has(data.reason)?data.reason:"unavailable"});
  // Return only the caller's own code/status or validated receipt. No IDs,
  // identities, balance or arbitrary data returned from the service RPC.
  if(action==="status"&&typeof data.eligible==="boolean"&&typeof data.claimed==="boolean"&&(data.code===null||typeof data.code==="string"&&codePattern.test(data.code)))
   return v2?(data.offer_reward===100?respond({ok:true,eligible:data.eligible,claimed:data.claimed,code:data.code,offerReward:100,protocol:2}):respond({ok:false,reason:"unavailable"},503)):respond({ok:true,eligible:data.eligible,claimed:data.claimed,code:data.code});
  if(action==="get_code"&&typeof data.code==="string"&&codePattern.test(data.code))return respond({ok:true,code:data.code});
  if(action==="claim"&&data.claimed===true&&typeof data.replayed==="boolean"&&(v2?(data.reward===100||data.replayed===true&&data.reward===50):data.reward===50))return respond({ok:true,claimed:true,replayed:data.replayed,reward:data.reward});
  return respond({ok:false,reason:"unavailable"},503);
 }catch{return respond({ok:false,reason:"unavailable"},503);}
});
