import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash, timingSafeEqual} from 'node:crypto';
import {appleCoinPacks, isAppleCoinProduct} from '../supabase/functions/_shared/apple-coin-transaction-policy.mjs';

const source=readFileSync(new URL('../supabase/functions/apple-refund-notifications/index.ts',import.meta.url),'utf8')
 .replace(/^import .*;\s*$/gm,'')
 .replace('(body: Record<string, unknown>, status','(body, status')
 .replace('async function readBounded(request: Request): Promise<string>','async function readBounded(request)')
 .replace('const chunks: Uint8Array[]=[]','const chunks=[]')
 .replace('Deno.serve(async (request: Request)','Deno.serve(async (request)')
 .replace('let signedPayload: string;','let signedPayload;')
 .replace('(type: unknown, percentage: unknown): number | null','(type, percentage)')
 .replace(' as keyof typeof appleCoinPacks','')
 .replace(/\b(der|signedPayload|error|endpoint|service|production|test|e): (?:Uint8Array|string|unknown|boolean)\b/g,'$1');

function harness({type='REFUND',verified=true,creditOwner='123e4567-e89b-42d3-a456-426614174000',
  product='mushiverse.coins.100',creditCoins=appleCoinPacks[product],environment='Production',held=true,sandboxNotification=false,temporaryNotification=false,temporaryTransaction=false,runtimeUnsupported=false,remoteStatus=503,remoteProduction=false,remotePath,revocationDate=Date.now()-10000,missingCredit=false,pilotRefund=false,revocationType='REFUND_FULL',revocationPercentage,refundEvidenceVersion=1}={}){
  const calls={verify:0,verifyTransaction:0,credits:0,holds:0};
  const sandboxWrites=[];
  const incompleteAmountHolds=[];
  const signedDate=Date.now()-1000;
  let handler;
  let remoteChecks = 0;
  const purchase={bundleId:'com.rikuto.mushiverse',environment,productId:product,
    type:'Consumable',quantity:1,inAppOwnershipType:'PURCHASED',
    transactionId:'123456789',originalTransactionId:'123456789',
    appAccountToken:'123e4567-e89b-42d3-a456-426614174000',
    purchaseDate:1730000000000,revocationDate,revocationType,revocationPercentage};
  class VerificationException extends Error {constructor(status){super('redacted');this.status=status;}}
  const VerificationStatus={RETRYABLE_VERIFICATION_FAILURE:'retryable'};
  class SignedDataVerifier{
    constructor(_root,_online,env){this.verifierEnvironment=env;}
    async verifyAndDecodeNotification(){
      calls.verify++;
      if(temporaryNotification)throw new VerificationException(VerificationStatus.RETRYABLE_VERIFICATION_FAILURE);
      if(!verified)throw Error('signature_invalid');
      if(sandboxNotification && this.verifierEnvironment!=='Sandbox') throw Error('wrong_environment');
      if(!sandboxNotification && this.verifierEnvironment!=='Production') throw Error('wrong_environment');
      return {notificationType:type,signedDate,data:{
        bundleId:'com.rikuto.mushiverse',environment:'Production',
        appAppleId:6826061606,signedTransactionInfo:'aaa.bbb.ccc'
      }};
    }
    async verifyAndDecodeTransaction(){
      calls.verifyTransaction++;
      if(temporaryTransaction)throw new VerificationException(VerificationStatus.RETRYABLE_VERIFICATION_FAILURE);
      return purchase;
    }
  }
  const createClient=()=>({
    rpc:async(name,args)=>{
      if (name === 'get_apple_production_verifier_secret') return {data:remoteProduction ? '2'.repeat(64) : null,error:null};
      if (name === 'get_apple_sandbox_verifier_secret') {
        return {data: '1'.repeat(64),error:null};
      }
      if (name === 'apply_verified_apple_sandbox_coin_refund') {
        sandboxWrites.push(args);
        return {data:held,error:null};
      }
      if (name === 'record_verified_apple_coin_disposition') {
        incompleteAmountHolds.push(args);
        return {data:held && creditOwner===purchase.appAccountToken,error:null};
      }
      assert.equal(name,'apply_verified_apple_coin_refund_and_recover_checkout');
      assert.equal(args.p_transaction_id,purchase.transactionId);
      assert.equal(args.p_token,purchase.appAccountToken);
      assert.equal(args.p_product_id,product);
      assert.equal(args.p_signed_at,new Date(signedDate).toISOString());
      assert.equal(args.p_refunded,type==='REFUND');
      assert.equal(args.p_revocation_date,type==='REFUND'?new Date(purchase.revocationDate).toISOString():null);
      assert.equal(args.p_percentage,type === 'REFUND' ? revocationPercentage ?? 100000 : 0);
      calls.holds++;
      return {data:held&&(!missingCredit||pilotRefund)&&creditOwner===purchase.appAccountToken&&creditCoins===appleCoinPacks[product],error:null};
    }
  });
  const Deno={env:{get(key){return ({
    SUPABASE_URL:'https://test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY:'test-secret',
  })[key];}},serve(fn){handler=fn;}};
  class X509Certificate {
    constructor(){this.publicKey={};}
    get raw(){if(runtimeUnsupported)throw Object.assign(new Error('Unavailable'),{code:'ERR_NOT_IMPLEMENTED'});return new Uint8Array([1]);}
    toString(){if(runtimeUnsupported)throw Object.assign(new Error('Unavailable'),{code:'ERR_NOT_IMPLEMENTED'});return '-----BEGIN CERTIFICATE-----';}
    verify(){return !runtimeUnsupported;}
  }
  const Environment={PRODUCTION:'Production',SANDBOX:'Sandbox'};
  const fetch = async (url, options) => {
    remoteChecks++;
    if (remotePath) {
      assert.equal(new URL(url).pathname,remotePath);
      assert.equal(options.redirect,'error');
      assert.equal(options.headers.authorization,'Bearer '+(remoteProduction?'2':'1').repeat(64));
      if (remotePath === '/verify-sandbox-refund' && remoteStatus === 200)
        return Response.json({verified:purchase,notificationType:type,signedDate,refundEvidenceVersion});
      return new Response(null,{status:remoteStatus});
    }
    if (remoteProduction) {
      assert.match(url, new RegExp(JSON.parse(options.body).signedPayload === productionTestPayload
        ? "/verify-production-test$" : "/verify-production-refund$"));
      assert.equal(options.headers.authorization, 'Bearer ' + '2'.repeat(64));
      return remoteStatus === 200 ? Response.json({verified:purchase,notificationType:type,signedDate,refundEvidenceVersion}) : new Response(null,{status:remoteStatus});
    }
    assert.match(url, /onrender\.com\/verify-sandbox-test$/);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.authorization, 'Bearer ' + '1'.repeat(64));
    return new Response(null, {status:remoteStatus});
  };
  new Function('Deno','createClient','SignedDataVerifier','Environment',
    'APPLE_G3_ROOT_DER_BASE64','Response','atob','VerificationException','VerificationStatus','X509Certificate','fetch','appleCoinPacks','isAppleCoinProduct',source)(
      Deno,createClient,SignedDataVerifier,Environment,'aGk=',Response,atob,VerificationException,VerificationStatus,X509Certificate,fetch,appleCoinPacks,isAppleCoinProduct
    );
  const send=async(signedPayload='aaa.bbb.ccc')=>{
    const result=await handler(new Request('https://example.invalid/apple-refund',{method:'POST',
      body:JSON.stringify({signedPayload}),headers:{'content-type':'application/json'}}));
    return {status:result.status,body:await result.json()};
  };
  return {send,calls,sandboxWrites,incompleteAmountHolds,get remoteChecks(){return remoteChecks;}};
}

