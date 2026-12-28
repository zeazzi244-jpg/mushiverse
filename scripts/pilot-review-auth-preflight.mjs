// Server-side, review-only preflight. CLI performs GET only. Mutation routine is
// dependency-injected and has NO executable CLI or production workflow.
// No secret, private email, password, session token or response body is logged.
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {apple} from './restore-ios-signing.mjs';
import {auditBetaReview,auditGeneralReviewContact,APP,BUILD,BUILD_ID} from './check-pilot-beta-review-18241.mjs';
export const PROJECT='jhowxtdemlsmetcwhekr',ORIGIN='https://'+PROJECT+'.supabase.co',
 BRANCH='dev/rikuto2-pilot-review-auth-preflight-18241-20261228';
const checked=(v,msg)=>{if(!v)throw Error(msg)};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function selectExistingServerKey(env=process.env){
 // Only consume already-configured runner secrets, never query or export secret values.
 // A management access token is NOT an Auth Admin key.
 const key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SERVICE_KEY;
 return typeof key==='string'&&key.length>0?key:null;
}
export function getShippedPublicKey(html){
 const key=html.match(/const KEY\s*=\s*['"]([^'"]+)['"]/)?.[1];
 checked(html.includes("const SUPABASE_URL='"+ORIGIN+"'"),'PROJECT_MISMATCH');
 checked(typeof key==='string','SHIPPED_PUBLIC_KEY_MISSING');
 if(key.startsWith('sb_publishable_'))return key;
 try{
  const claims=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString());
  checked(claims.role==='anon'&&claims.ref===PROJECT,'NOT_PUBLIC_KEY');
  return key;
 }catch{throw Error('NOT_PUBLIC_KEY')}
}
function headers(key,token=null){
 checked(typeof key==='string'&&key.length>0,'MISSING_KEY');
 const h={apikey:key,'content-type':'application/json'};
 if(token)h.Authorization='Bearer '+token;
 else if(key.startsWith('eyJ'))h.Authorization='Bearer '+key;
 return h;
}
async function authRequest(fetcher,key,path,{method='GET',body,token}={}){
 checked(/^\/auth\/v1\/(?:settings|admin\/users(?:\/[0-9a-f-]{36})?|token\?grant_type=password|user|logout\?scope=local)$/.test(path),'AUTH_ENDPOINT_DENIED');
 const r=await fetcher(ORIGIN+path,{method,headers:headers(key,token),redirect:'error',signal:AbortSignal.timeout(15000),...(body?{body:JSON.stringify(body)}:{})});
 let data=null;try{data=await r.json()}catch{}
 return {status:r.status,data};
}
export async function probeAuth({fetcher=fetch,serverKey=null,publicKey}={}){
 const settings=await authRequest(fetcher,publicKey,'/auth/v1/settings');
 const result={project:PROJECT,publicSettingsReadable:settings.status===200,emailAuthEnabled:settings.status===200&&settings.data?.external?.email===true,
  serverSecretAvailable:typeof serverKey==='string'&&serverKey.length>0,authAdminVerified:false};
 if(result.serverSecretAvailable){
  // A random unused ID cannot retrieve a real user's personal information.
  const unknown=randomUUID(),r=await authRequest(fetcher,serverKey,'/auth/v1/admin/users/'+unknown);
  result.authAdminVerified=r.status===404&&['user_not_found','not_found'].includes(r.data?.error_code??r.data?.code);
  result.adminStatus=r.status;
 }
 return result;
}
const ordinary=(u,email)=>u&&uuid.test(u.id)&&u.email===email&&u.role==='authenticated'&&u.is_anonymous!==true&&
 !!u.email_confirmed_at&&u.app_metadata?.mushiverse_review_build===BUILD&&u.app_metadata?.mushiverse_friends_eligible===false&&
 !Object.keys(u.app_metadata??{}).some(k=>/admin|owner|moderator|grant|pilot|operator/i.test(k));
