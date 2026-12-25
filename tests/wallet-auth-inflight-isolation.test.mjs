import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../js/paid-gacha-wallet.js',import.meta.url),'utf8');
const status=balance=>({ok:true,balance,free_balance:balance,paid_balance:0,draws_enabled:true,paid_draws_enabled:false,draws:[]});
const wait=async()=>{await new Promise(r=>setTimeout(r,15));for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
async function launch({profile='A',session='A',anonymous=false,sdkRejected=false,storageDenied=false}={}){
 const calls=[],display=[],events={};let authUser=session?{id:session,...(anonymous?{is_anonymous:true}:{})}:null,authListener,hold=false,pendingResolve;
 class Node{constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.dataset={};this.classList={contains:()=>false,toggle:()=>false};}append(...children){this.children.push(...children);for(const n of children)n.parentElement=this;}prepend(n){this.children.unshift(n);n.parentElement=this;}replaceChildren(...children){this.children=[];this.append(...children);}setAttribute(){}addEventListener(event,fn){this.handlers[event]=fn;}}
 const body=new Node('body'),head=new Node('head'),gacha=new Node('section');gacha.id='gacha';body.append(gacha);
 const lookup=(node,id)=>node.id===id?node:node.children.map(n=>lookup(n,id)).find(Boolean)??null;
 const document={readyState:'complete',body,head,getElementById:id=>lookup(body,id),createElement:tag=>new Node(tag),querySelector:()=>null,addEventListener:(e,f)=>{events[e]=f;}};
 const storage={getItem:()=>{if(storageDenied)throw Error('denied');return null;},setItem:()=>{throw Error('no storage writes expected');},removeItem:()=>{throw Error('no storage writes expected');}};
 const sessionObject=()=>authUser?{user:authUser,access_token:'fixture'}:null;
 const window={user:profile?{id:profile}:null,mushiverseCoinLinks:{install(){},wallet(...args){display.push(args);}},db:{
   auth:{getSession:async()=>{if(sdkRejected)throw Error('auth restore rejected');return {data:{session:sessionObject()}};},onAuthStateChange:fn=>{authListener=fn;}},
   functions:{invoke:async(_service,{body})=>{calls.push({owner:authUser?.id,...body});assert.equal(body.action,'unified_status');if(hold)return await new Promise(r=>{pendingResolve=r});return {data:status(authUser?.id==='A'?2000000:37)};}}
 }};
 vm.runInNewContext(ui,{document,window,Element:Node,localStorage:storage,sessionStorage:storage,setTimeout,clearTimeout});
 await wait();
 return {node:id=>document.getElementById(id),calls,display,get visible(){return display.at(-1);},
  startHeld:async()=>{hold=true;const promise=document.getElementById('mvPaidCoinRefresh').handlers.click();await wait();assert.equal(typeof pendingResolve,'function');return {promise};},
  auth:(id,event='SIGNED_IN')=>{authUser=id?{id}:null;authListener(event,sessionObject());},
  profile:id=>{window.user=id?{id}:null;events['mushiverse:profile-account']();},
  finishHeld:()=>{hold=false;pendingResolve({data:status(2000000)});}
 };
}
test('exact authenticated account balance: immediate auth invalidation even with held response and stale profile',async()=>{
 const a=await launch();
 assert.deepEqual(a.visible,['A',2000000,true]);assert.equal(a.node('mvPaidCoinPanel').hidden,false);
 const {promise}=await a.startHeld();
 a.auth('B'); // profile remains A until the separate profile event
 assert.deepEqual(a.visible,[null,0,true]);assert.equal(a.node('mvPaidCoinPanel').hidden,true);
 const afterSwitch=a.display.length;
 a.finishHeld();await promise;await wait();
 assert.equal(a.display.slice(afterSwitch).some(row=>row[0]==='A'),false);
 assert.equal(a.visible[0],null);
 a.profile('B');await wait();assert.deepEqual(a.visible,['B',37,true]);
 assert.deepEqual(a.calls.map(c=>c.owner),['A','A','B']);
 assert.ok(a.calls.every(c=>c.action==='unified_status'),'no new draw, grant, or other write');
});
test('signed-out busy refresh clears the old amount before the SDK request completes',async()=>{
 const a=await launch();const {promise}=await a.startHeld();a.auth(null,'SIGNED_OUT');
 assert.deepEqual(a.visible,[null,0,true]);assert.equal(a.node('mvPaidCoinPanel').hidden,true);
 a.finishHeld();await promise;await wait();assert.equal(a.visible[0],null);
 assert.equal(a.calls.length,2);
});
test('restored session waits for matching profile, then reads the original verified balance',async()=>{
 const a=await launch({profile:null,session:null});assert.equal(a.calls.length,0);
 a.auth('A');await wait();assert.equal(a.calls.length,0);assert.equal(a.visible[0],null);
 a.profile('A');await wait();assert.deepEqual(a.visible,['A',2000000,true]);assert.equal(a.calls.length,1);
});
test('anonymous sessions, rejected SDK and storage denial never invoke shared wallet',async()=>{
 for(const options of [{anonymous:true},{sdkRejected:true},{storageDenied:true}]){
  const a=await launch(options);assert.equal(a.calls.length,0);assert.equal(a.visible[0],null);assert.equal(a.node('mvPaidCoinPanel').hidden,true);
 }
});
