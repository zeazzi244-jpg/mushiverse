import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import test from 'node:test';
const source=readFileSync('supabase/functions/paid-gacha-wallet/index.ts','utf8');
const launch=new Function('Deno','createClient',stripTypeScriptTypes(source.replace(/^import .*$/mu,'')));
function fixture(stock,{authorized=true,reject=false,error=null}={}){
  let handler;
  const calls=[];
  const env={SUPABASE_URL:'isolated',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service'};
  launch({serve(f){handler=f},env:{get:key=>env[key]}},(_,key)=>{
    if(key==='anon')return {auth:{getUser:async()=>({data:{user:authorized?{id:'fixture-owner'}:null}})}};
    assert.equal(key,'service');
    return {rpc:async(...args)=>{calls.push(args);if(reject)throw Error('fixture');return {data:stock,error};},
      from:table=>assert.fail('stock should not query '+table)};
  });
  return {calls,async send(body){
    const result=await handler(new Request('https://example.invalid',{method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify(body)}));
    return [result.status,await result.json()];
  }};
}
const action={action:'legendary_status'};
test('stock requires authentication and emits only aggregate fields without billing reads',async()=>{
  const f=fixture({enabled:false,issued:1,remaining:2,cap:3,owner:'not returned'});
  assert.deepEqual(await f.send(action),[200,{ok:true,legendary:{enabled:false,issued:1,remaining:2,cap:3}}]);
  assert.deepEqual(f.calls,[['read_albaseraph_stock']]);
  assert.equal((await f.send({...action,user_id:'unneeded'}))[0],400);
  assert.equal(f.calls.length,1);
  const denied=fixture(null,{authorized:false});
  assert.equal((await denied.send(action))[0],401);
  assert.deepEqual(denied.calls,[]);
});
test('stock read failures and malformed aggregates return null, not a made-up count',async()=>{
  for(const f of [fixture(null),fixture(null,{error:{message:'missing'}}),fixture(null,{reject:true}),
    fixture({enabled:true,issued:2,remaining:2,cap:3}),fixture({enabled:'true',issued:0,remaining:3,cap:3})])
    assert.deepEqual(await f.send(action),[200,{ok:true,legendary:null}]);
  assert.deepEqual(await fixture({enabled:true,issued:3,remaining:0,cap:3}).send(action),
    [200,{ok:true,legendary:{enabled:true,issued:3,remaining:0,cap:3}}]);
});
