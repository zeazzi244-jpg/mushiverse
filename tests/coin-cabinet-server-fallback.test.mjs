import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const script=readFileSync(new URL('../js/coin-shop-links.js',import.meta.url),'utf8');

test('gacha cabinet displays authenticated unified server balance before local counter is ready',()=>{
  const caption={textContent:''};
  const cabinet={querySelector:()=>caption};
  const ids={mv77Coins:cabinet};
  const ctx={window:{user:{id:'owner-a'},globalPreferredLanguage:()=> 'ja'},document:{getElementById:id=>ids[id]||null},MutationObserver:class{},setTimeout,clearTimeout};
  runInNewContext(script,ctx);
  // The server callback can arrive before a local free() callback.
  ctx.window.mushiverseCoinLinks.wallet('owner-a',2000000,true);
  assert.match(caption.textContent,/2,000,000/);
  ctx.window.user={id:'owner-b'};
  ctx.window.mushiverseCoinLinks.wallet('owner-a',2000000,true);
  assert.equal(caption.textContent,'—');
});

test('home and cabinet show confirmed aggregate before shop connection, preserve new account after old callback',()=>{
 const ids={},events={};
 function node(){return {textContent:'',hidden:false,parentElement:null,classList:{toggle(){}},attrs:{},setAttribute(k,v){this.attrs[k]=v;},before(el){el.parentElement=this.parentElement;},append(...els){els.forEach(el=>{el.parentElement=this;});},set id(value){ids[value]=this;}};}
 const legacy=node();legacy.id='mv116Coins';legacy.textContent='old';
 const cabinet=node(),caption=node();cabinet.querySelector=()=>caption;cabinet.id='mv77Coins';
 const window={user:{id:'owner-a'},globalPreferredLanguage:()=> 'ja'};
 const doc={getElementById:id=>ids[id]||null,createElement:node,querySelectorAll:()=>[],addEventListener:(name,fn)=>events[name]=fn,body:{classList:{contains:()=>false}}};
 runInNewContext(script,{window,document:doc});
 const ui=window.mushiverseCoinLinks;
 ui.wallet('owner-a',2000000,true);
 assert.equal(ids.mv116Paid.textContent,'ムシコイン 2,000,000');
 assert.equal(caption.textContent,'ムシコイン 2,000,000');
 assert.equal(legacy.hidden,true);
 assert.equal(ids.mv116Paid.attrs['data-wallet-source'],'account');
 ui.free(42);
 assert.equal(ids.mv116Paid.textContent,'ムシコイン 2,000,042');
 assert.equal(caption.textContent,'ムシコイン 2,000,042');
 window.user={id:'owner-b'};events['mushiverse:profile-account']();
 assert.equal(ids.mv116Paid.hidden,true);assert.equal(legacy.textContent,'—');assert.equal(caption.textContent,'—');
 ui.free(7);ui.wallet('owner-b',30,true);ui.wallet('owner-a',2000000,true);
 assert.equal(ids.mv116Paid.textContent,'ムシコイン 37');
 assert.equal(caption.textContent,'ムシコイン 37');
 ui.wallet(null,0,true);
 assert.equal(ids.mv116Paid.hidden,true);
 assert.equal(caption.textContent,'端末保存分 7');
 ui.wallet('owner-b',30,true);
 assert.equal(ids.mv116Paid.textContent,'ムシコイン 37');
});