test('unsupported Supabase Edge X509 runtime returns retryable 503 without verifying or writing',async()=>{
  const h=harness({runtimeUnsupported:true});
  const r=await h.send();
  assert.equal(r.status,503);
  assert.equal(r.body.error,'apple_verifier_runtime_unsupported');
  assert.equal(h.calls.verify,0);
  assert.equal(h.calls.credits,0);
  assert.equal(h.calls.holds,0);
});

test('refund notification rejects malformed payload before any Apple or database calls',async()=>{
  const h=harness();
  const r=await h.send('not-jws');
  assert.equal(r.status,400);
  assert.equal(h.calls.verify,0);
  assert.equal(h.calls.holds,0);
});

test('a signed Sandbox notification forwarded to Production URL is safely ignored',async()=>{
  const h=harness({sandboxNotification:true});
  const r=await h.send();
  assert.equal(r.status,200);
  assert.equal(r.body.ignored_sandbox,true);
  assert.equal(h.calls.verify,2);
  assert.equal(h.calls.verifyTransaction,0);
  assert.equal(h.calls.holds,0);
});

test('unverified Apple notification can never alter refund holds',async()=>{
  const h=harness({verified:false});
  assert.equal((await h.send()).status,422);
  // Both Production and Sandbox signature checks must fail closed.
  assert.equal(h.calls.verify,2);
  assert.equal(h.calls.credits,0);
  assert.equal(h.calls.holds,0);
});

