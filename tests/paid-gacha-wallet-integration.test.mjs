import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const ui=readFileSync(new URL('../js/paid-gacha-wallet.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const api=readFileSync(new URL('../supabase/functions/paid-gacha-wallet/index.ts',import.meta.url),'utf8');
const migration=readFileSync(new URL('../supabase/migrations/20261121185500_server_only_paid_draw_permission.sql',import.meta.url),'utf8');

test('existing gacha screen loads syntactically valid paid wallet interface',()=>{
  const result=spawnSync(process.execPath,['--check','js/paid-gacha-wallet.js'],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  assert.match(html,/<script src="js\/paid-gacha-wallet\.js"><\/script>/);
  assert.match(ui,/getSession\(\)/);
  assert.match(ui,/window\.user\?\.id !== data\.session\.user\.id/);
  assert.match(ui,/window\.crypto\.randomUUID\(\)/);
  assert.match(ui,/localStorage\.setItem/);
  assert.match(ui,/mushiverse:profile-account/);
});

test('paid draws use server-owned wallet and never mutate free coins in client storage',()=>{
  assert.match(ui,/functions\.invoke\(SERVICE, \{body\}\)/);
  assert.match(ui,/action:'unified_draw'/);
  assert.match(ui,/action:'unified_status'/);
  assert.match(ui,/insufficient_balance/);
  assert.match(ui,/pendingSave\(null\)/);
  assert.match(ui,/mushiverseClassicCards/);
  assert.doesNotMatch(ui,/state\.coins\s*[+\-]=/);
});

test('paid draw endpoint binds buyer to JWT identity and server-authoritative RPC',()=>{
  assert.match(api,/auth\.getUser\(\)/);
  assert.match(api,/\.eq\("user_id",user\.id\)/);
  assert.match(api,/p_user_id:user\.id/);
  assert.match(api,/draw_with_purchased_gacha_coins_and_lr/);
  assert.match(api,/Number\.isInteger\(page\)/);
  assert.match(api,/uuid\.test\(body\.draw_id\)/);
  assert.match(api,/!\[1,10\]\.includes\(body\.count as number\)/);
  assert.match(api,/cache-control":"no-store"/);
});

test('paid draw RPC cannot be called directly by anonymous or logged-in app roles',()=>{
  assert.match(migration,/FROM PUBLIC, anon, authenticated/);
  assert.match(migration,/TO service_role/);
});

test('an unfinished draw survives relaunch, preserves legacy requests and stays account-scoped',()=>{
  const persistent = new Map(), session = new Map();
  const storage = map => ({
    getItem:key=>map.get(key) ?? null,
    setItem:(key,value)=>map.set(key,value),
    removeItem:key=>map.delete(key)
  });
  function launch(account, tab) {
    const context={localStorage:storage(persistent),sessionStorage:storage(tab)};
    const functions=ui.slice(ui.indexOf('  function pendingKey'),ui.indexOf('  const message'));
    return vm.runInNewContext("const STORAGE='mushiverse-paid-draw-pending:', account="+JSON.stringify(account)+";"+functions+";({pendingRead,pendingSave})",context);
  }
  const key='mushiverse-paid-draw-pending:alice';
  const pending={id:'12345678-1234-4123-a456-426614174000',count:10};
  session.set(key,JSON.stringify(pending));
  assert.equal(launch('alice',session).pendingRead().id,pending.id);
  assert.equal(session.has(key),false);
  assert.equal(launch('bob',new Map()).pendingRead(),null);
  const reopened=launch('alice',new Map());
  assert.equal(reopened.pendingRead().count,10);
  reopened.pendingSave(null);
  assert.equal(reopened.pendingRead(),null);
  reopened.pendingSave({...pending,balance:999});
  assert.equal(persistent.get(key),JSON.stringify(pending));
});

test('a receipt during a refund hold or sales pause is read-only and scoped to the signed-in owner',async()=>{
  const src=api.replace(/^import .*;\s*$/gm,'')
    .replace('body: Record<string,unknown>','body')
    .replace('receipt: Record<string,unknown>','receipt')
    .replace('request: Request','request')
    .replace('const chunks: Uint8Array[]','const chunks')
    .replace(' as Record<string,unknown>','')
    .replace('request: Request','request')
    .replace('let body:Record<string,unknown>','let body')
    .replace('body.count as number','body.count')
    .replace('(c:unknown)','(c)')
    .replaceAll(' as Record<string,unknown>','')
    .replaceAll(' as number','');
  const id='12345678-1234-4123-a456-426614174000';
  let handler,user='alice',auth=true;
  const calls=[];
  const Deno={serve(f){handler=f},env:{get:()=>'test'}};
  const client={auth:{getUser:async()=>({data:{user:auth?{id:user}:null}})},from(table){
    calls.push(table);
    assert.ok(['gacha_paid_draws','gacha_coin_wallets'].includes(table));
    const filters={};
    const q={select(){return q},eq(k,v){filters[k]=v;return q},async maybeSingle(){
      assert.equal(filters.user_id,user);
      if(table==='gacha_coin_wallets') return {data:{balance:50}};
      return {data:user==='alice'&&filters.draw_id===id?{draw_id:id,draw_count:1,results:[{card_id:1}]}:null};
    }};
    return q;
  },rpc(){throw Error('receipt must never mutate')}};
  new Function('Deno','createClient',src)(Deno,()=>client);
  const request=async(body)=>{const response=await handler(new Request('https://example.invalid',{
    method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify(body)
  }));return [response.status,await response.json()]};
  assert.deepEqual(await request({action:'receipt',draw_id:id}),[200,{ok:true,draw_id:id,results:[{card_id:1}],balance:50}]);
  user='bob';
  assert.deepEqual(await request({action:'receipt',draw_id:id}),[200,{ok:false,error:'draw_receipt_not_found'}]);
  assert.equal((await request({action:'receipt',draw_id:id,user_id:'alice'}))[0],400);
  auth=false;
  assert.equal((await request({action:'receipt',draw_id:id}))[0],401);
  assert.deepEqual(calls,['gacha_paid_draws','gacha_coin_wallets','gacha_paid_draws']);
  assert.match(ui,/invoke\(retry\s*\? \{action:'unified_receipt'/);
  assert.match(ui,/if\(retry && receipt.ok===false && receipt.error==='draw_receipt_not_found'\)\s*\{\s*missingReceipt=[^;]+;\s*return;/);
});

test('starter receipt accepts valid N cards or LR serials at zero coin cost',()=>{
  const fn=ui.slice(ui.indexOf('  function readStarter('),ui.indexOf('  async function claimStarter('));
  const read=vm.runInNewContext('const receiptId=/^[0-9a-f-]{36}$/;'+fn+';readStarter');
  const draw_id='12345678-1234-4123-a456-426614174000';
  const items=[1,2,3].map(card_id=>({card_id,rarity:'N'}));
  const draw={draw_id,draw_count:3,coins_spent:0,results:items};
  assert.equal(read({ok:true,eligible:true}).eligible,true);
  assert.equal(read({ok:true,draw}).draw,draw);
  assert.equal(read({ok:true,draw:{...draw,results:[items[0],items[0],items[1]]}}),null);
  assert.equal(read({ok:true,draw:{...draw,coins_spent:50}}),null);
  assert.equal(read({ok:true,draw:{...draw,results:[items[0],items[1],{card_id:101,rarity:'LR'}]}}),null);
  const lr={card_id:101,rarity:'LR',edition:1};
  assert.equal(read({ok:true,draw:{...draw,results:[items[0],items[1],lr]}}).draw.results[2],lr);
  assert.equal(read({ok:true,draw:{...draw,results:[items[0],lr,lr]}}),null);
  assert.equal(read({ok:true,draw:{...draw,results:[items[0],items[1],{...lr,edition:4}]}}),null);
});
test('starter POST binds a newly verified account and rollout before any billing reads',async()=>{
  const src=api.replace(/^import .*;\s*$/gm,'').replaceAll(': Record<string,unknown>','')
    .replaceAll(':Record<string,unknown>','').replaceAll(': Request','')
    .replaceAll(': Uint8Array[]','').replaceAll(' as Record<string,unknown>','')
    .replaceAll(' as number','').replaceAll(':unknown','');
  let handler, rollout='';
  let user={id:'alice',created_at:'2026-12-20T00:00:00Z',email_confirmed_at:'2026-12-20T00:00:00Z'};
  let args;
  const Deno={serve(f){handler=f},env:{get:key=>key==='MUSHIVERSE_STARTER_OPEN_AT'?rollout:'test'}};
  const client={auth:{getUser:async()=>({data:{user}})},from(){assert.fail('billing reads are out of scope')},
    async rpc(name,p){assert.equal(name,'starter_gacha_v1');args=p;return {data:{ok:true}}}};
  const date={parse:Date.parse,now:()=>Date.parse('2026-12-20T01:00:00Z')};
  new Function('Deno','createClient','Date',src)(Deno,()=>client,date);
  const req=async(extra={})=>(await handler(new Request('https://example.invalid',{
    method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify({action:'starter_claim',...extra})
  }))).status;
  assert.equal(await req(),200);
  assert.equal(args.p_can_claim,false);
  rollout='2026-12-19T00:00:00Z';
  assert.equal(await req(),200);
  assert.deepEqual(args,{p_user_id:'alice',p_can_claim:true,p_claim:true});
  assert.equal(await req({user_id:'other'}),400);
  user={...user,is_anonymous:true};
  assert.equal(await req(),400);
  user={...user,is_anonymous:false,created_at:'2026-12-18T00:00:00Z'};
  assert.equal(await req(),200);
  assert.equal(args.p_can_claim,false);
});

test('single cabinet chooses an eligible shared wallet before explicit legacy display, and never switches a pending draw',()=>{
  const fn=ui.slice(ui.indexOf('  function drawSource('),ui.indexOf('  function selectedSource('));
  const route=vm.runInNewContext(fn+';drawSource');
  const options={count:1,sharedAllowed:true,sharedBalance:50,legacyAllowed:true,pending:false,canResume:false};
  assert.equal(route(options),'shared');
  assert.equal(route({...options,sharedBalance:24}),'legacy');
  assert.equal(route({...options,count:10}),'legacy');
  assert.equal(route({...options,legacyAllowed:false,count:10}),'');
  assert.equal(route({...options,pending:true}),'');
  assert.equal(route({...options,sharedBalance:24,pending:true,canResume:true}),'');
  assert.match(ui,/btn\?\.dataset\.drawSource!==source/);
});
