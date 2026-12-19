import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const ui=readFileSync(new URL('../js/paid-gacha-wallet.js',import.meta.url),'utf8');
const proofA='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const proofB='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const card=edition=>({card_id:101,rarity:'LR',edition});
const receipt=(draw_id,results)=>({draw_id,results,created_at:'2026-12-18T00:00:00Z'});
const idle=()=>new Promise(resolve=>setImmediate(resolve));

function wallet(scenarios, stock) {
  const calls=[], events=[], listeners=new Map();
  const standard=new Set(['mvPaidCoinPanel','mvPaidCoinBalance','mvPaidCoinSingle','mvPaidCoinTen',
    'mvPaidTitle','mvPaidIntro','mvPaidCoinRefresh','mvPaidCoinRetry','mvPaidCoinMore','mvPaidCoinHistory','mvPaidCoinMessage']);
  const nodes={}, settings=new Map(), stockUpdates=[];
  let childMode=false;
  class Element {
    constructor(tag) { this.tag=tag; this.children=[]; this.hidden=false; this.dataset={}; this.classList={contains:value=>childMode&&value==='mv128Kids',toggle(){}}; }
    append(...children) { for(const child of children){child.parentElement=this;this.children.push(child);} }
    replaceChildren(...children) { this.children=[];this.append(...children); }
    setAttribute(name,value) { this[name]=value; }
    querySelector(tag) { return this.children.find(child=>child.tag===tag); }
    addEventListener(type,fn) { this[type==='close'?'onClose':type]=fn; }
    showModal() { this.open=true; }
    close() { this.open=false;this.onClose?.(); }
    focus() {}
  }
  const catalogue=new Element('details');
  const profile=new Element('profile');
  let locale='ja';
  const document={
    readyState:'loading',body:new Element('body'),
    addEventListener(type,fn){listeners.set(type,fn);},
    getElementById(id){if(id==='profile')return profile; return standard.has(id) ? (nodes[id]??=new Element(id)) : null;},
    querySelector(query){return query==='#collection .mvAlbaseraph' ? catalogue : null;},
    createElement:tag=>new Element(tag),
    dispatchEvent:e=>events.push(e.type)
  };
  const window={
    user:{id:'alice'},mushiverseAlbaStock:{update:(value,id)=>stockUpdates.push([value,id]),clear:()=>stockUpdates.push(null)},mushiverseCardArt:()=>new Element('img'),
    db:{
      auth:{async getSession(){return {data:{session:{user:window.user,access_token:'fixture'}}};}},
      functions:{async invoke(_service,{body}){
        calls.push(body.action);
        if(body.action==='legendary_status' && stock) return {data:{ok:true,legendary:await stock()}};
        if(body.action!=='unified_status')throw Error('certificate preview has no write calls');
        const scenario=scenarios[window.user.id];
        const draws=typeof scenario==='function'?await scenario():scenario;
        return {data:{ok:true,balance:0,free_balance:0,paid_balance:0,paid_draws_enabled:false,draws_enabled:true,claimed:false,bonus_day:0,draws,has_more:false}};
      }}
    }
  };
  runInNewContext(ui,{window,document,Element,localStorage:{getItem:key=>settings.get(key)??null,setItem:(key,value)=>settings.set(key,value)},sessionStorage:{getItem:()=>null},
    Event:class {constructor(type){this.type=type;}},globalPreferredLanguage:()=>locale});
  return {
    window,catalogue,profile,calls,events,stockUpdates,settings,nodes,
    dialog:()=>document.body.children.find(child=>child.tag==='dialog'),
    labels:()=>catalogue.children[0]?.children.filter(node=>node.tag==='button').map(button=>button.textContent)??[],
    activate(){listeners.get('mushiverse:profile-account')();},
    language(value){locale=value;listeners.get('mushiverse:language-changed')();},
    kids(){childMode=true;listeners.get('mushiverse:profile-account')();}
  };
}

test('catalogue shows valid current owner certificates and clears private details on account switch',async()=>{
  const app=wallet({alice:[receipt(proofA,[card(2),card(4),{card_id:2,rarity:'LR',edition:1}]),
    receipt('not-a-receipt',[card(3)])],bob:[]});
  app.activate();
  await idle();
  assert.deepEqual(app.labels(),['自分の所有証明 · 002/003']);
  assert.equal(app.window.mushiverseHasDuelSeraph(),true);
  app.language('fr');
  assert.deepEqual(app.labels(),['Mon certificat de propriété · 002/003']);
  const staleButton=app.catalogue.children[0].children.find(node=>node.tag==='button');
  staleButton.click();
  assert.equal(app.dialog().open,true);
  assert.match(app.dialog().children.at(-1).textContent,new RegExp(proofA));
  assert.deepEqual(app.events,[]);
  app.window.user={id:'bob'};
  assert.equal(app.window.mushiverseHasDuelSeraph(),false);
  app.activate();
  await idle();
  assert.deepEqual(app.labels(),[]);
  assert.equal(app.dialog().open,false);
  assert.deepEqual(app.dialog().children,[]);
  staleButton.click();
  assert.equal(app.dialog().open,false);
  assert.deepEqual(app.calls,['unified_status','unified_status']);
});