test('transient Apple notification verifier outage returns 503 without touching refunds',async()=>{
  const h=harness({temporaryNotification:true});
  const r=await h.send();
  assert.equal(r.status,503);
  assert.equal(r.body.error,'notification_verification_temporarily_unavailable');
  assert.equal(h.calls.verify,1);
  assert.equal(h.calls.credits,0);
  assert.equal(h.calls.holds,0);
});

test('transient nested Apple transaction verifier outage returns 503 without touching refunds',async()=>{
  const h=harness({temporaryTransaction:true});
  const r=await h.send();
  assert.equal(r.status,503);
  assert.equal(r.body.error,'notification_verification_temporarily_unavailable');
  assert.equal(h.calls.verifyTransaction,1);
  assert.equal(h.calls.credits,0);
  assert.equal(h.calls.holds,0);
});

test('a refund request or declined refund does not revoke paid credits',async()=>{
  for(const type of ['CONSUMPTION_REQUEST','REFUND_DECLINED']){
    const h=harness({type});
    const r=await h.send();
    assert.equal(r.status,200);
    assert.equal(r.body.ignored,true);
    assert.equal(h.calls.verifyTransaction,0);
    assert.equal(h.calls.holds,0);
  }
});

test('Apple-signed matching refund records a server-only quarantine',async()=>{
  const h=harness();
  const r=await h.send();
  assert.equal(r.status,200);
  assert.equal(r.body.refund_recorded,true);
  assert.equal(h.calls.verifyTransaction,1);
  assert.equal(h.calls.credits,0);
  assert.equal(h.calls.holds,1);
});

test('the refund RPC must accept the signed account before a successful response',async()=>{
  const h=harness({creditOwner:'123e4567-e89b-42d3-a456-426614174001'});
  assert.equal((await h.send()).status,503);
  assert.equal(h.calls.holds,1);
});

test('a Sandbox or different-product signed transaction cannot quarantine Production coins',async()=>{
  for(const opts of [{environment:'Sandbox'},{product:'other.product'}]){
    const h=harness(opts);
    assert.equal((await h.send()).status,422);
    assert.equal(h.calls.credits,0);
    assert.equal(h.calls.holds,0);
  }
});

test('refund RPC rejection remains retryable and never claims the hold succeeded',async()=>{
  const h=harness({held:false});
  const r=await h.send();
  assert.equal(r.status,503);
  assert.equal(r.body.error,'refund_hold_unavailable');
});

test('Sandbox TEST uses authenticated verification and never touches a wallet', async()=>{
  const payload = Buffer.from(JSON.stringify({notificationType:'TEST',
    data:{environment:'Sandbox',bundleId:'com.rikuto.mushiverse'}})).toString('base64url');
  for (const [remoteStatus, status] of [[204,200], [422,422], [503,503], [404,503]]) {
    const h = harness({runtimeUnsupported:true,remoteStatus});
    const result = await h.send(`aaa.${payload}.ccc`);
    assert.equal(result.status,status);
    assert.equal(h.remoteChecks,1);
    assert.deepEqual(h.calls,{verify:0,verifyTransaction:0,credits:0,holds:0});
  }
});

const productionTestPayload = 'aaa.' + Buffer.from(JSON.stringify({
  notificationType:'TEST',
  data:{environment:'Production',bundleId:'com.rikuto.mushiverse',appAppleId:6826061606}
})).toString('base64url') + '.ccc';

test('Production TEST requires a verified acknowledgement and leaves the wallet untouched', async()=>{
  for (const [remoteStatus, status] of [[204,200], [200,503], [422,422], [503,503]]) {
    const h = harness({runtimeUnsupported:true,remoteProduction:true,remoteStatus});
    const result = await h.send(productionTestPayload);
    assert.equal(result.status,status);
    assert.equal(h.remoteChecks,1);
    assert.deepEqual(h.calls,{verify:0,verifyTransaction:0,credits:0,holds:0});
  }
  const missingSecret = harness({runtimeUnsupported:true,remoteStatus:204});
  assert.equal((await missingSecret.send(productionTestPayload)).status,503);
  assert.equal(missingSecret.remoteChecks,0);
});

