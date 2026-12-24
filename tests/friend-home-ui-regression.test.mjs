import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Deliberately small DOM fixture: asynchronous requests are controlled locally
// and no real account, Supabase endpoint, storage, purchase or browser is used.
function fixture(){
 const listeners=new Map(),classes=new Set(),observers=[];
 let doc;
 class Node {
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.text='';this.attrs={};this.events=new Map();this.hidden=false;this.disabled=false;this.open=false;this.value='';}
  append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}}
  replaceChildren(...nodes){for(const old of this.children)old.parentElement=null;this.children=[];this.text='';this.append(...nodes);}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
  set textContent(t){this.replaceChildren();this.text=String(t);}
  get childElementCount(){return this.children.length;}
  get lastElementChild(){return this.children.at(-1);}
  get isConnected(){return this===doc.body||Boolean(this.parentElement?.isConnected);}
  setAttribute(k,v){this.attrs[k]=String(v);}
  remove(){if(!this.parentElement)return;const p=this.parentElement;p.children=p.children.filter(n=>n!==this);this.parentElement=null;}
  addEventListener(type,fn){const a=this.events.get(type)||[];a.push(fn);this.events.set(type,a);}
  emit(type){for(const fn of this.events.get(type)||[])fn({preventDefault(){}});}
  click(){if(this.disabled||this.hidden)return;this.emit('click');return this.onclick?.();}
  focus(){doc.activeElement=this;}
  showModal(){this.open=true;}
  close(){this.open=false;this.emit('close');}
 }
 const body=new Node('body');body.classList={contains:k=>classes.has(k)};body.dataset={screen:'profile'};
 const intro=new Node('section'),host=new Node('div');host.id='mv86Stats';body.append(intro,host);
 const introNews=new Node('div'),newsBtn=new Node('button');introNews.append(newsBtn);intro.append(introNews);
 const publicDialog=new Node('dialog');publicDialog.id='mv105PublicProfile';body.append(publicDialog);
 const walk=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.flatMap(n=>walk(n,predicate))];
 doc={body,documentElement:{lang:'ja'},activeElement:body,createElement:tag=>new Node(tag),getElementById:id=>walk(body,n=>n.id===id)[0]||null,querySelector:s=>s==='#profile>.mvSectionIntro'?intro:null,addEventListener:(type,fn)=>{const a=listeners.get(type)||[];a.push(fn);listeners.set(type,a);}};
 const dispatch=type=>{for(const fn of listeners.get(type)||[])fn();};
 const flush=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
 let locale='ja',pendingQuery=null,queries=0,rpcCount=0,authCount=0,writeCount=0,failWrite=false;
 const edges=[['owner','p0'],['p0','owner'],['owner','p1']];
 const candidates=Array.from({length:20},(_,i)=>({user_id:'p'+i,display_name:'Peer '+i}));
 const db={auth:{getUser:async()=>{authCount++;return {data:{user:{id:window.user.id}}};}},rpc:async(name,args)=>{
   assert.equal(name,'my_follow_list_v1');rpcCount++;
   return {data:edges.filter(([a,b])=>args.direction==='followers'?b===args.expected_owner:a===args.expected_owner).map(([a,b])=>({peer_id:a===args.expected_owner?b:a,display_name:'Peer '+(a===args.expected_owner?b:a).slice(1)}))};
  },from(table){if(table==='user_follows')return {insert:async row=>{writeCount++;if(failWrite)return {error:Error('mock denied')};edges.push([row.follower_id,row.followed_id]);return {error:null};}};
   assert.equal(table,'gacha_collection_leaderboard');return {select:()=>({ilike:()=>({limit:async()=>{queries++;if(pendingQuery)return pendingQuery;return {data:candidates,error:null};}})})};}};
 const window={user:{id:'owner'},db,globalPreferredLanguage:()=>locale,mushiverseIsLocallyBlocked:()=>false,confirm:()=>true,mushiverseHomeNews:{mount(){},update(){}}};
 const context={window,document:doc,localStorage:{getItem:()=>null},MutationObserver:class {constructor(cb){observers.push(cb);}observe(){}}};
 runInNewContext(readFileSync(new URL('../js/friend-home.js',import.meta.url),'utf8'),context);
 window.mushiverseFriends.mount();
 const dialog=doc.getElementById('mvFriendDialog'),form=walk(dialog,n=>n.tagName==='FORM')[0],input=form.children[0];
 const search=(q='Peer')=>{input.value=q;input.emit('input');form.emit('submit');};
 const getResultRow=i=>walk(dialog,n=>n.tagName==='LI'&&n.children[0]?.textContent.startsWith('Peer '+i))[0];
 const searchArea=dialog.children.slice(3).find(n=>n.tagName==='DIV');
 const resultButtons=()=>walk(searchArea,n=>n.tagName==='BUTTON');
 return {window,doc,dialog,form,input,flush,dispatch,search,walk,publicDialog,getResultRow,resultButtons,searchArea,
  counters:()=>({rpcCount,authCount,queries,writeCount}),setLocale:v=>{locale=v;dispatch('mushiverse:language-changed');},
  fail:()=>{failWrite=true;},deferSearch:p=>{pendingQuery=p;},kids:()=>{classes.add('mv128Kids');for(const fn of observers)fn();}};
}