test('Duel cards use confirmed history, reject ambiguous LR and expose no receipt IDs or other owners',async()=>{
  const app=wallet({alice:[
    receipt(proofA,[{card_id:1,rarity:'SR'},card(2),{card_id:1,rarity:'R'}]),
    receipt(proofB,[card(2),{card_id:2,rarity:'LR'},{card_id:'2',rarity:'SSR'},{card_id:3,rarity:'SSR'}]),
    receipt('bad-id',[{card_id:2,rarity:'SSR'},card(1)])
  ],bob:[]});
  app.window.mushiverseClassicCards=[{name:'first'},{name:'second'}];
  app.activate();
  await idle();
  assert.equal(app.window.mushiverseHasDuelSeraph(),false);
  const cards=app.window.mushiverseDuelCards();
  assert.deepEqual(Object.fromEntries(cards),{first:'SR'});
  cards.set('second','SSR');
  assert.equal(app.window.mushiverseDuelCards().has('second'),false);
  assert.deepEqual(app.calls,['unified_status']);
  app.window.user={id:'bob'};
  assert.equal(app.window.mushiverseDuelCards().size,0);
  app.activate();
  await idle();
  assert.equal(app.window.mushiverseDuelCards().size,0);
  assert.equal(app.window.mushiverseHasDuelSeraph(),false);
});

test('late previous owner status and conflicting serial receipts are not displayed',async()=>{
  let resolve;
  const alice=new Promise(done=>{resolve=done;});
  const app=wallet({alice:()=>alice,bob:[receipt(proofA,[card(2)]),receipt(proofB,[card(2),card(3)])]});
  app.activate();
  await idle();
  app.window.user={id:'bob'};
  app.activate();
  resolve([receipt(proofA,[card(1)])]);
  await idle();
  assert.deepEqual(app.labels(),['自分の所有証明 · 003/003']);
  app.kids();
  await idle();
  assert.deepEqual(app.labels(),[]);
  assert.equal(app.window.mushiverseHasDuelSeraph(),false);
});

test('my-page showcase is opt-in and its preference cannot grant another account a title',async()=>{
  const app=wallet({alice:[receipt(proofA,[card(1)])],bob:[]});
  app.activate();
  await idle();
  const showcase=app.profile.children[0];
  assert.equal(showcase.children[0].hidden,true);
  assert.equal(showcase.children[1]['aria-pressed'],'false');
  assert.equal(app.catalogue.children[0].children[0].textContent,'神話の継承者');
  showcase.children[1].click();
  assert.equal(showcase.children[0].className,'mvLRPlatinum');
  assert.equal(showcase.children[0].children[0].textContent,'神話の継承者');
  app.language('fr');
  assert.equal(showcase.children[0].children[0].textContent,'Héritier du mythe');
  assert.equal(showcase.children[1]['aria-pressed'],'true');
  const stale=showcase.children[1];
  app.settings.set('mushiverse-lr-showcase:bob','1');
  app.window.user={id:'bob'};
  app.activate();
  await idle();
  assert.equal(showcase.hidden,true);
  assert.equal(showcase.children.length,0);
  stale.click();
  assert.equal(showcase.hidden,true);
  assert.deepEqual(app.calls,['unified_status','unified_status']);
});

test('dedicated stock reads preserve history and discard interrupted cross-account replies',async()=>{
  const value={enabled:true,issued:1,remaining:2,cap:3};
  let resolve, calls=0;
  const second=new Promise(done=>{resolve=done;});
  const app=wallet({alice:[receipt(proofA,[card(1)])],bob:[]},()=>++calls===1?value:second);
  app.activate();
  await idle();
  await app.window.mushiverseRefreshAlbaStock();
  assert.deepEqual(app.stockUpdates.at(-1),[value,'alice']);
  assert.deepEqual(app.labels(),['自分の所有証明 · 001/003']);
  const pending=app.window.mushiverseRefreshAlbaStock();
  await idle();
  app.window.user={id:'bob'};
  app.activate();
  resolve(value);
  await pending;
  await idle();
  assert.equal(app.stockUpdates.at(-1),null);
  assert.deepEqual(app.calls,['unified_status','legendary_status','legendary_status','unified_status']);
});

test('paid wallet translates costs and controls without another server request', async () => {
  const app = wallet({alice:[]});
  app.activate();
  await idle();
  const calls = app.calls.length;
  const titles = new Set();
  for (const lang of ['ja','en','ko','zh-Hans','zh-Hant','fr','es','de']) {
    app.language(lang);
    titles.add(app.nodes.mvPaidTitle.textContent);
    assert.match(app.nodes.mvPaidIntro.textContent, /50.*450/);
    assert.ok(app.nodes.mvPaidCoinRefresh.textContent);
  }
  assert.equal(titles.size, 8);
  assert.equal(app.calls.length, calls);
});