test('a Production refund cannot use the Sandbox TEST verifier', async()=>{
  const h = harness({runtimeUnsupported:true,remoteStatus:204});
  const payload = Buffer.from(JSON.stringify({notificationType:'REFUND',
    data:{environment:'Production',bundleId:'com.rikuto.mushiverse'}})).toString('base64url');
  assert.equal((await h.send(`aaa.${payload}.ccc`)).status,503);
  assert.equal(h.remoteChecks,0);
  assert.equal(h.calls.holds,0);
});

function notificationEnvelope(notificationType, environment) {
  const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url');
  return `${encode({alg:'ES256'})}.${encode({notificationType,data:{environment}})}.ccc`;
}

test('Edge can acknowledge a verified forwarded Sandbox notification without a wallet write',async()=>{
  for (const type of ['ONE_TIME_CHARGE','CONSUMPTION_REQUEST']) {
    const h=harness({runtimeUnsupported:true,remoteStatus:204,remotePath:'/verify-sandbox-notification'});
    assert.deepEqual(await h.send(notificationEnvelope(type,'Sandbox')),{status:200,body:{ok:true,ignored_sandbox:true}});
    assert.equal(h.remoteChecks,1);
    assert.equal(h.calls.holds,0);
  }
});

test('Edge acknowledges Production non-refunds only on a verified response',async()=>{
  for (const [remoteStatus,status] of [[204,200],[422,422],[404,503],[503,503],[200,503]]) {
    const h=harness({runtimeUnsupported:true,remoteStatus,remoteProduction:true,remotePath:'/verify-production-notification'});
    const result=await h.send(notificationEnvelope('ONE_TIME_CHARGE','Production'));
    assert.equal(result.status,status);
    if(status===200) assert.deepEqual(result.body,{ok:true,ignored:true});
    assert.equal(h.remoteChecks,1);
    assert.equal(h.calls.holds,0);
  }
});

const renderSource=readFileSync(new URL('../services/apple-sandbox-verifier/server.mjs',import.meta.url),'utf8')
  .replace(/^import .*;$/gm,'');

function renderNotificationHarness({type,environment,signatureValid=true,nestedSignatureValid=true}) {
  let handler;
  let verifications=0;
  const createServer=fn=>{handler=fn;return {listen(){}};};
  class VerificationException extends Error {}
  class SignedDataVerifier {
    constructor(_roots,online,env){assert.equal(online,true);this.environment=env;}
    async verifyAndDecodeNotification(){
      verifications++;
      assert.ok(signatureValid && this.environment===environment);
      return {notificationType:type,signedDate:Date.now(),data:{
        environment,bundleId:'com.rikuto.mushiverse',appAppleId:6826061606,signedTransactionInfo:'abc.def.ghi',
      }};
    }
    async verifyAndDecodeTransaction(){
      assert.ok(nestedSignatureValid);
      return {environment,productId:'mushiverse.coins.100',bundleId:'com.rikuto.mushiverse'};
    }
  }
  const env={APPLE_SANDBOX_VERIFIER_SECRET:'1'.repeat(64),APPLE_PRODUCTION_VERIFIER_SECRET:'2'.repeat(64)};
  new Function('createServer','createHash','timingSafeEqual','Environment','SignedDataVerifier','VerificationException','VerificationStatus','process','console',renderSource)(
    createServer,createHash,timingSafeEqual,{SANDBOX:'Sandbox',PRODUCTION:'Production'},SignedDataVerifier,VerificationException,{},
    {env},{warn(){}});
  return async(url,authorization)=>{
    const request={method:'POST',url,headers:{authorization},async *[Symbol.asyncIterator](){
      yield Buffer.from(JSON.stringify({signedPayload:notificationEnvelope(type,environment)}));
    }};
    let status;
    await handler(request,{setHeader(){},writeHead(code){status=code;},end(){}});
    return {status,verifications};
  };
}

