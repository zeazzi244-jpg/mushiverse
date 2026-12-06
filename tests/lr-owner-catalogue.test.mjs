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

function wallet(scenarios) {
  const calls=[], events=[], listeners=new Map();
  const standard=new Set(['mvPaidCoinPanel','mvPaidCoinBalance','mvPaidCoinSingle','mvPaidCoinTen',
    'mvPaidCoinRetry','mvPaidCoinMore','mvPaidCoinHistory','mvPaidCoinMessage']);
  const nodes={};
  let childMode=false;
  class Element {
    constructor(tag) { this.tag=tag; this.children=[]; this.hidden=false; this.classList={contains:value=>childMode&&value==='mv128Kids'}; }
    append(...children) { for(const child of children){child.parentElement=this;this.children.push(child);} }
    replaceChildren(...children) { this.children=[];this.append(...children); }
    setAttribute() {}
    addEventListener(type,fn) { this[type==='close'?'onClose':type]=fn; }
    showModal() { this.open=true; }
    close() { this.open=false;this.onClose?.(); }
    focus() {}
  }
  const catalogue=new Element('details');
  let locale='ja';
  const document={
    readyState:'loading',body:new Element('body'),
    addEventListener(type,fn){listeners.set(type,fn);},
    getElementById(id){return standard.has(id) ? (nodes[id]??=new Element(id)) : null;},
    querySelector(query){return query==='#collection .mvAlbaseraph' ? catalogue : null;},
    createElement:tag=>new Element(tag),
    dispatchEvent:e=>events.push(e.type)
  };
  const window={
    user:{id:'alice'},mushiverseCardArt:()=>new Element('img'),
    db:{
      auth:{async getSession(){return {data:{session:{user:window.user,access_token:'fixture'}}};}},
      functions:{async invoke(_service,{body}){
        calls.push(body.action);
        if(body.action!=='status')throw Error('certificate preview has no write calls');
        const scenario=scenarios[window.user.id];
        const draws=typeof scenario==='function'?await scenario():scenario;
        return {data:{ok:true,balance:0,draws,has_more:false}};
      }}
    }
  };
  runInNewContext(ui,{window,document,Element,localStorage:{getItem:()=>null},sessionStorage:{getItem:()=>null},
    Event:class {constructor(type){this.type=type;}},globalPreferredLanguage:()=>locale});
  return {
    window,catalogue,calls,events,
    dialog:()=>document.body.children.find(child=>child.tag==='dialog'),
    labels:()=>catalogue.children[0]?.children.map(button=>button.textContent)??[],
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
  app.language('fr');
  assert.deepEqual(app.labels(),['Mon certificat de propriété · 002/003']);
  const staleButton=app.catalogue.children[0].children[0];
  staleButton.click();
  assert.equal(app.dialog().open,true);
  assert.match(app.dialog().children.at(-1).textContent,new RegExp(proofA));
  assert.deepEqual(app.events,[]);
  app.window.user={id:'bob'};
  app.activate();
  await idle();
  assert.deepEqual(app.labels(),[]);
  assert.equal(app.dialog().open,false);
  assert.deepEqual(app.dialog().children,[]);
  staleButton.click();
  assert.equal(app.dialog().open,false);
  assert.deepEqual(app.calls,['status','status']);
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
});
