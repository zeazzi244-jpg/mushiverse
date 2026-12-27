import test from 'node:test';
import assert from 'node:assert/strict';
import {recordFreshSignup,hasFreshSignup,clearFreshSignup,loadPartner,createPartnerReceiptState,mergeStarterReceipt} from '../js/first-partner-tutorial.mjs';
const memory=()=>{const map=new Map();return{getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};};
test('first partner signup proof is explicit, fresh, nonanonymous, owner-scoped and one-time',()=>{
 const store=memory(),now=Date.parse('2026-12-26T04:00:00Z');
 const a={id:'a',created_at:new Date(now).toISOString(),identities:[{id:'sign-up'}]};
 assert.equal(recordFreshSignup(store,{...a,identities:[]},now),false);
 assert.equal(recordFreshSignup(store,{...a,is_anonymous:true},now),false);
 assert.equal(recordFreshSignup(store,{...a,created_at:new Date(now-600000).toISOString()},now),false);
 assert.equal(recordFreshSignup(store,a,now),true);
 assert.equal(hasFreshSignup(store,a),true);
 assert.equal(hasFreshSignup(store,{...a,id:'b'}),false);
 assert.equal(hasFreshSignup(store,{...a,created_at:new Date(now+1).toISOString()}),false);
 clearFreshSignup(store,a.id);assert.equal(hasFreshSignup(store,a),false);
});

test('server receipt is owner-bound, authenticated and one display copy without mutating original cards',async()=>{
 const card={id:'mv-classic-001',rarity:'N',name:'first'},other={id:'mv-classic-002',rarity:'N',name:'other'};
 let current='a',calls=0;
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'a'},access_token:'fixture'}}})},rpc:async()=>{calls++;return {data:{cardId:card.id,rarity:'N',stage:'battle'}}}};
 assert.equal(await loadPartner(client,'b','resume',()=>current,[card,other]),null);
 assert.equal(calls,0);
 const receipt=await loadPartner(client,'a','resume',()=>current,[card,other]);
 assert.deepEqual(receipt,{owner:'a',stage:'battle',card,source:'server-receipt',status:'pending'});
 const originals=[{...card,source:'draw'},other],display=mergeStarterReceipt(originals,receipt);
 assert.equal(originals.length,2);assert.equal(display.length,3);
 assert.equal(mergeStarterReceipt(display,receipt).length,3);
 assert.deepEqual(mergeStarterReceipt(display,null),originals);
 const pending=loadPartner({...client,rpc:async()=>{current='b';return{data:{cardId:card.id,rarity:'N',stage:'battle'}}}},'a','resume',()=>current,[card]);
 assert.equal(await pending,null);
 assert.equal(await loadPartner({...client,auth:{getSession:async()=>({data:{session:{user:{id:'a'}}}})}},'a','resume',()=> 'a',[card]),null);
});
test('receipt generation rejects prior-account responses and stage regression',()=>{
 const card={id:'mv-classic-001',rarity:'N',name:'first'};
 const record=stage=>({owner:'a',stage,card,status:stage==='battle'?'pending':'completed'});
 const state=createPartnerReceiptState();state.reset('a');const token=state.token('a');
 assert.equal(state.apply('a',token,record('invite')).stage,'invite');
 assert.equal(state.apply('a',token,record('battle')).stage,'invite');
 state.reset('b');state.reset('a');assert.equal(state.apply('a',token,record('home')),null);
 assert.equal(state.snapshot('a'),null);
});