test('Render validates credentials and signed environment before ignoring any notification',async()=>{
  const sandbox='/verify-sandbox-notification';
  const h=renderNotificationHarness({type:'REFUND',environment:'Sandbox'});
  assert.deepEqual(await h(sandbox,'Bearer '+'2'.repeat(64)),{status:401,verifications:0});
  assert.deepEqual(await h(sandbox,'Bearer '+'1'.repeat(64)),{status:204,verifications:1});
  const invalid=renderNotificationHarness({type:'ONE_TIME_CHARGE',environment:'Sandbox',signatureValid:false});
  assert.deepEqual(await invalid(sandbox,'Bearer '+'1'.repeat(64)),{status:422,verifications:1});
  const wrong=renderNotificationHarness({type:'ONE_TIME_CHARGE',environment:'Production'});
  assert.deepEqual(await wrong(sandbox,'Bearer '+'1'.repeat(64)),{status:422,verifications:1});
});

test('Render generic Production route cannot acknowledge a refund or reversal',async()=>{
  for (const [type,status] of [['REFUND',422],['REFUND_REVERSED',422],['ONE_TIME_CHARGE',204]]) {
    const h=renderNotificationHarness({type,environment:'Production'});
    assert.deepEqual(await h('/verify-production-notification','Bearer '+'2'.repeat(64)),{status,verifications:1});
  }
});

test('refunds match the approved pack amount against the original credit', async () => {
  for (const product of Object.keys(appleCoinPacks).filter(id => id !== 'mushiverse.coins.100')) {
    const matching = harness({product});
    assert.equal((await matching.send()).status, 200);
    assert.equal(matching.calls.holds, 1);
    const mismatched = harness({product, creditCoins: 100});
    assert.equal((await mismatched.send()).status, 503);
    assert.equal(mismatched.calls.holds, 1);
  }
});

test('remote Production signature verification is required before refund quarantine', async()=>{
  const payload = Buffer.from(JSON.stringify({notificationType:'REFUND',
    data:{environment:'Production'}})).toString('base64url');
  for (const status of [200, 422, 503]) {
    const h = harness({runtimeUnsupported:true,remoteProduction:true,remoteStatus:status});
    assert.equal((await h.send(`aaa.${payload}.ccc`)).status,status);
    assert.equal(h.remoteChecks,1);
    assert.equal(h.calls.holds,status === 200 ? 1 : 0);
  }
});

test('signed owner refund arriving before fulfillment is persisted or retried', async()=>{
  const persisted=await harness({missingCredit:true,pilotRefund:true}).send();
  assert.equal(persisted.status,200);
  assert.equal(persisted.body.refund_recorded,true);
  const unmatched=await harness({missingCredit:true}).send();
  assert.equal(unmatched.status,503);
  assert.equal(unmatched.body.error,'refund_hold_unavailable');
  const unverified=harness({missingCredit:true,pilotRefund:true,verified:false});
  assert.equal((await unverified.send()).status,422);
  assert.equal(unverified.calls.holds,0);
});

test('verified refund reversal is sent with its signed ordering date and no debit',async()=>{
  const reversed=harness({type:'REFUND_REVERSED',revocationDate:undefined});
  assert.deepEqual(await reversed.send(),{status:200,body:{ok:true,refund_reversed:true}});
  assert.equal(reversed.calls.holds,1);
  const invalid=harness({type:'REFUND_REVERSED',verified:false});
  assert.equal((await invalid.send()).status,422);
  assert.equal(invalid.calls.holds,0);
});

test('each of the seven verified purchases can receive a remote pre-credit refund or refund reversal',async()=>{
  for(const product of Object.keys(appleCoinPacks)){
    for(const type of ['REFUND','REFUND_REVERSED']){
      const payload=Buffer.from(JSON.stringify({notificationType:type,data:{environment:'Production'}})).toString('base64url');
      const remote=harness({type,product,missingCredit:true,pilotRefund:true,
        runtimeUnsupported:true,remoteProduction:true,remoteStatus:200});
      const result=await remote.send(`aaa.${payload}.ccc`);
      assert.equal(result.status,200);
      assert.equal(result.body[type==='REFUND'?'refund_recorded':'refund_reversed'],true);
      assert.equal(remote.calls.holds,1);
      assert.equal(remote.calls.credits,0);
    }
  }
});

