import test from 'node:test';
import assert from 'node:assert/strict';
import {createPartnerReceiptState,mergeStarterReceipt,loadPartner,withPartnerTimeout} from '../js/first-partner-tutorial.mjs';
const card={id:'mv-classic-001',name:'starter',rarity:'N'},other={id:'mv-classic-002',name:'other',rarity:'N'};
const rec=(owner,stage,c=card)=>({owner,stage,card:c,status:stage==='battle'?'pending':'completed'});
test('late resume never regresses a settled tutorial stage or rerolls a partner',()=>{
 const state=createPartnerReceiptState();state.reset('a');const t=state.token('a');
 assert.equal(state.apply('a',t,rec('a','battle')).stage,'battle');
 assert.equal(state.apply('a',t,rec('a','invite')).stage,'invite');
 assert.equal(state.apply('a',t,rec('a','battle')).stage,'invite');
 assert.equal(state.apply('a',t,rec('a','home',other)).card.id,card.id);
 assert.equal(state.apply('a',t,rec('a','home')).stage,'home');
 assert.equal(state.apply('a',t,null).stage,'home');
});
test('A to B to A cannot revive a pending request from the old A session',()=>{
 const state=createPartnerReceiptState();state.reset('a');const t=state.token('a');
 state.apply('a',t,rec('a','battle'));state.reset('b');
 assert.equal(state.snapshot('a'),null);assert.equal(state.snapshot('b'),null);
 state.reset('a');assert.notEqual(state.token('a'),t);
 assert.equal(state.apply('a',t,rec('a','home')),null);
 assert.equal(state.apply('a',state.token('a'),rec('b','home')),null);
});
test('starter is restored once without removing genuine duplicate draws or mixing owners',()=>{
 const drawn=[{name:card.name,rarity:'N'},{name:card.name,rarity:'N'}];
 const one=mergeStarterReceipt(drawn,rec('a','home'));
 assert.equal(one.length,3);assert.deepEqual(mergeStarterReceipt(one,rec('a','home')),one);
 assert.deepEqual(mergeStarterReceipt(one,null),drawn);
 assert.equal(mergeStarterReceipt(one,rec('b','battle',other)).at(-1).id,other.id);
});
test('only verified current session and known N server receipt can display a starter',async()=>{
 let owner='a',calls=0;const client={auth:{getSession:async()=>({data:{session:{user:{id:'a'}}}})},rpc:async(name,body)=>{calls++;assert.equal(name,'first_partner_v1');assert.deepEqual(body,{action:'resume'});return {data:{cardId:card.id,rarity:'N',stage:'battle'}}}};
 assert.deepEqual(await loadPartner(client,'a','resume',()=>owner,[card]),rec('a','battle'));
 owner='b';assert.equal(await loadPartner(client,'a','resume',()=>owner,[card]),null);assert.equal(calls,1);
 owner='a';assert.equal(await loadPartner(client,'a','resume',()=>owner,[]),null);
 assert.equal(await loadPartner(client,'a','resume',()=>owner,[{...card,rarity:'SSR'}]),null);
});
test('network timeout returns control for safe retry even when the original request stalls',async()=>{
 await assert.rejects(withPartnerTimeout(new Promise(()=>{}),5),/first_partner_timeout/);
 assert.equal(await withPartnerTimeout(Promise.resolve('resume'),50),'resume');
});
