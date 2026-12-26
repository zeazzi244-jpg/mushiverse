import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('index.html','utf8');
const source=html.slice(html.indexOf("let lastUserKey='',state=null,working=false"),html.indexOf('function message(t)',html.indexOf("let lastUserKey='',state=null,working=false")));
function fixture(initial){
 const map=new Map([['test:user:owner',initial]]),ctx={
  window:{user:{id:'owner',app_metadata:{mushiverse_free_coin_grant_v2:1000}}},PREFIX:'test:',BONUS_DAYS:365,
  document:{getElementById:()=>null},drawStatus(){},gachaResultText:(k,v)=>v,
  localStorage:{getItem(key){ctx.reads.push(key);if(ctx.failRead)throw Error('temporary storage failure');return map.get(key)??null;},setItem(key,val){ctx.writes++;map.set(key,val);}},
  writes:0,reads:[],failRead:false
 };
 const run=code=>vm.runInNewContext(code,ctx);
 run(source);return {ctx,run,map};
}
test('failed or malformed local reads never become a new wallet or grant duplicate campaign coins',()=>{
 for(const raw of ['broken',{bad:1},'[]','{"coins":null}','{"coins":900,"cards":"bad"}','{"coins":null,"history":"bad"}','{"coins":"Infinity"}']){
  const h=fixture(raw);
  assert.equal(h.run('syncWallet()'),false);
  assert.equal(h.run('state'),null);
  h.run('applyFreeCoinGrant()');
  assert.equal(h.ctx.writes,0);
  assert.equal(h.map.get('test:user:owner'),raw);
 }
 const raw=JSON.stringify({coins:921,cards:[{name:'owned'}],freeCoinGrantV2:true});
 const h=fixture(raw);h.ctx.failRead=true;
 assert.equal(h.run('syncWallet()'),false);h.run('applyFreeCoinGrant()');assert.equal(h.ctx.writes,0);
 h.ctx.failRead=false;assert.equal(h.run('syncWallet()'),true);h.run('applyFreeCoinGrant()');
 assert.equal(h.run('state.coins'),921);assert.equal(h.run('state.cards.length'),1);assert.equal(h.ctx.writes,0);
});
test('changed stored coins/cards reload on same account before a write; unknown data stays intact',()=>{
 const h=fixture(JSON.stringify({coins:100,cards:[{name:'old'}],freeCoinGrantV2:true,extra:{story:'keep'}}));
 assert.equal(h.run('syncWallet()'),true);
 h.map.set('test:user:owner',JSON.stringify({coins:230,cards:[{name:'old'},{name:'new'}],freeCoinGrantV2:true,extra:{story:'keep'}}));
 assert.equal(h.run('syncWallet()'),true);
 assert.equal(h.run('state.coins'),230);
 assert.equal(h.run('state.cards.length'),2);
 h.run('state.coins-=50');assert.equal(h.run('save()'),true);
 const saved=JSON.parse(h.map.get('test:user:owner'));
 assert.equal(saved.coins,180);assert.equal(saved.cards.length,2);assert.deepEqual(saved.extra,{story:'keep'});
});
test('a concurrent wallet replacement or account switch prevents stale writes',()=>{
 const h=fixture(JSON.stringify({coins:100,cards:[],freeCoinGrantV2:true}));
 assert.equal(h.run('syncWallet()'),true);
 h.run('state.coins-=50');
 const newer=JSON.stringify({coins:103,cards:[],freeCoinGrantV2:true});
 h.map.set('test:user:owner',newer);
 assert.equal(h.run('save()'),false);assert.equal(h.ctx.writes,0);assert.equal(h.map.get('test:user:owner'),newer);
 assert.equal(h.run('syncWallet()'),true);
 h.ctx.window.user={id:'other'};
 assert.equal(h.run('save()'),false);assert.equal(h.map.has('test:user:other'),false);
});
test('only absent data creates a new wallet; failed reads stop the actual draw and claim entry points',()=>{
 const h=fixture(null);
 assert.equal(h.run('syncWallet()'),true);assert.equal(h.run('state.coins'),0);
 assert.match(html,/function claim\(\)\{if\(working\)return;working=true;try\{if\(!render\(\)\)return/);
 assert.match(html,/function draw\(n\)\{if\(working\|\|document\.getElementById\('mv88Reveal'\)\)return;working=true;try\{if\(!render\(\)\)return/);
});
test('switching accounts closes an unresolved prior-account reveal before loading the new ledger',()=>{
 const h=fixture(JSON.stringify({coins:100,cards:[{name:'old'}]}));
 let closed=0;h.ctx.window.mvCloseGachaReveal=()=>closed++;
 assert.equal(h.run('syncWallet()'),true);assert.equal(closed,0);
 h.ctx.window.user={id:'other'};
 h.map.set('test:user:other',JSON.stringify({coins:200,cards:[{name:'new'}]}));
 assert.equal(h.run('syncWallet()'),true);assert.equal(closed,1);assert.equal(h.run('state.cards[0].name'),'new');
});

test('actual draw and claim return before coin, pity or reward mutation if the rendering guard rejects the ledger',()=>{
 const a=html.indexOf('function claim(){if(working)'),b=html.indexOf('function markNewCards(',a);
 const h=fixture('broken');h.ctx.render=()=>h.run('syncWallet()');
 h.run(html.slice(a,b));
 h.run('claim();draw(1);draw(10)');
 assert.equal(h.ctx.writes,0);
 assert.equal(h.map.get('test:user:owner'),'broken');
});

test('CAS rejection reopens the same owner safely; a new explicit operation can use the refreshed data',()=>{
 const h=fixture(JSON.stringify({coins:500,cards:[{name:'old'}],freeCoinGrantV2:true}));
 assert.equal(h.run('syncWallet()'),true);
 h.run('state.coins-=50');
 const newer=JSON.stringify({coins:680,cards:[{name:'old'},{name:'new'}],freeCoinGrantV2:true});
 h.map.set('test:user:owner',newer);
 assert.equal(h.run('save()'),false);assert.equal(h.ctx.writes,0);
 assert.equal(h.run('syncWallet()'),true);assert.equal(h.run('state.coins'),680);
 assert.equal(h.run('state.cards.length'),2);
 h.run('state.coins-=50');assert.equal(h.run('save()'),true);
 assert.equal(JSON.parse(h.map.get('test:user:owner')).coins,630);
 assert.equal(h.ctx.window.user.id,'owner');assert.equal(h.ctx.writes,1);
});

test('configured SDK with unresolved owner does not read or mutate guest or prior-account wallets',()=>{
 const old=JSON.stringify({coins:100,cards:[{name:'owner'}],freeCoinGrantV2:true});
 const guest=JSON.stringify({coins:500,cards:[{name:'guest'}]});
 const h=fixture(old);
 h.map.set('test:guest',guest);
 assert.equal(h.run('syncWallet()'),true);
 h.ctx.reads=[];
 h.ctx.window.db={};delete h.ctx.window.user;
 assert.equal(h.run('syncWallet()'),false);
 assert.equal(h.run('state'),null);
 assert.equal(h.run('save()'),false);
 h.run('applyFreeCoinGrant()');
 assert.deepEqual(h.ctx.reads,[]);
 assert.equal(h.ctx.writes,0);
 assert.equal(h.map.get('test:user:owner'),old);
 assert.equal(h.map.get('test:guest'),guest);
 // Explicitly signed-out users and independent offline guest mode are not blocked.
 h.ctx.window.user=null;
 assert.equal(h.run('syncWallet()'),true);
 assert.equal(h.run('state.coins'),500);
 delete h.ctx.window.user;delete h.ctx.window.db;
 assert.equal(h.run('syncWallet()'),true);
 assert.equal(h.run('state.coins'),500);
});
