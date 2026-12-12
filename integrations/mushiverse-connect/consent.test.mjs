import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {base,client,scope,resource,callback} from './http.mjs';

const script=readFileSync(new URL('./consent.js',import.meta.url),'utf8').replace(/^import .*?;\n/,'');
function simulate(extra={},framed=false){
  const issuer='https://example.onrender.com', calls=[],redirects=[];
  const form={hidden:true,querySelector:()=>({value:'fixture'}),reset(){}};
  const search=new URLSearchParams({state:'test',client_id:client,redirect_uri:callback,resource,scope,
    response_type:'code',code_challenge:'z'.repeat(43),code_challenge_method:'S256',...extra});
  const replies=[{access_token:'fixture-one',user:{factors:[{factor_type:'totp',status:'verified',id:'factor'}]}},
    {id:'challenge'},{access_token:'fixture-two'},'a'.repeat(64)];
  const self={};
  runInNewContext(script,{config:{issuer,key:'demo',base,scope},URL,URLSearchParams,AbortSignal,
    window:{top:framed?{}:self,self},location:{search:'?'+search,origin:issuer,replace:v=>redirects.push(v)},
    history:{replaceState(){}},document:{querySelector:()=>form,getElementById:()=>({})},
    fetch:async(url,params)=>{calls.push([url,params]);return Response.json(replies.shift());}});
  return {form,calls,redirects};
}
test('invalid requests stay inert, even inside a frame',()=>{
  for(const item of [{scope:'write'},{resource:base},{client_id:'other'},{redirect_uri:callback+'/'},{state:''},{code_challenge_method:'plain'}]){
    const {form,calls}=simulate(item);assert.equal(form.hidden,true);assert.equal(calls.length,0);
  }
  assert.equal(simulate({},true).form.hidden,true);
});
test('only an explicit approval can send MFA, callback never receives a session',async()=>{
  const {form,calls,redirects}=simulate();
  assert.equal(form.hidden,false);assert.equal(calls.length,0);
  await form.onsubmit({preventDefault(){}});
  assert.equal(calls.length,4);
  assert(calls.every(([url])=>new URL(url).origin===new URL(base).origin));
  assert.equal(calls[3][1].headers.Authorization,'Bearer fixture-two');
  const next=new URL(redirects[0]);
  assert.equal(next.origin+next.pathname,callback);
  assert.deepEqual([...next.searchParams.keys()],['code','state','iss']);
});