export function credentialPair(random=randomBytes){
 // RFC reserved example.com only, no mail is sent by admin.createUser.
 // Never use a real person's mailbox/password or put these values anywhere except
 // ephemeral process memory and the intended two authenticated API request bodies.
 const email='mushiverse-review-'+BUILD+'-'+random(12).toString('hex')+'@example.com';
 const password='Rv9!'+random(32).toString('base64url');
 checked(/^mushiverse-review-18241-[a-f0-9]{24}@example\.com$/.test(email)&&password.length>=40,'REVIEW_IDENTITY_INVALID');
 return {email,password};
}
// No CLI can invoke this. A future supervised workflow must implement and
// verify both server-side snapshots and the one exact Apple metadata write.
export async function provisionReviewCredential({approved=false,preflight,expectedProtected,assertProtected,fetcher=fetch,serverKey,publicKey,
  registerAppleReviewCredential,random}={}){
 checked(approved===true&&preflight?.authAdminVerified===true&&preflight?.emailAuthEnabled===true&&
  preflight?.project===PROJECT&&typeof expectedProtected==='string'&&typeof assertProtected==='function'&&
  typeof registerAppleReviewCredential==='function','REVIEW_PROVISION_NOT_AUTHORIZED');
 checked(await assertProtected({phase:'before',expected:expectedProtected})===true,'PROTECTED_STATE_UNVERIFIED');
 const {email,password}=credentialPair(random);
 // Admin endpoint only; never invoke application signup or coin/card RPC.
 const created=await authRequest(fetcher,serverKey,'/auth/v1/admin/users',{method:'POST',body:{email,password,email_confirm:true,
  app_metadata:{mushiverse_review_build:BUILD,mushiverse_friends_eligible:false}}});
 checked(created.status===200||created.status===201,'REVIEW_CREATE_FAILED');
 const u=created.data?.user??created.data;
 checked(ordinary(u,email),'REVIEW_IDENTITY_NOT_ORDINARY');
 checked(await assertProtected({phase:'after-create',expected:expectedProtected,newUid:u.id})===true,'PROTECTED_STATE_CHANGED');
 const signed=await authRequest(fetcher,publicKey,'/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
 const token=signed.data?.access_token;
 checked(signed.status===200&&typeof token==='string'&&signed.data?.user?.id===u.id,'REVIEW_SIGNIN_FAILED');
 // Verify actual server user binding, then revoke only our own test session.
 try{
  const verified=await authRequest(fetcher,publicKey,'/auth/v1/user',{token});
  checked(verified.status===200&&verified.data?.id===u.id&&ordinary(verified.data,email),'REVIEW_USER_VERIFY_FAILED');
 }finally{
  const out=await authRequest(fetcher,publicKey,'/auth/v1/logout?scope=local',{method:'POST',token});
  checked(out.status===204||out.status===200,'REVIEW_TEST_SESSION_REVOKE_FAILED');
 }
 checked(await assertProtected({phase:'after-signin',expected:expectedProtected,newUid:u.id})===true,'PROTECTED_STATE_CHANGED');
 // Register credential in exact intended Apple beta review resource only.
 // It MUST NOT persist credentials into logs, files, artifacts or GitHub inputs.
 checked(await registerAppleReviewCredential({build:BUILD,buildId:BUILD_ID,email,password})===true,'REVIEW_METADATA_HANDOFF_FAILED');
 return {created:true,signinVerified:true,ownTestSessionRevoked:true,registeredInApple:true,protectedStateVerified:true};
}
export async function probeAppleReviewResource({get=apple}={}){
 const read=p=>get(p,'GET');
 let detail;
 try{detail=(await read('apps/'+APP+'/betaAppReviewDetail?fields%5BbetaAppReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactPhone%2CcontactEmail%2CdemoAccountRequired')).data}
 catch(e){if(!/HTTP 404$/.test(String(e?.message)))throw e}
 return {betaReviewResourceExists:!!detail?.id,metadataContactPresent:!!detail?.attributes?.contactEmail};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  checked(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/'+BRANCH&&process.env.GITHUB_EVENT_NAME==='push','WRONG_PREFLIGHT_BRANCH');
  const publicKey=getShippedPublicKey(readFileSync('index.html','utf8'));
  const auth=await probeAuth({serverKey:selectExistingServerKey(),publicKey});
  auth.protectedAuditCredentialConfigured=Boolean(process.env.SUPABASE_ACCESS_TOKEN||process.env.SUPABASE_DB_URL||process.env.SUPABASE_DB_PASSWORD);
  const review=await auditBetaReview({uploadVerified:process.env.PILOT_UPLOAD_VERIFIED==='true'});
  const contact=await auditGeneralReviewContact();
  const resource=await probeAppleReviewResource();
  console.log(JSON.stringify({auth,apple:{...review,contact,resource}}));
  console.log('GET ONLY. No account, credential, review, group, invite or metadata changed.');
 }catch(e){
  const code=/^[A-Z_]+$/.test(String(e?.message))?e.message:'PREFLIGHT_BLOCKED';
  console.error(code);process.exitCode=1;
 }
}
