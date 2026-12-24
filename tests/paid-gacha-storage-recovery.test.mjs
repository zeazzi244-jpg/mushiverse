import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ui=readFileSync('js/paid-gacha-wallet.js','utf8');
test('malformed persistent or legacy pending receipts are preserved without new draw IDs',()=>{
 const key='mushiverse-paid-draw-pending:alice';
 const functions=ui.slice(ui.indexOf('  function pendingKey'),ui.indexOf('  const message'));
 for(const raw of ['null','{}','{"count":1,"id":"not-a-uuid"}','{"count":3,"id":"12345678-1234-4123-a456-426614174000"}','{']){
  for(const where of ['persistent','legacy']){
   const persistent=new Map(),legacy=new Map();(where==='persistent'?persistent:legacy).set(key,raw);
   const storage=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
   const ctx={localStorage:storage(persistent),sessionStorage:storage(legacy)};
   const api=vm.runInNewContext("let missingReceipt; const STORAGE='mushiverse-paid-draw-pending:',account='alice';"+functions+';({pendingRead,pendingSave})',ctx);
   assert.throws(()=>api.pendingRead(),/Invalid pending draw|JSON|position|property/i);
   assert.equal((where==='persistent'?persistent:legacy).get(key),raw);
   assert.equal(persistent.size,where==='persistent'?1:0);
  }
 }
});
test('storage denial, SDK rejection or anonymous session fails closed',async()=>{
 const kidsSource=ui.slice(ui.indexOf('  const kids ='),ui.indexOf('  let busy'));
 const sessionSource=ui.slice(ui.indexOf('  async function sessionUser()'),ui.indexOf('  async function invoke'));
 let calls=0;
 const ctx={window:{user:{id:'a'},db:{auth:{getSession:async()=>{calls++;throw Error('denied')}}}},document:{body:{classList:{contains:()=>false}}},localStorage:{getItem:()=>{throw Error('storage denied')}}};
 const session=vm.runInNewContext(kidsSource+sessionSource+';sessionUser',ctx);
 assert.equal(await session(),null);assert.equal(calls,0);
 ctx.localStorage.getItem=()=>null;
 assert.equal(await session(),null);assert.equal(calls,1);
 ctx.window.db.auth.getSession=async()=>({data:{session:{user:{id:'a',is_anonymous:true},access_token:'mock'}}});
 assert.equal(await session(),null);
 ctx.window.db.auth.getSession=async()=>({data:{session:{user:{id:'a'},access_token:'mock'}}});
 assert.equal((await session()).id,'a');
});
