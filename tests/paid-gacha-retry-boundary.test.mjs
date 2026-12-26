import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../js/paid-gacha-wallet.js',import.meta.url),'utf8');
const id='12345678-1234-4123-a456-426614174000', key='mushiverse-paid-draw-pending:alice';
const wait=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
async function launch({raw=JSON.stringify({id,count:10}), enabled=true, settlement=null, statusRows=[], anonymous=false}={}) {
 const local=new Map([[key,raw]]), session=new Map(), calls=[], docHandlers={};
 let generated=0, balance=1000;
 const store=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
 class FakeElement {
   constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.dataset={};this.classList={contains:()=>false,toggle:()=>false};}
   append(...children){this.children.push(...children);for(const node of children)node.parentElement=this;}
   prepend(node){this.children.unshift(node);node.parentElement=this;}
   replaceChildren(...nodes){this.children=[];this.append(...nodes);}
   setAttribute(){}
   addEventListener(event,handler){this.handlers[event]=handler;}
 }
 const body=new FakeElement('body'), head=new FakeElement('head'), gacha=new FakeElement('section');
 gacha.id='gacha';body.append(gacha);
 const lookup=(node,id)=>node.id===id?node:node.children.map(n=>lookup(n,id)).find(Boolean)??null;
 const document={readyState:'complete',body,head,getElementById:id=>lookup(body,id),createElement:tag=>new FakeElement(tag),
   querySelector:()=>null,addEventListener:(event,fn)=>{docHandlers[event]=fn;}};
 const user={id:'alice',...(anonymous?{is_anonymous:true}:{})};
 const window={user,crypto:{randomUUID(){generated++;return '98765432-1234-4abc-a123-426614174000';}},db:{
   auth:{getSession:async()=>({data:{session:{user,access_token:'test'}}})},
   functions:{invoke:async(service,{body})=>{
     calls.push({...body});assert.equal(service,'paid-gacha-wallet');
     switch(body.action){
      case 'unified_status':return {data:{ok:true,balance,free_balance:balance,paid_balance:0,draws_enabled:enabled,paid_draws_enabled:false,draws:statusRows}};
      case 'unified_receipt':return {data:settlement??{ok:false,error:'draw_receipt_not_found'}};
      case 'unified_draw':
       balance-=body.count===10?450:50;
       return {data:{ok:true,draw_id:body.draw_id,results:Array.from({length:body.count},()=>({card_id:1,rarity:'N'})),balance,free_balance:balance,paid_balance:0}};
      default:throw Error('unexpected endpoint '+body.action);
     }
   }}
 }};
 vm.runInNewContext(ui,{document,window,Element:FakeElement,localStorage:store(local),sessionStorage:store(session),setTimeout,clearTimeout});
 await wait();
 const node=id=>document.getElementById(id);
 const click=async id=>{await node(id).handlers.click();await wait();};
 return {local,calls,node,click,generated:()=>generated,getBalance:()=>balance};
}
test('actual reopen/retry button only checks; matching priced button may replay the original ID',async()=>{
 const a=await launch();
 assert.equal(a.node('mvPaidCoinSingle').disabled,true);assert.equal(a.node('mvPaidCoinTen').disabled,true);
 await a.click('mvPaidCoinRetry');
 assert.deepEqual(a.calls.filter(c=>c.action!=='unified_status'),[{action:'unified_receipt',draw_id:id,count:10}]);
 assert.equal(a.getBalance(),1000);assert.equal(a.local.get(key),JSON.stringify({id,count:10}));
 assert.equal(a.node('mvPaidCoinSingle').disabled,true);assert.equal(a.node('mvPaidCoinTen').disabled,false);
 await a.click('mvPaidCoinSingle');assert.equal(a.calls.filter(c=>c.action==='unified_draw').length,0);
 await a.click('mvPaidCoinTen');assert.deepEqual(a.calls.filter(c=>c.action==='unified_draw'),[{action:'unified_draw',draw_id:id,count:10}]);
 assert.equal(a.generated(),0);assert.equal(a.getBalance(),550);assert.equal(a.local.has(key),false);
});
test('sales paused: checking never spends or enables another draw',async()=>{
 const a=await launch({enabled:false});await a.click('mvPaidCoinRetry');
 assert.deepEqual(a.calls.filter(c=>c.action!=='unified_status'),[{action:'unified_receipt',draw_id:id,count:10}]);
 assert.equal(a.node('mvPaidCoinTen').disabled,true);await a.click('mvPaidCoinTen');assert.equal(a.getBalance(),1000);
 assert.equal(a.local.has(key),true);
});
test('settled pending receipt is recovered without another draw',async()=>{
 const a=await launch({settlement:{ok:true,draw_id:id,results:Array.from({length:10},()=>({card_id:1,rarity:'N'})),balance:550,free_balance:550,paid_balance:0}});
 await a.click('mvPaidCoinRetry');assert.equal(a.local.has(key),false);assert.equal(a.calls.filter(c=>c.action==='unified_draw').length,0);assert.equal(a.generated(),0);
});
test('malformed pending storage is preserved; no new draw ID',async()=>{
 for(const raw of ['null','{}','{"id":"not-a-uuid","count":1}',JSON.stringify({id,count:3}),'{']){
   const a=await launch({raw});assert.equal(a.node('mvPaidCoinSingle').disabled,true);
   await a.click('mvPaidCoinSingle');await a.click('mvPaidCoinRetry');
   assert.equal(a.local.get(key),raw);assert.equal(a.generated(),0);assert.equal(a.calls.filter(c=>c.action==='unified_draw').length,0);
 }
});
test('incomplete history row is not proof of settlement; only complete matching receipt clears pending',async()=>{
 const a=await launch({statusRows:[{draw_id:id,draw_count:1,results:[{card_id:1,rarity:'N'}]}]});
 assert.equal(a.local.has(key),true);
 const incomplete=await launch({statusRows:[{draw_id:id,draw_count:10,results:[]}]});assert.equal(incomplete.local.has(key),true);
 const complete=await launch({statusRows:[{draw_id:id,draw_count:10,results:Array.from({length:10},()=>({card_id:1,rarity:'N'}))}]});assert.equal(complete.local.has(key),false);
 assert.equal(a.calls.filter(c=>c.action==='unified_draw').length,0);
});
test('anonymous session does not invoke wallet or enable priced buttons',async()=>{
 const a=await launch({anonymous:true});assert.equal(a.calls.length,0);assert.equal(a.node('mvPaidCoinPanel').hidden,true);
 await a.click('mvPaidCoinRetry');await a.click('mvPaidCoinTen');assert.equal(a.calls.length,0);
});
