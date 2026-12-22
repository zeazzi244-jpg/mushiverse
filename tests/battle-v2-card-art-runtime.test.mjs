import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync('battle-v2.html','utf8');
const script=html.match(/<script>\s*('use strict';[\s\S]*?)<\/script>/)[1];
function harness(){
 const nodes=new Map(),listeners=new Map(),parentEvents=new Map();
 const node=tag=>({tag,dataset:{},style:{},children:[],attributes:{},value:'0',open:false,
  classList:{add(){},remove(){},toggle(){}},
  append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c},
  setAttribute(k,v){this.attributes[k]=v}, addEventListener(e,f){this[e]=f}});
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],node(m[1]));
 const buttons=['rock','paper','scissors'].map(move=>Object.assign(node('button'),{dataset:{move}}));
 const location=new URL('https://local.test/battle-v2.html');
 let tick=()=>{},dismissed=false;
 const document={baseURI:location.href,hidden:false,getElementById:id=>nodes.get(id),createElement:node,querySelectorAll:()=>buttons};
 const parent={document:{addEventListener:(e,fn)=>parentEvents.set(e,fn),removeEventListener:e=>parentEvents.delete(e)}};
 const window={parent,frameElement:{closest:()=>({remove(){dismissed=true}})},addEventListener:(e,fn)=>listeners.set(e,fn)};
 const context={window,document,URL,location,Math:Object.assign(Object.create(Math),{random:()=>.99}),setInterval:fn=>{tick=fn;return 1},clearInterval(){},setTimeout:()=>1,clearTimeout(){}};
 for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js']){
   document.currentScript={src:'https://local.test/js/'+file};runInNewContext(readFileSync('js/'+file,'utf8'),context);
 }
 document.currentScript=null;
 runInNewContext(script+'\nwindow.testState=()=>state;window.testCardImage=cardImage;',context);
 return {nodes,buttons,window,location,listeners,parentEvents,tick:()=>tick(),dismissed:()=>dismissed};
}
test('entry shows actual offline art, two slots, 20 seconds, and completes without negative damage',()=>{
 const h=harness(),n=h.nodes;
 for(const id of ['part','eart']){
  const img=n.get(id).children[0];assert.equal(img.tag,'img');
  assert.ok(existsSync(new URL(img.src).pathname.slice(1)),img.src);
 }
 assert.equal(n.get('deck').children.length,2);
 assert.equal(h.window.testState().seconds,20);
 n.get('editor').open=true;h.tick();assert.equal(h.window.testState().seconds,20);
 n.get('editor').open=false;h.tick();assert.equal(h.window.testState().seconds,19);
 // Fixed CPU paper: scissors wins each normal turn.
 for(let i=0;i<50&&!h.window.testState().ended;i++)h.buttons[2].onclick();
 assert.equal(h.window.testState().ended,true);
 assert.equal(h.window.testState().enemyHp,0);
 assert.match(n.get('message').textContent,/勝利/);
 assert.equal(n.get('enemyHpBar').attributes['aria-valuenow'],'0');
});
test('same-origin owned cards replace the sample hand; account changes close the battle',()=>{
 const h=harness(),n=h.nodes;
 const sample=[{name:'双隆角ヴァルト',rarity:'R',stats:[7,5,4]},{name:'苔灯ルミフェル',rarity:'N',stats:[5,4,3]}];
 const event={source:h.window.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards:sample}};
 h.listeners.get('message')({...event,origin:'https://other.test'});assert.equal(n.get('applyDeck').disabled,undefined);
 h.listeners.get('message')(event);assert.equal(n.get('applyDeck').disabled,false);
 n.get('mainCard').value='0';n.get('reserveCard').value='1';n.get('applyDeck').onclick();
 assert.equal(n.get('deck').children.length,2);assert.equal(n.get('pname').textContent,sample[0].name);
 n.get('deck').children[1].onclick();
 assert.equal(n.get('pname').textContent,sample[1].name);
 assert.ok(existsSync(new URL(n.get('part').children[0].src).pathname.slice(1)));
 h.parentEvents.get('mushiverse:profile-account')();assert.equal(h.dismissed(),true);
});

test('all 400 catalogue cards have a bundled portrait and LR uses its distinct art',()=>{
 const h=harness(),w=h.window;
 const cards=[...w.mushiverseClassicCards,...w.mushiverseArchivedCards,...w.mushiverseOriginalCards];
 assert.equal(cards.length,400);
 for(const c of cards){
  const src=w.testCardImage(c);
  assert.ok(src,c.name);assert.ok(existsSync(new URL(src).pathname.slice(1)),c.name);
 }
 assert.ok(w.testCardImage({name:'創世の白蝶・アルバセラフ',rarity:'LR'}).endsWith('/assets/cards/albaseraph.webp'));
});
