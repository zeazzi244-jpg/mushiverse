import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const scripts=['alba-seraph-reveal','alba-seraph-stock','paid-gacha-wallet'];
const receiptId='12345678-1234-4123-a456-426614174000';
const idle=()=>new Promise(resolve=>setImmediate(resolve));

function startApp({replay=false, loseFirst=false, drawCount=1, editions=[1]}={}) {
  class Events {
    listeners=new Map();
    addEventListener(type,callback,{once=false}={}) {
      const list=this.listeners.get(type)??[];
      list.push({callback,once});
      this.listeners.set(type,list);
    }
    dispatchEvent(event) {
      for(const entry of [...(this.listeners.get(event.type)??[])]) {
        if(entry.once) this.listeners.set(event.type,this.listeners.get(event.type).filter(item=>item!==entry));
        entry.callback(event);
      }
    }
  }
  class Event { constructor(type,options={}) { this.type=type; Object.assign(this,options); } }
  class Node extends Events {
    constructor(tag) {
      super();
      Object.assign(this,{tag,children:[],dataset:{},attributes:new Map(),className:'',textContent:'',hidden:false});
      this.classList={
        contains:name=>this.className.split(' ').includes(name),
        add:name=>{if(!this.classList.contains(name)) this.className+=' '+name;}
      };
    }
    append(...nodes) { for(const node of nodes){node.parentElement=this;this.children.push(node);} }
    replaceChildren(...nodes) { for(const node of this.children)node.parentElement=null;this.children=[];this.append(...nodes); }
    setAttribute(name,value) { this.attributes.set(name,value); }
    all(predicate) { return this.children.flatMap(node=>[...(predicate(node)?[node]:[]),...node.all(predicate)]); }
    querySelector(tag) { return this.all(node=>node.tag===tag)[0]??null; }
    get nextElementSibling() { return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]; }
    after(node) { node.parentElement=this.parentElement;const siblings=this.parentElement.children;siblings.splice(siblings.indexOf(this)+1,0,node); }
    showModal(){this.open=true;}
    close(){this.open=false;this.dispatchEvent(new Event('close'));}
    remove(){const parent=this.parentElement;if(parent){parent.children=parent.children.filter(node=>node!==this);this.parentElement=null;}}
    focus(){document.activeElement=this;}
    click(){this.dispatchEvent(new Event('click'));}
  }
  const document=new Events();
  Object.assign(document,{body:new Node('body'),head:new Node('head'),readyState:'loading',hidden:false,createElement:tag=>new Node(tag)});
  document.body.className='forceReduce';
  document.body.dataset.screen='gacha';
  const profile=new Node('section'), catalogue=new Node('details'), gacha=new Node('section');
  profile.id='profile';gacha.id='gacha';
  const state=new Node('span'), count=new Node('p');
  catalogue.append(state,count);
  document.body.append(gacha,catalogue,profile);
  document.getElementById=id=>document.body.all(node=>node.id===id)[0]??null;
  document.querySelector=q=>q==='#collection .mvAlbaseraph'?catalogue:document.body.all(node=>node.classList.contains(q.slice(1)))[0]??null;
  document.querySelectorAll=q=>q==='[data-mv-alba-state]'?[state]:q==='[data-mv-alba-count]'?[count]:[];

  const window=new Events();
  const rows={alice:[],bob:[]};
  const balances={alice:drawCount===10?450:50,bob:0};
  const requests=[];
  let pendingStock, statusUnavailable=false;
  const requestIds=[];
  const allocation=()=>{
    const issued=rows.alice.flatMap(row=>row.results).filter(card=>card.rarity==='LR').length;
    return {enabled:true,cap:3,issued,remaining:3-issued};
  };
  Object.assign(window,{user:{id:'alice'},crypto:{randomUUID:()=>receiptId},
    setInterval:()=>1,clearInterval(){},mushiverseCardArt:()=>new Node('img'),
    db:{
      auth:{async getSession(){return {data:{session:{user:window.user,access_token:'integration-fixture'}}};}},
      functions:{async invoke(service,{body}) {
        assert.equal(service,'paid-gacha-wallet');
        const owner=window.user.id;
        requests.push([owner,body.action]);
        if(body.action==='status'){
          if(statusUnavailable)return {data:null,error:{message:'fixture offline'}};
          return {data:{ok:true,balance:balances[owner],draws:rows[owner].slice(),draws_enabled:true,has_more:false}};
        }
        if(body.action==='legendary_status'){
          assert.deepEqual(Object.keys(body),['action']);
          return {data:{ok:true,legendary:pendingStock ? await pendingStock() : allocation()}};
        }
        assert.equal(body.action,'draw');
        assert.equal(owner,'alice');
        assert.equal(body.draw_id,receiptId);
        assert.equal(body.count,drawCount);
        requestIds.push(body.draw_id);
        if(loseFirst && rows[owner].length){
          statusUnavailable=false;
          return {data:{ok:true,replayed:true,draw_id:receiptId,balance:0,results:rows[owner][0].results}};
        }
        const results=[...editions.map(edition=>({card_id:101,rarity:'LR',edition})),
          ...Array.from({length:drawCount-editions.length},()=>({card_id:1,rarity:'N'}))];
        rows[owner]=[{draw_id:receiptId,created_at:'2026-12-18T00:00:00Z',results}];
        balances[owner]=0;
        if(loseFirst){
          statusUnavailable=true;
          return {data:null,error:{message:'fixture connection dropped after settlement'}};
        }
        return {data:{ok:true,replayed:replay,draw_id:receiptId,balance:0,results}};
      }}
    }
  });
  const store=new Map();
  const storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)};
  class MutationObserver { observe(){} }
  const context={window,document,Event,CustomEvent:Event,Element:Node,MutationObserver,URL,navigator:{onLine:true},
    localStorage:storage,sessionStorage:storage,setTimeout,clearTimeout};
  const html=readFileSync('www/index.html','utf8');
  const indexes=scripts.map(name=>html.indexOf('src="js/'+name+'.js"'));
  assert.ok(indexes.every((item,i)=>item>=0&&(i===0||item>indexes[i-1])));
  for(const name of scripts) {
    document.currentScript={src:'https://fixture.invalid/js/'+name+'.js'};
    runInNewContext(readFileSync('www/js/'+name+'.js','utf8'),context);
  }
  document.dispatchEvent(new Event('DOMContentLoaded'));
  return {
    window,profile,catalogue,requests,requestIds,state,count,
    holdStock(factory){pendingStock=factory;},
    switchTo(id){window.user={id};document.dispatchEvent(new Event('mushiverse:profile-account'));},
    draw:()=>document.getElementById(drawCount===10?'mvPaidCoinTen':'mvPaidCoinSingle').click(),
    retry:()=>document.getElementById('mvPaidCoinRetry').click(),
    pending:()=>store.get('mushiverse-paid-draw-pending:alice'),
    reveal:()=>document.querySelector('.mvAlbaRevealDialog'),
    certificate:()=>catalogue.children.find(node=>node.classList.contains('mvLROwnerProofs')),
    showcase:()=>profile.querySelector('section')
  };
}