test('only signed Sandbox 100-coin refunds and reversals can record a test disposition', async()=>{
  for (const type of ['REFUND','REFUND_REVERSED']) {
    const h=harness({type,environment:'Sandbox',remotePath:'/verify-sandbox-refund',remoteStatus:200});
    const result=await h.send(notificationEnvelope(type,'Sandbox'));
    assert.deepEqual(result,{status:200,body:{ok:true,sandbox_disposition_recorded:true}});
    assert.equal(h.sandboxWrites.length,1);
    assert.equal(h.sandboxWrites[0].p_refunded,type==='REFUND');
    assert.equal(h.calls.holds,0);
  }
});
test('Sandbox refunds reject Production evidence, invalid signatures, and missing test credits', async()=>{
  for (const [environment,remoteStatus,held,status,writes] of [
    ['Production',200,true,422,0],['Sandbox',422,true,422,0],['Sandbox',200,false,503,1]
  ]) {
    const h=harness({environment,held,remoteStatus,remotePath:'/verify-sandbox-refund'});
    assert.equal((await h.send(notificationEnvelope('REFUND','Sandbox'))).status,status);
    assert.equal(h.sandboxWrites.length,writes);
    assert.equal(h.calls.holds,0);
  }
});

test('Render authenticates Sandbox refunds and verifies both notification and transaction signatures',async()=>{
  const url='/verify-sandbox-refund';
  const valid=renderNotificationHarness({type:'REFUND',environment:'Sandbox'});
  assert.deepEqual(await valid(url,'Bearer '+'2'.repeat(64)),{status:401,verifications:0});
  assert.deepEqual(await valid(url,'Bearer '+'1'.repeat(64)),{status:200,verifications:1});
  const invalid=renderNotificationHarness({type:'REFUND',environment:'Sandbox',nestedSignatureValid:false});
  assert.deepEqual(await invalid(url,'Bearer '+'1'.repeat(64)),{status:422,verifications:1});
  const foreign=renderNotificationHarness({type:'REFUND',environment:'Production'});
  assert.deepEqual(await foreign(url,'Bearer '+'1'.repeat(64)),{status:422,verifications:1});
});


test('verified prorated refund conveys the exact signed percentage',async()=>{
  const h=harness({revocationType:'REFUND_PRORATED',revocationPercentage:67932});
  assert.equal((await h.send()).status,200);
  assert.equal(h.calls.holds,1);
});

test('ambiguous or inconsistent signed refund percentages cannot debit an account',async()=>{
  for(const opts of [
    {revocationType:'REFUND_PRORATED',revocationPercentage:100001},
    {revocationType:'REFUND_FULL',revocationPercentage:50000},
    {revocationType:'FAMILY_REVOKE',revocationPercentage:100000},
  ]){
    const h=harness(opts);
    assert.equal((await h.send()).body.error,'refund_percentage_unavailable');
    assert.equal(h.calls.holds,0);
  }
});

test('remote verifiers must explicitly attest to forwarding the refund amount fields',async()=>{
  const h=harness({runtimeUnsupported:true,remoteStatus:200,remoteProduction:true,refundEvidenceVersion:null});
  assert.equal((await h.send(notificationEnvelope('REFUND','Production'))).status,503);
  assert.equal(h.calls.holds,0);
});

test('signatures and ownership are required before holding a refund with missing amount evidence',async()=>{
  for (const revocationType of [null,'REFUND_PRORATED']) {
    const h=harness({revocationType});
    assert.deepEqual(await h.send(),{status:503,body:{error:'refund_percentage_unavailable'}});
    assert.equal(h.incompleteAmountHolds.length,1);
    assert.equal(h.incompleteAmountHolds[0].p_refunded,true);
    assert.equal('p_percentage' in h.incompleteAmountHolds[0],false);
    assert.equal(h.calls.holds,0);
  }
  const badSignature=harness({revocationType:null,verified:false});
  assert.equal((await badSignature.send()).status,422);
  assert.deepEqual(badSignature.incompleteAmountHolds,[]);
  const noMatch=harness({revocationType:null,held:false});
  assert.deepEqual(await noMatch.send(),{status:503,body:{error:'refund_hold_unavailable'}});
  assert.equal(noMatch.calls.holds,0);
});

test('unverified or unavailable nested reversal evidence cannot restore coins',async()=>{
  const remote=harness({type:'REFUND_REVERSED',runtimeUnsupported:true,remoteProduction:true,remoteStatus:422});
  assert.equal((await remote.send(notificationEnvelope('REFUND_REVERSED','Production'))).status,422);
  assert.equal(remote.calls.holds,0);
  const local=harness({type:'REFUND_REVERSED',temporaryTransaction:true});
  assert.equal((await local.send()).status,503);
  assert.equal(local.calls.holds,0);
});
