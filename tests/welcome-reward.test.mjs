import test from 'node:test';
import assert from 'node:assert/strict';
import {welcomeRpc,WELCOME_VERSION} from '../js/welcome-reward.mjs';
const id='owner-a';
const data=(state='received',owner=id,amount=100)=>({data:{version:WELCOME_VERSION,state,owner,amount}});
function fixture({session={user:{id},access_token:'bound-verified'},result=data(),afterHeader}={}){
 const calls=[];
 const client={auth:{getSession:async()=>({data:{session}})},rpc:(name,input)=>{
  calls.push({name,input});return {setHeader:(name,value)=>{
   calls.push({name,value});return afterHeader?afterHeader():Promise.resolve(result);
  }};
 }};
 return {client,calls};
}
test('welcome request uses exactly bound session token and fixed action, never owner or amount',async()=>{
 const f=fixture();
 assert.equal(await welcomeRpc(f.client,id,'claim',()=>true),'received');
 assert.deepEqual(f.calls,[{name:'welcome_reward_v1',input:{p_action:'claim'}},{name:'Authorization',value:'Bearer bound-verified'}]);
});
test('wrong owner, anonymous, missing token, forged action or unbound client never claim',async()=>{
 for(const session of [{user:{id:'owner-b'},access_token:'b'},{user:{id,is_anonymous:true},access_token:'a'},{user:{id}}]){
  const f=fixture({session});assert.equal(await welcomeRpc(f.client,id,'claim',()=>true),null);assert.equal(f.calls.length,0);
 }
 const f=fixture();assert.equal(await welcomeRpc(f.client,id,'grant',()=>true),null);assert.equal(f.calls.length,0);
 f.client.rpc=()=>Promise.resolve(data());assert.equal(await welcomeRpc(f.client,id,'claim',()=>true),null);
});
test('invalid response is rejected, never shown as a gift',async()=>{
 for(const result of [data('received','foreign'),data('received',id,200),data('unknown'),{error:{message:'offline'}},{data:null}]){
  const f=fixture({result});assert.equal(await welcomeRpc(f.client,id,'claim',()=>true),null);
 }
});
test('account epoch guard rejects delayed result and missing session; bounded timeout',async()=>{
 let fresh=true,release;
 const f=fixture({afterHeader:()=>new Promise(resolve=>release=resolve)});
 const work=welcomeRpc(f.client,id,'claim',()=>fresh,100);
 while(!release)await new Promise(resolve=>setImmediate(resolve));
 fresh=false;release(data());
 assert.equal(await work,null);
 const g=fixture({afterHeader:()=>new Promise(()=>{})});
 assert.equal(await welcomeRpc(g.client,id,'claim',()=>true,10),null);
});
test('OFF and temporary daily cap do not masquerade as a successful gift',async()=>{
 for(const state of ['off','ineligible','ready','deferred','unavailable']){
  const f=fixture({result:data(state)});assert.equal(await welcomeRpc(f.client,id,'status',()=>true),state);
 }
});