test('settled LR receipt reaches reveal, catalogue, private title and authenticated stock',async()=>{
  const app=startApp();
  await idle();
  app.draw();
  await idle();
  assert.deepEqual(app.requests.filter(([,action])=>action==='draw'),[['alice','draw']]);
  const reveal=app.reveal();
  assert.equal(reveal?.dataset.mode,'still');
  assert.match(reveal.all(node=>node.classList.contains('mvAlbaRevealSerial'))[0].textContent,/001\/003/);
  assert.match(app.certificate().children[0].textContent,/神話の継承者/);
  app.showcase().querySelector('button').click();
  assert.equal(app.showcase().children[0].children[0].textContent,'神話の継承者');
  await app.window.mushiverseRefreshAlbaStock();
  assert.match(app.count.textContent,/発行済み 1枚 · 残り 2枚/);

  let release;
  const oldStock=new Promise(resolve=>{release=resolve;});
  app.holdStock(()=>oldStock);
  const delayed=app.window.mushiverseRefreshAlbaStock();
  await idle();
  app.switchTo('bob');
  app.holdStock(undefined);
  assert.equal(app.reveal(),null);
  assert.equal(app.certificate().children.length,0);
  assert.equal(app.showcase().children.length,0);
  assert.equal(app.count.hidden,true);
  release({cap:3,enabled:true,issued:3,remaining:0});
  await delayed;
  await idle();
  assert.doesNotMatch(app.state.textContent,/排出終了/);
  assert.equal(app.count.hidden,true);
});

test('a replayed LR receipt restores ownership without repeating the cinematic',async()=>{
  const app=startApp({replay:true});
  await idle();
  app.draw();
  await idle();
  assert.equal(app.reveal(),null);
  assert.equal(app.certificate().children[0].textContent,'神話の継承者');
  assert.equal(app.showcase().children[0].hidden,true);
  assert.equal(app.requests.filter(([,action])=>action==='draw').length,1);
});

test('a lost response after settlement keeps the draw ID and recovers without reissuing LR',async()=>{
  const app=startApp({loseFirst:true});
  await idle();
  app.draw();
  await idle();
  assert.deepEqual(app.requestIds,[receiptId]);
  assert.equal(JSON.parse(app.pending()).id,receiptId);
  assert.equal(app.reveal(),null);
  app.retry();
  await idle();
  assert.deepEqual(app.requestIds,[receiptId,receiptId]);
  assert.equal(app.pending(),undefined);
  assert.equal(app.reveal(),null);
  assert.equal(app.certificate().children.filter(item=>item.tag==='button').length,1);
  assert.match(app.certificate().children[1].textContent,/001\/003/);
});

test('synthetic ten-draw with the last three LR cards keeps every serial, updates sold-out stock and never spends on recheck',async()=>{
  const app=startApp({drawCount:10,editions:[3,1,2]});
  await idle();
  app.draw();
  await idle();
  const reveal=app.reveal();
  assert.ok(reveal);
  const displayed=reveal.all(node=>node.classList.contains('mvAlbaRevealSerial'))[0].textContent;
  assert.deepEqual([...displayed.matchAll(/00[123]\/003/g)].map(match=>match[0]).sort(),['001/003','002/003','003/003']);
  const proofs=app.certificate().children.filter(node=>node.tag==='button');
  assert.deepEqual(proofs.map(node=>node.textContent.match(/00[123]\/003/)?.[0]),['001/003','002/003','003/003']);
  await app.window.mushiverseRefreshAlbaStock();
  assert.match(app.state.textContent,/排出終了/);
  assert.match(app.count.textContent,/発行済み 3枚 · 残り 0枚/);
  reveal.close();
  app.retry();
  await idle();
  assert.deepEqual(app.requestIds,[receiptId]);
  assert.equal(app.reveal(),null);
  assert.equal(app.certificate().children.filter(node=>node.tag==='button').length,3);
});
