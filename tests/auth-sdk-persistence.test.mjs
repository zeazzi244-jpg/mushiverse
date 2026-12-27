import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
const storageSource = read('js/auth-session-storage.js');
const sdk = read('assets/vendor/supabase/supabase.js');
const html = read('index.html');
const config = JSON.parse(read('capacitor.config.json'));
const swift = read('ios/App/App/MushiverseBridgeViewController.swift');
const endpoint = 'https://fixture.invalid';
const KEY = 'sb-jhowxtdemlsmetcwhekr-auth-token';
const flowId = 'testflow_12345678';
const flowIndex = KEY+'-flows-code-verifier';
const flowKey = KEY+'-flow-'+flowId+'-code-verifier';
const start = html.indexOf('async function backendFetch(input,options={}){');
const end = html.indexOf('\nlet db;',start);
assert.ok(start>=0 && end>start);
const transport=html.slice(start,end);
const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const sess = (id, expiry, label) => ({access_token:'synthetic-access-'+label,
  refresh_token:'synthetic-refresh-'+label, token_type:'bearer',
  expires_at:expiry,expires_in:3600,user:{id,aud:'authenticated',role:'authenticated'}});
function fixture() {
  const keychain = new Map(), legacy = new Map();
  const flags = {protectedData:true,online:true,mode:'ok'};
  const tracked = [];
  let now = Date.now(), calls = 0, nextLabel=0;
  class FakeDate extends Date { static now(){return now;} }
  const bridge = {
    async readSession({key}) {
      if(!flags.protectedData)throw Error('temporary protected storage failure');
      return !keychain.has(key)?{state:'missing'}:keychain.get(key)===null?
        {state:'forgotten'}:{state:'value',value:keychain.get(key)};
    },
    async storeSession({key,value}) {
      if(!flags.protectedData)throw Error('temporary protected storage failure');
      keychain.set(key,value);
    },
    async forgetSession({key}) {
      if(!flags.protectedData)throw Error('temporary protected storage failure');
      keychain.set(key,null);
    }
  };
  const legacyStorage = {getItem:key=>legacy.get(key)??null, removeItem:key=>legacy.delete(key)};
  const reopen = async (fullClient=false) => {
    // Each reopen is a distinct JavaScript process. Only app-local Keychain
    // and same-origin legacy storage survive, as in binary replacement.
    const c={window:{},console:{log(){},warn(){},error(){}},
      URL,URLSearchParams,Headers,Response,Request,AbortController,TextEncoder,TextDecoder,
      Date:FakeDate, SUPABASE_URL:endpoint,
      setInterval:()=>({unref(){}}),clearInterval:()=>{},
      setTimeout(fn,ms,...args){
        // Keep API deadlines cancellable; accelerate only SDK's retry sleep.
        if(ms===12000||ms===45000)return setTimeout(fn,ms,...args);
        return setTimeout(()=>{if(ms>0)now+=ms;fn(...args)},0);
      },clearTimeout,
      fetch:async(input,opts)=>{
        calls++;
        if(!flags.online)throw new TypeError('simulated transport interruption');
        const url=String(input);
        if(!url.startsWith(endpoint+'/auth/v1/'))throw Error('unexpected URL');
        if(url.includes('/logout'))return new Response(null,{status:204});
        if(url.includes('grant_type=password'))return Response.json(sess(B,Math.floor(now/1000)+3600,'login-B'));
        if(!url.includes('grant_type=refresh_token'))throw Error('unexpected auth operation');
        if(flags.mode==='rate')return new Response('{"code":"over_request_rate_limit"}',{status:429,headers:{'Retry-After':'60','content-type':'application/json'}});
        if(flags.mode==='revoked')return new Response('{"code":"refresh_token_not_found","message":"Invalid Refresh Token"}',{status:400,headers:{'content-type':'application/json','x-supabase-api-version':'2024-01-01'}});
        const refresh=JSON.parse(opts.body).refresh_token;
        if(flags.refreshGate)await flags.refreshGate();
        return Response.json(sess(refresh.includes('login-B')?B:A,Math.floor(now/1000)+3600,'refreshed-'+(++nextLabel)));
      }};
    vm.createContext(c);
    vm.runInContext(storageSource,c);
    vm.runInContext(sdk,c);
    vm.runInContext(transport,c);
    const opts = c.window.mushiverseAuthSession.authOptions({Capacitor:{
      getPlatform:()=> 'ios', isNativePlatform:()=>true,
      Plugins:{MushiverseAuthStorage:bridge}
    },localStorage:legacyStorage});
    assert.equal(opts.persistSession,true);assert.equal(opts.autoRefreshToken,true);
    const auth = fullClient ? c.supabase.createClient(endpoint,'synthetic-public-key',{
      auth:{...opts,detectSessionInUrl:false},global:{fetch:c.backendFetch},realtime:{transport:class FixtureSocket {}}
    }).auth : new c.supabase.GoTrueClient({...opts,url:endpoint+'/auth/v1',
      headers:{},fetch:c.backendFetch,detectSessionInUrl:false});
    tracked.push(auth);
    await auth.initialize();
    return {auth,opts};
  };
  return {keychain,legacy,flags,reopen,calls:()=>calls,now:()=>now,
    advance(ms){now+=ms},dispose:async()=>{for(const client of tracked)await client.dispose()}};
}
test('real bundled SDK: stored session migrates and survives app restart and binary update',async()=>{
  const f=fixture();
  try{
    f.legacy.set(KEY,JSON.stringify(sess(A,Math.floor(f.now()/1000)+3600,'original')));
    f.legacy.set('synthetic-wallet-A','unchanged');
    let {auth}=await f.reopen();
    assert.equal((await auth.getSession()).data.session.user.id,A);
    await auth.dispose();
    assert.equal(f.legacy.has(KEY),false);
    assert.ok(f.keychain.get(KEY));
    // Different webview process and deliberately different empty legacy storage.
    f.legacy.delete(KEY);f.flags.online=false;
    ({auth}=await f.reopen());
    assert.equal((await auth.getSession()).data.session.user.id,A);
    assert.equal(f.calls(),0);
    assert.equal(f.legacy.get('synthetic-wallet-A'),'unchanged');
  }finally{await f.dispose()}
});
test('real bundled SDK: rate-limited expired refresh remains stored and recovers',async()=>{
  const f=fixture();
  try{
    f.keychain.set(KEY,JSON.stringify(sess(A,Math.floor(f.now()/1000)-60,'expired')));
    f.flags.mode='rate';
    const {auth}=await f.reopen();
    const result=await auth.getSession();
    assert.equal(result.data.session,null);
    assert.notEqual(f.keychain.get(KEY),null,'HTTP 429 must not tombstone the refresh token');
    assert.equal(result.error.name,'AuthRetryableFetchError');
    assert.equal(JSON.parse(f.keychain.get(KEY)).user.id,A);
    assert.equal(f.calls(),1); // no actual HTTP resends during the cooldown
    f.advance(180000);f.flags.mode='ok';
    const recovered=await auth.getSession();
    assert.equal(recovered.error,null);
    assert.equal(recovered.data.session.user.id,A);
    assert.notEqual(JSON.parse(f.keychain.get(KEY)).refresh_token,'synthetic-refresh-expired');
  }finally{await f.dispose()}
});
test('real bundled SDK: reboot protection and offline refresh cannot erase the stored owner',async()=>{
  const f=fixture();
  try{
    f.keychain.set(KEY,JSON.stringify(sess(A,Math.floor(f.now()/1000)-60,'expired')));
    f.flags.protectedData=false;f.flags.online=false;
    const {auth}=await f.reopen();
    await assert.rejects(auth.getSession(),/temporary protected storage failure/);
    assert.ok(f.keychain.get(KEY));
    f.flags.protectedData=true;
    let result=await auth.getSession();
    assert.equal(result.data.session,null);
    assert.equal(result.error.name,'AuthRetryableFetchError');
    assert.ok(f.keychain.get(KEY));
    // Foreground/reconnect triggers a new getSession; SDK cooldown observed.
    f.advance(120000);f.flags.online=true;
    result=await auth.getSession();
    assert.equal(result.data.session.user.id,A);
    assert.ok(f.keychain.get(KEY));
  }finally{await f.dispose()}
});
test('real bundled SDK: invalid refresh is cleared, PKCE flow cleanup succeeds and account can change',async()=>{
  const f=fixture();
  try{
    f.keychain.set(KEY,JSON.stringify(sess(A,Math.floor(f.now()/1000)-60,'revoked')));
    f.keychain.set(flowIndex,JSON.stringify([flowId]));
    f.keychain.set(flowKey,'"fixture-verifier"');
    f.flags.mode='revoked';
    let {auth}=await f.reopen();
    assert.equal((await auth.getSession()).data.session,null);
    assert.equal(f.keychain.get(KEY),null);
    assert.equal(f.keychain.get(flowIndex),null);
    assert.equal(f.keychain.get(flowKey),null);
    f.legacy.set(KEY,JSON.stringify(sess(A,Math.floor(f.now()/1000)+3600,'stale')));
    await auth.dispose();
    ({auth}=await f.reopen());
    assert.equal((await auth.getSession()).data.session,null);
    f.flags.mode='ok';
    const login=await auth.signInWithPassword({email:'fixture@example.invalid',password:'synthetic-not-a-real-password'});
    assert.equal(login.error,null);
    assert.equal(login.data.session.user.id,B);
    await auth.dispose();
    ({auth}=await f.reopen());
    assert.equal((await auth.getSession()).data.session.user.id,B);
    const logout=await auth.signOut({scope:'local'});
    assert.equal(logout.error,null);
    assert.equal(f.keychain.get(KEY),null);
    assert.equal(f.keychain.get(flowIndex),null);
    await auth.dispose();
    ({auth}=await f.reopen());
    assert.equal((await auth.getSession()).data.session,null);
  }finally{await f.dispose()}
});
test('real bundled SDK: stale refresh cannot overwrite a newer signed-in account',async()=>{
  const f=fixture();
  try{
    f.keychain.set(KEY,JSON.stringify(sess(A,Math.floor(f.now()/1000)+3600,'original')));
    const {auth,opts}=await f.reopen();
    let enter, finish;
    const entered=new Promise(resolve=>{enter=resolve});
    f.flags.refreshGate=()=>{enter();return new Promise(resolve=>{finish=resolve})};
    const oldRefresh=auth.refreshSession();
    await entered;
    const login=await auth.signInWithPassword({email:'fixture@example.invalid',password:'synthetic-not-a-real-password'});
    assert.equal(login.error,null);assert.equal(login.data.session.user.id,B);
    finish();
    await oldRefresh;
    assert.equal((await auth.getSession()).data.session.user.id,B);
    assert.equal(JSON.parse(f.keychain.get(KEY)).user.id,B);
    await assert.rejects(opts.storage.clear(A),/owner changed/);
    assert.equal((await auth.getSession()).data.session.user.id,B);
  }finally{await f.dispose()}
});
test('iOS binary update keeps prior storage origin, bundle, keychain service and permanent website store',()=>{
  assert.equal(config.appId,'com.rikuto.mushiverse');
  assert.equal(config.server.hostname,'localhost');
  assert.equal(config.server.iosScheme,'capacitor');
  assert.equal(config.server.url,undefined);
  assert.match(swift,/WKWebsiteDataStore\.default\(\)/);
  assert.match(swift,/com\.rikuto\.mushiverse\.supabase-session-v1/);
  assert.match(swift,/mushiverse-auth-install-v1/);
  assert.match(swift,/kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly/);
  assert.match(swift,/isProtectedDataAvailable/);
  assert.match(swift,/NSFileReadNoSuchFileError/);
  assert.doesNotMatch(swift,/fileExists\(atPath: marker\.path\)/);
  assert.match(swift,/-flows-code-verifier/);
  assert.match(html,/let authRestorePending=true,authRestoreError=!db/);
});

// Unlike the previous isolated GoTrueClient tests, this uses the real exported
// Supabase createClient wrapper used by the application and a new JS process.
test('full Supabase createClient: login to iOS Keychain survives update with empty WebKit storage',async()=>{
  const f=fixture();
  try{
    let {auth}=await f.reopen(true);
    const login=await auth.signInWithPassword({email:'fixture@example.invalid',password:'synthetic-not-real'});
    assert.equal(login.error,null);
    assert.equal(login.data.session.user.id,B);
    assert.equal(JSON.parse(f.keychain.get(KEY)).user.id,B);
    await auth.dispose();
    f.legacy.clear();f.flags.online=false;
    ({auth}=await f.reopen(true));
    assert.equal((await auth.getSession()).data.session.user.id,B);
    assert.equal(f.calls(),1);
  }finally{await f.dispose();}
});
