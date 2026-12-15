import test from 'node:test';
import assert from 'node:assert/strict';
import {handler,resource,base,client,callback,scope} from './http.mjs';
import {createHash} from 'node:crypto';
const issuer='https://test.onrender.com';
const code='a'.repeat(64),verifier='v'.repeat(64);
const hash=(s,type='hex')=>createHash('sha256').update(s).digest(type);
const msg=(method,params={})=>({id:1,jsonrpc:'2.0',method,params});
const sample={registered:6,windows:{month:{}},paid:{rarity:{},draws:0},albaseraph:{cap:3}};
function fixture(){
  const logs=[];
  let saved;
  const serve=handler({issuer,log:r=>logs.push(r),database:async(name,args)=>{
    if(name==='mv_connect_exchange'){
      if(saved||args.p_code!==code||args.p_challenge!==hash(verifier,'base64url'))return false;
      saved=args.p_digest;return true;
    }
    return saved===args.p_digest?{authorized:true,snapshot:args.p_snapshot?sample:null}:null;
  }});
  const exchange=async(extra={})=>serve(new Request(base+'/token',{method:'POST',body:new URLSearchParams({
    code,client_id:client,redirect_uri:callback,resource,scope,grant_type:'authorization_code',code_verifier:verifier,...extra
  })}));
  const send=(payload,token,headers={})=>serve(new Request(resource,{method:'POST',headers:{
    'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...headers},body:JSON.stringify(payload)}));
  return {send,serve,exchange,logs};
}
test('challenge and metadata, deny origin and invalid tokens',async()=>{
  const {send,serve}=fixture();
  const r=await send(msg('tools/list'));
  assert.equal(r.status,401);
  assert.ok(r.headers.get('www-authenticate').includes(base+'/resource'));
  assert.deepEqual((await (await serve(new Request(base+'/resource'))).json()).authorization_servers,[issuer]);
  assert.equal((await send(msg('ping'),code)).status,401);
  assert.equal((await send(msg('ping'),code,{origin:'https://invalid.example'})).status,403);
  assert.equal((await serve(new Request(resource))).status,405);
});
test('S256, audience, callback, scope, code reuse and log redaction',async()=>{
  const {exchange,logs}=fixture();
  for(const bad of [{scope:'write'},{code_verifier:'w'.repeat(64)},{resource:base},{redirect_uri:callback+'x'},{client_id:'other'}])
    assert.equal((await exchange(bad)).status,400);
  const session=await (await exchange()).json();
  assert.equal(session.expires_in,900);
  assert.equal((await exchange()).status,400);
  assert(!JSON.stringify(logs).includes(session.access_token));
  assert(!JSON.stringify(logs).includes(code));
});
test('legacy initialization, read-only tools and exact catalogue',async()=>{
  const {send,exchange}=fixture();
  const {access_token:t}=await (await exchange()).json();
  const call=async p=>(await send(p,t)).json();
  assert.equal((await call(msg('initialize',{protocolVersion:'2025-11-25'}))).result.protocolVersion,'2025-11-25');
  assert.equal((await send({jsonrpc:'2.0',method:'notifications/initialized'},t)).status,202);
  const {tools}=(await call(msg('tools/list'))).result;
  assert.equal(tools.length,7);
  for(const {name,annotations} of tools){
    assert(annotations.readOnlyHint);
    assert((await call(msg('tools/call',{name}))).result.structuredContent);
  }
  const cards=[];
  for(let page=1;page<=8;page++)cards.push(...(await call(msg('tools/call',{name:'mushiverse_catalogue',arguments:{page}}))).result.structuredContent.items);
  assert.equal(new Set(cards.map(c=>c.id)).size,400);
  for(const params of [{name:'grant'},{name:'mushiverse_report',arguments:{sql:'x'}},{name:'mushiverse_catalogue',arguments:{page:9}}])
    assert.equal((await call(msg('tools/call',params))).error.code,-32602);
});
test('modern discovery and header matching',async()=>{
  const {send,exchange}=fixture();
  const {access_token:t}=await (await exchange()).json();
  const v='2026-07-28',p=msg('server/discover',{_meta:{'io.modelcontextprotocol/protocolVersion':v,'io.modelcontextprotocol/clientInfo':{name:'test',version:'1'},'io.modelcontextprotocol/clientCapabilities':{}}});
  const h={'mcp-protocol-version':v,'mcp-method':p.method};
  assert.equal((await send(p,t)).status,400);
  assert.equal((await (await send(p,t,h)).json()).result.supportedVersions[0],v);
});
test('request limit and fail closed when database is unavailable',async()=>{
  const {send}=fixture();
  for(let i=0;i<180;i++)await send(msg('ping'));
  assert.equal((await send(msg('ping'))).status,429);
  const serve=handler({issuer,database:async()=>{throw Error('secret')}});
  const r=await serve(new Request(resource,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+code},body:JSON.stringify(msg('ping'))}));
  assert.equal(r.status,503);assert(!String(await r.text()).includes('secret'));
});

import {progress,sales} from './sources.mjs';
test('Apple evidence is time-bound, separate by currency and absent by default',()=>{
  const row={period:['2026-12-01','2026-12-09'],has_matching_rows:true,alerts:[],
    customer_net_by_currency:{JPY:'160'},proceeds_net_by_currency:{JPY:'100.12'}};
  row.countries=[{...row,country:'JP'}];
  const compute=()=>sales(JSON.stringify({day:row,month:row}));
  assert.equal(sales(null).month,null);
  assert.equal(compute().day,null);
  assert.equal(compute().month.targetGapJPY,999840);
  row.customer_net_by_currency.USD='1.99';
  assert.equal(compute().month.targetGapJPY,null);
  row.alerts=['missing'];
  assert.equal(compute().month,null);
});
test('GitHub source finds current battle development and PR 61 without leaking metadata',async()=>{
  assert.equal(await progress(async()=>{throw Error('unavailable')}),null);
  const sha='a'.repeat(40), battle='b'.repeat(40), prefix='https://api.github.com/repos/zeazzi244-jpg/mushiverse';
  const paths=[];
  const data=await progress(async(url,options)=>{
    assert(url.startsWith(prefix+'/'));
    assert.equal(options.headers.authorization,undefined);
    assert.equal(options.redirect,'error');
    paths.push(decodeURIComponent(url.slice(prefix.length)));
    if(url===prefix+'/pulls/61')return Response.json({number:61,state:'closed',merged:true,draft:false,title:'private'});
    const name=decodeURIComponent(url.split('/').at(-1));
    if(name==='main')return Response.json({name,commit:{sha,author:'private'}});
    if(name==='dev/battle-first-navigation')return Response.json({name,commit:{sha:battle}});
    return new Response(null,{status:404});
  },0);
  assert.equal(data.asOf,'1970-01-01T00:00:00.000Z');
  assert.equal(data.branches.main,sha);
  assert.equal(data.branches['dev/battle-first-navigation'],battle);
  assert.equal(data.branches['dev/next-growth'],null);
  assert.deepEqual(data.pullRequest61,{number:61,state:'closed',draft:false,merged:true});
  assert.equal(paths.length,6);
  assert(!JSON.stringify(data).includes('private'));
});
test('GitHub source preserves partial availability and rejects mismatched branch names',async()=>{
  const data=await progress(async url=>{
    if(url.endsWith('/pulls/61'))throw Error('unavailable');
    const name=decodeURIComponent(url.split('/').at(-1));
    return Response.json({name:name==='main'?'other':name,commit:{sha:'c'.repeat(40)}});
  });
  assert.equal(data.branches.main,null);
  assert.equal(data.branches['dev/mushiverse-connect'],'c'.repeat(40));
  assert.equal(data.pullRequest61,null);
});

test('notifications never request an aggregate or trigger enrichment',async()=>{
  const reads=[];
  let enrichCalls=0;
  const serve=handler({issuer,database:async(name,args)=>{
    assert.equal(name,'mv_connect_read');
    reads.push(args.p_snapshot);
    return {authorized:true,snapshot:args.p_snapshot?sample:null};
  },enrich:async s=>{enrichCalls++;return s;}});
  const send=payload=>serve(new Request(resource,{method:'POST',headers:{
    'content-type':'application/json',authorization:'Bearer '+code
  },body:JSON.stringify(payload)}));
  assert.equal((await send({jsonrpc:'2.0',method:'tools/call',params:{name:'mushiverse_report'}})).status,202);
  assert.equal((await send({jsonrpc:'2.0',method:'notifications/initialized'})).status,202);
  assert.deepEqual(reads,[false,false]);
  assert.equal(enrichCalls,0);
  assert.equal((await send(msg('tools/call',{name:'mushiverse_report'}))).status,200);
  assert.deepEqual(reads,[false,false,true]);
  assert.equal(enrichCalls,1);
});
