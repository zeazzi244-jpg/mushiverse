import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync('battle-v2.html','utf8');
const script=html.match(/<script>\s*('use strict';[\s\S]*?)<\/script>/)[1];
function harness(random=.99){
 const nodes=new Map(),listeners=new Map(),parentEvents=new Map();
 const node=tag=>({tag,dataset:{},style:{},children:[],attributes:{},value:'0',open:false,
  classList:{add(){},remove(){},toggle(){}},
  append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c},
  setAttribute(k,v){this.attributes[k]=v}, addEventListener(e,f){this[e]=f}});
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],node(m[1]));
 const buttons=['rock','paper','scissors'].map(move=>Object.assign(node('button'),{dataset:{move}}));
 const location=new URL('https://local.test/battle-v2.html');
 let tick=()=>{},dismissed=false,seq=0;const timeouts=new Map();
 const document={baseURI:location.href,hidden:false,getElementById:id=>nodes.get(id),createElement:node,querySelectorAll:()=>buttons};
 const parent={document:{addEventListener:(e,fn)=>parentEvents.set(e,fn),removeEventListener:e=>parentEvents.delete(e)}};
 const window={parent,frameElement:{closest:()=>({remove(){dismissed=true}})},addEventListener:(e,fn)=>listeners.set(e,fn)};
 const context={window,document,URL,location,Math:Object.assign(Object.create(Math),{random:()=>random}),setInterval:fn=>{tick=fn;return 1},clearInterval(){},setTimeout:fn=>{const id=++seq;timeouts.set(id,fn);return id},clearTimeout:id=>timeouts.delete(id)};
 for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js']){
   document.currentScript={src:'https://local.test/js/'+file};runInNewContext(readFileSync('js/'+file,'utf8'),context);
 }
 document.currentScript=null;
 runInNewContext(script+'\nwindow.testState=()=>state;window.testCardImage=cardImage;',context);
 return {nodes,buttons,window,location,listeners,parentEvents,tick:()=>tick(),countdown:()=>{for(let i=0;i<10;i++)tick()},settle:()=>{for(const [id,fn] of [...timeouts])if(timeouts.delete(id))fn()},dismissed:()=>dismissed};
}
test('entry shows actual offline art, two slots, 10 seconds, and completes without negative damage',()=>{
 const h=harness(),n=h.nodes;
 for(const id of ['part','eart']){
  const img=n.get(id).children[0];assert.equal(img.tag,'img');
  assert.ok(existsSync(new URL(img.src).pathname.slice(1)),img.src);
 }
 assert.equal(n.get('deck').children.length,2);
 assert.equal(h.window.testState().seconds,10);
 n.get('editor').open=true;h.tick();assert.equal(h.window.testState().seconds,10);
 n.get('editor').open=false;h.tick();assert.equal(h.window.testState().seconds,9);
 // Fixed CPU paper: scissors wins each normal turn.
 for(let i=0;i<50&&!h.window.testState().ended;i++){h.buttons[2].onclick();h.countdown();h.settle()}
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

test('beginner battle offers controls immediately after the instruction, hides duplicate stats, and labels special progress',()=>{
 const h=harness(),n=h.nodes;
 assert.ok(html.indexOf('id="message"')<html.indexOf('data-move="rock"'));
 assert.ok(html.indexOf('data-move="rock"')<html.indexOf('id="deck"'));
 assert.ok(html.indexOf('id="deck"')<html.indexOf('id="editor"'));
 assert.match(html,/\.stats\{display:none\}/);
 assert.match(n.get('special').textContent,/あと3勝/);
 for(let i=0;i<3;i++){h.buttons[2].onclick();h.countdown();h.settle()}
 assert.equal(n.get('special').disabled,false);
 assert.match(n.get('special').textContent,/ひっさつわざ！/);
 const before=h.window.testState().enemyHp;n.get('special').onclick();h.countdown();h.settle();
 assert.ok(before-h.window.testState().enemyHp<=Math.floor(165*.30));
 assert.match(n.get('special').textContent,/あと3勝/);
});
test('draws are harmless, a win hurts only the opponent, and ordinary damage is reduced',()=>{
 const tie=harness(),s=tie.window.testState();tie.buttons[1].onclick();tie.countdown();
 assert.equal(s.enemyHp,165);assert.equal(s.playerHp[0],130);assert.equal(s.wins,0);
 assert.match(tie.nodes.get('message').textContent,/あいこ.*ダメージなし/);
 const win=harness(),w=win.window.testState();win.buttons[2].onclick();win.countdown();
 assert.equal(w.enemyHp,165-Math.round((27-13+8)*.8));assert.equal(w.playerHp[0],130);
 assert.match(win.nodes.get('message').textContent,/勝ち/);
 const loss=harness(),l=loss.window.testState();loss.buttons[0].onclick();loss.countdown();
 assert.equal(l.enemyHp,165);assert.equal(l.playerHp[0],130-Math.round((30-12+8)*.8));
 assert.match(loss.nodes.get('message').textContent,/負け/);
});
test('timer expiry remains a single loss and resets the clock',()=>{
 const h=harness(),s=h.window.testState();
 h.countdown();
 assert.equal(s.enemyHp,165);assert.equal(s.playerHp[0],109);
 assert.match(h.nodes.get('message').textContent,/じかん切れ/);h.settle();assert.equal(s.turn,2);assert.equal(s.seconds,10);
});


test('central countdown reveals both choices at zero, locks inputs, returns to starting positions',()=>{
 const h=harness(),n=h.nodes,s=h.window.testState();
 assert.equal(n.get('clock').textContent,'10');assert.equal(n.get('countLabel').hidden,false);assert.equal(n.get('hands').hidden,true);
 h.buttons[0].onclick();h.buttons[2].onclick();assert.equal(s.enemyHp,165);
 assert.equal(h.buttons[2].attributes['aria-pressed'],'true');
 for(let i=0;i<9;i++)h.tick();assert.equal(n.get('clock').textContent,'1');assert.equal(s.enemyHp,165);
 h.tick();assert.equal(s.busy,true);assert.equal(n.get('hands').hidden,false);assert.equal(n.get('playerHand').textContent,'✌️');assert.equal(n.get('enemyHand').textContent,'✋');
 const hp=s.enemyHp;h.buttons[2].onclick();h.tick();assert.equal(s.enemyHp,hp);
 h.settle();assert.equal(s.turn,2);assert.equal(s.seconds,10);assert.equal(s.choice,null);assert.equal(n.get('hands').hidden,true);assert.equal(n.get('countLabel').hidden,false);
});
test('restart during animation cancels stale round transition',()=>{
 const h=harness();h.buttons[2].onclick();h.countdown();
 h.nodes.get('restart').onclick();h.settle();const s=h.window.testState();
 assert.equal(s.turn,1);assert.equal(s.seconds,10);assert.equal(s.enemyHp,165);assert.equal(s.busy,false);
});

test('rarity determines moderate practice strength, visible for both cards and not affected by owned stats',()=>{
 const h=harness(),n=h.nodes;
 assert.equal(n.get('playerRarity').textContent,'R');assert.equal(n.get('enemyRarity').textContent,'SSR');
 h.listeners.get('message')({source:h.window.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards:[
  {name:'双隆角ヴァルト',rarity:'N',stats:[100,100,100]},
  {name:'苔灯ルミフェル',rarity:'LR',stats:[0,0,0]}
 ]}});
 n.get('mainCard').value='0';n.get('reserveCard').value='1';n.get('applyDeck').onclick();
 const s=h.window.testState();assert.equal(s.playerHp[0],115);assert.equal(s.playerHp[1],180);
 assert.equal(n.get('playerRarity').textContent,'N');h.buttons[2].onclick();h.countdown();
 assert.ok(s.enemyHp<165);assert.equal(s.playerHp[0],115);h.settle();
 n.get('deck').children[1].onclick();assert.equal(n.get('playerRarity').textContent,'LR');
});
