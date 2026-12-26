import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const api=readFileSync(new URL('../supabase/functions/paid-gacha-wallet/index.ts',import.meta.url),'utf8');
const src=api.replace(/^import .*;\s*$/gm,'')
 .replace('body: Record<string,unknown>','body').replace('receipt: Record<string,unknown>','receipt')
 .replace('const chunks: Uint8Array[]','const chunks').replaceAll('request: Request','request')
 .replace('let body:Record<string,unknown>','let body').replaceAll(' as Record<string,unknown>','')
 .replaceAll(' as number','').replace('(c:unknown)','(c)');
test('real Edge status handler is additive and authenticated; corrupt history disables shared draws without modifying funds',async()=>{
 let handler,summary,owner='account-a';const actions=[];
 const client={auth:{getUser:async()=>({data:{user:{id:owner,app_metadata:{}}}})},from(table){
  const q={select(){return q},eq(k,v){if(k==='user_id')assert.equal(v,owner);return q},async single(){
   if(table==='billing_settings')return {data:{billing_mode:'live',checkout_enabled:true,ios_iap_ready:true}};
   if(table==='apple_iap_verification_gate')return {data:{server_jws_verified:true,sandbox_purchase_proven:true}};
   if(table==='apple_coin_pack_catalog')return {data:{coins:100,is_sale_enabled:true}};
   throw Error('unexpected table '+table);
  },then(resolve){assert.equal(table,'apple_coin_refund_holds');return Promise.resolve({count:0}).then(resolve)}};
  return q;
 },async rpc(name,args){actions.push(name);assert.equal(args.p_user_id,owner);
  if(name==='starter_gacha_v1')return{data:null};
  assert.equal(name,'read_unified_gacha_v1');
  return {data:{ok:true,free_balance:50,paid_balance:100,draws:[],page:0,...(summary===undefined?{}:{account_summary:summary})}};
 }};
 vm.runInNewContext(src,{Deno:{serve(f){handler=f},env:{get:()=> 'fixture'}},createClient:()=>client,Request,Response,TextDecoder,Uint8Array,Date});
 const request=async(body)=>{const response=await handler(new Request('http://fixture.local',{method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify(body)}));return {status:response.status,body:await response.json()}};
 let r=await request({action:'unified_status',page:0});
 assert.equal(r.body.balance,150);assert.equal(r.body.draws_enabled,true);assert.equal(r.body.account_summary,undefined);
 summary={status:'verified',pity:{sr_remaining:1,ssr_remaining:3,basis:'committed_counter'}};
 r=await request({action:'unified_status'});assert.deepEqual(r.body.account_summary,summary);assert.equal(r.body.paid_draws_enabled,true);
 summary={status:'unverified'};
 r=await request({action:'unified_status'});assert.equal(r.body.balance,150);assert.equal(r.body.draws_enabled,false);assert.equal(r.body.paid_draws_enabled,false);
 owner='account-b';r=await request({action:'unified_status',user_id:'account-a'});assert.equal(r.status,400);
 assert.ok(actions.every(name=>['read_unified_gacha_v1','starter_gacha_v1'].includes(name)));
});
