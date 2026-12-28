// Caller-owned, ephemeral Auth-only check. No application API/RPC.
export const AUTH_ORIGIN='https://jhowxtdemlsmetcwhekr.supabase.co';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const valid=(u,expectedUid,email)=>u?.id===expectedUid&&u.email===email&&u.role==='authenticated'&&
 u.is_anonymous===false&&typeof u.email_confirmed_at==='string'&&u.email_confirmed_at.length>0&&
 !Object.keys(u.app_metadata??{}).some(k=>/owner|admin|moderator|grant|pilot|refund|operator|eligible/i.test(k));
export async function verifyDedicatedReviewPassword({email,password,expectedUid,publicKey,fetcher=fetch}={}){
 if(!uuid.test(expectedUid??'')||!/^mushiverse-review-18241-[a-z0-9-]+@example\.com$/.test(email??'')||
 typeof password!=='string'||password.length<6||typeof publicKey!=='string'||!publicKey.startsWith('sb_publishable_'))
  return {ok:false,reason:'configuration'};
 const call=(path,{method='GET',body,token}={})=>fetcher(AUTH_ORIGIN+path,{method,redirect:'error',credentials:'omit',cache:'no-store',
  headers:{apikey:publicKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 let token=null,verified=false,logout=false;
 try{
  const r=await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
  if(r.status!==200)return {ok:false,reason:'signin'};
  const signed=await r.json();token=typeof signed?.access_token==='string'?signed.access_token:null;
  if(!token)throw Error('missing session');
  if(valid(signed.user,expectedUid,email)){
   const u=await call('/auth/v1/user',{token});
   if(u.status===200)verified=valid(await u.json(),expectedUid,email);
  }
 }catch{}
 finally{
  password=null;
  if(token){
   try{const out=await call('/auth/v1/logout?scope=local',{method:'POST',token});logout=out.status===204||out.status===200}catch{}
   token=null;
  }
 }
 return {ok:verified&&logout,reason:verified&&logout?'verified':logout?'identity':'session_not_confirmed'};
}