test('20 public search results use one two-direction relationship snapshot; 8 locales reread no RPC',async()=>{
 const f=fixture();await f.flush();f.window.mushiverseFriends.open();await f.flush();
 const before=f.counters();f.search();await f.flush();
 const after=f.counters();
 assert.equal(after.queries-before.queries,1);
 assert.equal(after.rpcCount-before.rpcCount,2,'a single verified paginated snapshot, not one read per peer');
 assert.equal(after.writeCount,0);
 assert.equal(f.resultButtons().length,20);
 for(const [locale,text] of [['ja','フレンド申請'],['en','Add friend'],['ko','친구 요청'],['zh-Hans','添加好友'],['zh-Hant','新增好友'],['es','Añadir amigo'],['fr','Ajouter'],['de','Freund hinzufügen']]){
  f.setLocale(locale);
  assert.equal(f.resultButtons()[2].textContent,text);
 }
 assert.equal(f.counters().rpcCount,after.rpcCount,'language redraw must not requery');
});

test('search request failure is rendered in the actual result row and no stale search can act after input change',async()=>{
 const f=fixture();await f.flush();f.window.mushiverseFriends.open();await f.flush();f.search();await f.flush();f.fail();
 const btn=f.resultButtons()[2];await btn.click();await f.flush();
 assert.equal(f.counters().writeCount,1);
 assert.match(f.searchArea.textContent,/確認できません。再度お試しください/);
 const detached=f.resultButtons()[3];f.input.value='different';f.input.emit('input');
 await detached.click();assert.equal(f.counters().writeCount,1);
 let resolve;f.deferSearch(new Promise(r=>{resolve=r;}));f.search('Late');await f.flush();
 f.input.value='different';f.input.emit('input');resolve({data:[{user_id:'late',display_name:'Late Person'}],error:null});await f.flush();
 assert.doesNotMatch(f.dialog.textContent,/Late Person/);
});

test('account/kids changes close both friend and public profile dialogs, rejecting late search results',async()=>{
 const f=fixture();await f.flush();f.window.mushiverseFriends.open();await f.flush();
 let resolve;f.deferSearch(new Promise(r=>{resolve=r;}));f.search('Pending');await f.flush();f.publicDialog.showModal();
 f.window.user={id:'other'};f.dispatch('mushiverse:profile-account');
 assert.equal(f.dialog.open,false);assert.equal(f.publicDialog.open,false);
 f.window.user={id:'owner'};f.dispatch('mushiverse:profile-account');f.window.mushiverseFriends.open();
 resolve({data:[{user_id:'late',display_name:'Old session'}],error:null});await f.flush();
 assert.doesNotMatch(f.dialog.textContent,/Old session/);
 f.publicDialog.showModal();f.kids();assert.equal(f.dialog.open,false);assert.equal(f.publicDialog.open,false);
 assert.equal(f.doc.getElementById('mvFriendStat').hidden,true);
});

test('concurrent lifecycle refreshes coalesce, preserving one two-direction RPC pair',async()=>{
 const f=fixture();await f.flush();const before=f.counters();
 await Promise.all([f.window.mushiverseFriends.refresh(),f.window.mushiverseFriends.refresh(),f.window.mushiverseFriends.refresh()]);
 assert.equal(f.counters().rpcCount-before.rpcCount,2);assert.equal(f.counters().authCount-before.authCount,1);
});
