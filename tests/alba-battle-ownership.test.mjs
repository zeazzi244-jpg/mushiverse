import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scanAlbaHistory} from '../js/alba-battle-ownership.mjs';
const common=Array.from({length:50},(_,i)=>({draw_id:'n'+i,results:[{card_id:1,rarity:'N'}]}));
const lr={draw_id:'a',results:[{card_id:101,rarity:'LR',edition:1}]};
const hasProof=rows=>rows.some(r=>r.results.some(c=>c.card_id===101&&c.rarity==='LR'&&c.edition===1));
test('LR owner beyond first 50 receipts: same page 1 restores assist',async()=>{
 const called=[], pages=[common,[lr]];
 const verdict=await scanAlbaHistory({current:()=>true,readPage:p=>{called.push(p);return {ok:true,page:p,draws:pages[p],has_more:p===0}},hasProof});
 assert.equal(verdict,'owned');assert.deepEqual(called,[0,1]);assert.equal(pages[0].length,50);
});
test('non-owner only established by complete server history',async()=>{
 assert.equal(await scanAlbaHistory({current:()=>true,readPage:p=>({ok:true,page:p,draws:[],has_more:false}),hasProof}),'not-owned');
});
test('account switch during page fetch does not establish current ownership',async()=>{
 let active=true;
 assert.equal(await scanAlbaHistory({current:()=>active,readPage:p=>{active=false;return {ok:true,page:p,draws:[lr],has_more:false}},hasProof}),'unknown');
});
test('network failure, stale page, malformed page and truncated 101 pages remain unknown',async()=>{
 for(const readPage of [()=>{throw Error('network')},p=>({ok:true,page:p+1,draws:[lr],has_more:false}),p=>({ok:true,page:p,draws:[lr],has_more:true}),p=>({ok:true,page:p,draws:common,has_more:true})]){
  assert.equal(await scanAlbaHistory({current:()=>true,readPage,hasProof}),'unknown');
 }
});
test('normal and story prep connect current account verified resolver, no first-partner assist',()=>{
 const wallet=readFileSync('js/paid-gacha-wallet.js','utf8'),battle=readFileSync('js/card-battle.js','utf8'),prep=readFileSync('js/battle-v1-preview.mjs','utf8');
 assert.match(wallet,/readPage:p=>invoke\(\{action:'unified_status',page:p\}\)/);
 assert.match(wallet,/catalogueCertificates\(rows\).length>0/);
 assert.match(wallet,/albaBattleProof=null; albaBattleRequest=null/);
 assert.match(battle,/resolveAssist:account&&!firstPartner&&typeof window\.mushiverseResolveDuelSeraph/);
 assert.match(prep,/verdict==='owned'&&config.canAssist\?\.\(\)===true/);
 assert.match(prep,/assist&&config.canAssist&&!config.canAssist\(\)/);
 assert.match(prep,/if\(assistLookup!==token\|\|config!==token.config\|\|!valid\(\)\)return/);
 assert.match(prep,/if\(!game&&phase==='prep'&&selected\)render\(\)/);
});
