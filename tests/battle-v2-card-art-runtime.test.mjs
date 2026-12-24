import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
// Archived two-slot fixture. In shipped navigation it opens only in locked training mode.
const html=readFileSync('battle-v2.html','utf8');
const script=html.match(/<script>\s*('use strict';[\s\S]*?)<\/script>/)[1];
function harness(random=.99,mode='',autoBegin=true){
 const nodes=new Map(),listeners=new Map(),parentEvents=new Map();
 const node=tag=>{
  const n={tag,dataset:{},style:{},children:[],attributes:{},value:'0',open:false,className:'',
   classList:{add(){},remove(){},toggle(){}},
   append(...c){for(const child of c){child.parent=this;this.children.push(child)}},
   replaceChildren(...c){this.children=[];this.append(...c)},
   remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)},
   querySelectorAll(selector){const match=child=>selector.startsWith('.')&&String(child.className||'').split(/\s+/).includes(selector.slice(1));return this.children.flatMap(child=>[...(match(child)?[child]:[]),...child.querySelectorAll(selector)])},
   querySelector(selector){return this.querySelectorAll(selector)[0]||null;},
   setAttribute(k,v){this.attributes[k]=v}, addEventListener(e,f){this[e]=f}};
  return n;
 };
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],node(m[1]));
 // Mirror actual nested HP fill nodes used by the current renderer.
 for(const [bar,fill] of [['playerHpBar','php'],['enemyHpBar','ehp']]){
  const child=nodes.get(fill);child.className='fill';nodes.get(bar).append(child);
 }
 const buttons=['rock','paper','scissors'].map(move=>Object.assign(node('button'),{dataset:{move}}));
 const location=new URL('https://local.test/battle-v2.html'+mode);
 let tick=()=>{},dismissed=false,seq=0;const timeouts=new Map();
 const document={baseURI:location.href,hidden:false,getElementById:id=>nodes.get(id),createElement:node,querySelectorAll:()=>buttons};
 const posted=[];const parent={postMessage:(msg,origin)=>posted.push({msg,origin}),document:{addEventListener:(e,fn)=>parentEvents.set(e,fn),removeEventListener:e=>parentEvents.delete(e)}};
 const window={parent,frameElement:{closest:()=>({remove(){dismissed=true}})},addEventListener:(e,fn)=>listeners.set(e,fn)};
 const context={window,document,URL,location,Math:Object.assign(Object.create(Math),{random:()=>random}),setInterval:fn=>{tick=fn;return 1},clearInterval(){},setTimeout:fn=>{const id=++seq;timeouts.set(id,fn);return id},clearTimeout:id=>timeouts.delete(id)};
 for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js','battle-card-strength.js']){
   document.currentScript={src:'https://local.test/js/'+file};runInNewContext(readFileSync('js/'+file,'utf8'),context);
 }
 document.currentScript=null;
 runInNewContext(script+'\nwindow.testState=()=>state;window.testCardImage=cardImage;window.testRarityStrength=rarityStrength;window.testDamage=gentleDamage;window.testCopyLevel=copyLevel;window.testBattleCard=battleCard;window.testEffectiveStats=effectiveStats;',context);
 const demo=()=>{listeners.get('message')({source:window.parent,origin:location.origin,data:{type:'mv-battle-owned-cards',cards:[]}});nodes.get('demoBattle').onclick()};
 const begin=()=>{nodes.get('beginBattle').onclick();for(let i=0;i<3;i++)tick()};
 if(autoBegin&&!mode){demo();begin()}
 return {nodes,buttons,window,location,listeners,parentEvents,posted,demo,begin,tick:()=>tick(),countdown:()=>{for(let i=0;i<10;i++)tick()},settle:()=>{for(const [id,fn] of [...timeouts])if(timeouts.delete(id))fn()},dismissed:()=>dismissed};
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
 h.listeners.get('message')({...event,origin:'https://other.test'});assert.equal(n.get('applyDeck').disabled,true);
 h.listeners.get('message')(event);n.get('mainCard').value='0';n.get('reserveCard').value='1';n.get('reserveCard').onchange();assert.equal(n.get('applyDeck').disabled,false);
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
 assert.match(n.get('special').textContent,/！$/);assert.equal(n.get('special').attributes['aria-label'],'必殺技が使えます');
 const before=h.window.testState().enemyHp;n.get('special').onclick();h.countdown();h.settle();
 assert.ok(before-h.window.testState().enemyHp<=Math.floor(190*.30));
 assert.match(n.get('special').textContent,/あと3勝/);
});
test('draws are harmless, a win hurts only the opponent, and ordinary damage is reduced',()=>{
 const tie=harness(),s=tie.window.testState();tie.buttons[1].onclick();tie.countdown();
 assert.equal(s.enemyHp,190);assert.equal(s.playerHp[0],125);assert.equal(s.wins,0);
 assert.match(tie.nodes.get('message').textContent,/あいこ.*ダメージなし/);
 const win=harness(),w=win.window.testState();win.buttons[2].onclick();win.countdown();assert.equal(w.enemyHp,190,'HP waits for impact');assert.match(win.nodes.get('message').textContent,/勝ち/);win.settle();
 assert.equal(w.enemyHp,190-Math.max(Math.ceil(190*.09),Math.round((26-17+8)*.8)));assert.equal(w.playerHp[0],125);

 const loss=harness(),l=loss.window.testState();loss.buttons[0].onclick();loss.countdown();assert.equal(l.playerHp[0],125,'HP waits for impact');assert.match(loss.nodes.get('message').textContent,/負け/);loss.settle();
 assert.equal(l.enemyHp,190);assert.equal(l.playerHp[0],125-Math.min(Math.floor(125*.22),Math.round((44-10+8)*.8)));

});
test('timer expiry remains a single loss and resets the clock',()=>{
 const h=harness(),s=h.window.testState();
 h.countdown();assert.equal(s.playerHp[0],125,'timeout also waits for impact');assert.match(h.nodes.get('message').textContent,/じかん切れ/);h.settle();
 assert.equal(s.enemyHp,190);assert.equal(s.playerHp[0],98);
 assert.equal(s.turn,2);assert.equal(s.seconds,10);
});


test('central countdown reveals both choices at zero, locks inputs, returns to starting positions',()=>{
 const h=harness(),n=h.nodes,s=h.window.testState();
 assert.equal(n.get('clock').textContent,'10');assert.equal(n.get('countLabel').hidden,false);assert.equal(n.get('hands').hidden,true);
 h.buttons[0].onclick();h.buttons[2].onclick();assert.equal(s.enemyHp,190);
 assert.equal(h.buttons[2].attributes['aria-pressed'],'true');
 for(let i=0;i<9;i++)h.tick();assert.equal(n.get('clock').textContent,'1');assert.equal(s.enemyHp,190);
 h.tick();assert.equal(s.busy,true);assert.equal(n.get('hands').hidden,false);assert.equal(n.get('playerHand').textContent,'✌️');assert.equal(n.get('enemyHand').textContent,'✋');
 const hp=s.enemyHp;h.buttons[2].onclick();h.tick();assert.equal(s.enemyHp,hp);
 h.settle();assert.equal(s.turn,2);assert.equal(s.seconds,10);assert.equal(s.choice,null);assert.equal(n.get('hands').hidden,true);assert.equal(n.get('countLabel').hidden,false);
});
test('restart during animation cancels stale round transition',()=>{
 const h=harness();h.buttons[2].onclick();h.countdown();
 h.nodes.get('restart').onclick();h.settle();const s=h.window.testState();
 assert.equal(s.turn,1);assert.equal(s.seconds,10);assert.equal(s.enemyHp,190);assert.equal(s.busy,false);
});

test('rarity determines stepped practice strength, visible for both cards and not affected by owned stats',()=>{
 const h=harness(),n=h.nodes;
 assert.equal(n.get('playerRarity').textContent,'R Lv.1');assert.equal(n.get('enemyRarity').textContent,'SSR Lv.1');
 h.listeners.get('message')({source:h.window.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards:[
  {name:'双隆角ヴァルト',rarity:'N',stats:[100,100,100]},
  {name:'苔灯ルミフェル',rarity:'LR',stats:[0,0,0]}
 ]}});
 n.get('mainCard').value='0';n.get('reserveCard').value='1';n.get('applyDeck').onclick();h.begin();
 const s=h.window.testState();assert.equal(s.playerHp[0],100);assert.equal(s.playerHp[1],260);
 assert.equal(n.get('playerRarity').textContent,'N Lv.1');h.buttons[2].onclick();h.countdown();h.settle();
 assert.ok(s.enemyHp<190);assert.equal(s.playerHp[0],100);h.settle();
 n.get('deck').children[1].onclick();assert.equal(n.get('playerRarity').textContent,'LR Lv.1');
});

test('high rarity has clear HP, attack and special advantage while low rarity can win every correct hand',()=>{
 const h=harness(), w=h.window, table=w.testRarityStrength;
 const ranks=['N','R','SR','SSR','LR'];
 for(let i=1;i<ranks.length;i++)for(const key of ['hp','atk','def'])assert.ok(table[ranks[i]][key]>table[ranks[i-1]][key]);
 assert.ok(table.LR.hp>=2*table.N.hp);assert.ok(table.LR.atk>=2*table.N.atk);
 const maxSSR=w.testBattleCard({rarity:'SSR',copies:100});assert.ok(table.LR.hp>maxSSR.hp&&table.LR.atk>maxSSR.atk&&table.LR.def>maxSSR.def);
 const normal=(a,b)=>w.testDamage(a.atk-b.def+8,b.hp);
 const special=(a,b)=>w.testDamage(a.atk*2-b.def,b.hp,true);
 assert.ok(normal(table.LR,table.SSR)>=2*normal(table.N,table.SSR));
 assert.ok(special(table.LR,table.SSR)>=2*special(table.N,table.SSR));
 for(const a of Object.values(table))for(const b of Object.values(table)){
   assert.ok(normal(a,b)>=Math.ceil(b.hp*.09));assert.ok(normal(a,b)<=Math.floor(b.hp*.22));
   assert.ok(special(a,b)>=Math.ceil(b.hp*.14));assert.ok(special(a,b)<=Math.floor(b.hp*.30));
 }
 // An N card with 100 HP can defeat a higher-rarity opponent through repeated winning hands.
 h.listeners.get('message')({source:w.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards:[
  {name:'双隆角ヴァルト',rarity:'N',stats:[0,0,0]},{name:'苔灯ルミフェル',rarity:'N',stats:[0,0,0]}
 ]}});
 h.nodes.get('mainCard').value='0';h.nodes.get('reserveCard').value='1';h.nodes.get('applyDeck').onclick();h.begin();
 for(let i=0;i<20&&!w.testState().ended;i++){h.buttons[2].onclick();h.countdown();h.settle()}
 assert.equal(w.testState().enemyHp,0);assert.equal(w.testState().playerHp[0],100);
});

test('training opens from collection without ticking a battle; same-card thresholds and preview are read-only',()=>{
 const h=harness(.99,'?mode=training'),n=h.nodes,w=h.window;
 assert.equal(n.get('battleScreen').hidden,true);assert.equal(n.get('trainingScreen').hidden,false);
 h.tick();assert.equal(w.testState().seconds,10);
 const cards=[{name:'双隆角ヴァルト',rarity:'R',stats:[7,5,4],copies:4},{name:'苔灯ルミフェル',rarity:'N',stats:[5,4,3],copies:117},{name:'創世の白蝶・アルバセラフ',rarity:'LR',stats:[9,9,9],copies:99}];
 const before=JSON.stringify(cards);
 h.listeners.get('message')({source:w.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards}});
 assert.equal(n.get('trainingDetails').hidden,false);assert.match(n.get('trainingLevel').textContent,/Lv.4.*4枚/);
 assert.match(n.get('trainingNext').textContent,/あと1枚/);assert.match(n.get('trainingStats').textContent,/たいりょく 126/);
 n.get('trainingSelect').value='1';n.get('trainingSelect').onchange();assert.match(n.get('trainingLevel').textContent,/Lv.100/);assert.match(n.get('trainingNext').textContent,/最大/);
 n.get('trainingSelect').value='2';n.get('trainingSelect').onchange();assert.match(n.get('trainingLevel').textContent,/助っ人専用/);assert.match(n.get('trainingStats').textContent,/こうげき×2・まもり×3/);
 n.get('closeTraining').onclick();assert.equal(h.posted.at(-1).msg.type,'mv-battle-return-cards');assert.equal(n.get('selectionScreen').hidden,true);assert.equal(n.get('battleScreen').hidden,true);const hp=w.testState().enemyHp;h.buttons[2].onclick();h.countdown();assert.equal(w.testState().enemyHp,hp);assert.equal(JSON.stringify(cards),before);
 for(const [count,level] of [[1,1],[2,2],[3,3],[4,4],[7,7],[8,8],[15,15],[16,16],[99,99],[100,100],[101,100]])assert.equal(w.testCopyLevel({rarity:'N',copies:count}),level);
});

test('verified Alba Seraph is an optional assist and is never selectable as a combatant',()=>{
 const h=harness(),n=h.nodes,w=h.window,seraph='創世の白蝶・アルバセラフ';
 const cards=[{name:seraph,rarity:'LR',stats:[9,9,9],copies:3},{name:'双隆角ヴァルト',rarity:'R',stats:[7,5,4],copies:1},{name:'苔灯ルミフェル',rarity:'N',stats:[5,4,3],copies:1}];
 const message={source:w.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards}};
 h.listeners.get('message')({...message,origin:'https://untrusted.test'});
 assert.equal(w.testState().assist,false);assert.equal(n.get('assistBanner').hidden,true);
 h.listeners.get('message')(message);
 assert.equal(n.get('assistToggle').checked,true);assert.equal(n.get('mainCard').children.length,2);assert.equal(n.get('reserveCard').children.length,2);
 assert.ok(n.get('mainCard').children.every(x=>!x.textContent.includes(seraph)));
 n.get('mainCard').value='0';n.get('reserveCard').value='1';n.get('applyDeck').onclick();assert.equal(w.testState().assist,false);
 n.get('mainCard').value='1';n.get('reserveCard').value='2';n.get('applyDeck').onclick();
 assert.equal(n.get('previewPlayerAttack').textContent,'52');assert.equal(n.get('previewPlayerDefense').textContent,'30');assert.equal(n.get('previewAssist').hidden,false);h.begin();
 assert.equal(w.testState().assist,true);assert.equal(n.get('assistBanner').hidden,false);
 const effective=w.testEffectiveStats({atk:26,def:10});assert.equal(effective.atk,52);assert.equal(effective.def,30);
 h.buttons[2].onclick();h.countdown();h.settle();assert.equal(w.testState().enemyHp,190-Math.min(Math.floor(190*.22),Math.round((52-17+8)*.8)));
 h.settle();n.get('assistToggle').checked=false;n.get('applyDeck').onclick();assert.equal(w.testState().assist,false);
 n.get('assistToggle').checked=true;n.get('applyDeck').onclick();assert.equal(w.testState().assist,true);
 h.listeners.get('message')({...message,data:{...message.data,cards:cards.slice(1)}});assert.equal(w.testState().assist,false);assert.equal(n.get('assistBanner').hidden,true);
});

test('compact prep pauses play and returning from training posts an authenticated collection request',()=>{
 const h=harness(),n=h.nodes,w=h.window,s=w.testState();
 n.get('battlePrep').open=true;h.tick();assert.equal(s.seconds,10);
 h.buttons[2].onclick();assert.equal(s.choice,null);
 n.get('editor').open=true;n.get('battlePrep').open=false;n.get('battlePrep').ontoggle();assert.equal(n.get('editor').open,false);
 h.tick();assert.equal(s.seconds,9);
 n.get('openTraining').onclick();assert.equal(n.get('trainingScreen').hidden,false);
 assert.equal(h.posted.at(-1).msg.type,'mv-battle-training-view');assert.equal(h.posted.at(-1).msg.open,true);
 n.get('returnCards').onclick();assert.equal(h.posted.at(-1).msg.type,'mv-battle-return-cards');assert.equal(h.posted.at(-1).origin,h.location.origin);
});
test('battle plays louder effects on actual gestures and respects mute and training exit',()=>{
 const h=harness(),n=h.nodes,w=h.window;const heard=[];let stops=0;
 w.mushiverseBattleV2Sfx={play:(...args)=>heard.push(args),stop:()=>stops++};
 w.localStorage={getItem:key=>key==='mushiverse-battle-volume'?'1':null};
 h.tick();assert.deepEqual(heard.map(r=>r[0]),['countdown']);assert.equal(heard[0][2],2.2);
 h.buttons[2].onclick();assert.equal(heard.at(-1)[0],'rps-scissors');assert.equal(heard.at(-1)[2],2.2);
 for(let i=0;i<9;i++)h.tick();h.settle();assert.ok(heard.some(row=>['hit','hit-dealt'].includes(row[0])));
 h.settle();n.get('soundToggle').onclick();assert.ok(stops>0);const before=heard.length;
 h.buttons[2].onclick();assert.equal(heard.length,before);
 n.get('soundToggle').onclick();assert.equal(heard.at(-1)[0],'select');
 w.localStorage.getItem=key=>key==='mushiverse-gacha-mute'?'true':null;
 const after=heard.length;h.buttons[2].onclick();assert.ok(heard.length>after,'gacha mute must not disable battle audio');
 w.localStorage.getItem=key=>key==='mushiverse-battle-mute'?'true':null;
 const muted=heard.length;h.buttons[2].onclick();assert.equal(heard.length,muted,'battle mute still disables battle audio');
 n.get('openTraining').onclick();assert.ok(stops>1);
});

test('before battle no time expires; start introduces three full seconds before the ten-second round',()=>{
 const h=harness(.99,'',false),n=h.nodes,w=h.window,audio=[];
 w.mushiverseBattleV2Sfx={play:(...args)=>audio.push(['effect',...args]),music:(...args)=>audio.push(['music',...args]),stop:()=>audio.push(['stop']),stopMusic:()=>audio.push(['stopMusic'])};
 assert.equal(n.get('selectionScreen').hidden,false);h.demo();audio.length=0;const s=w.testState();assert.equal(s.phase,'ready');assert.equal(n.get('readyPanel').hidden,false);assert.equal(n.get('countLabel').hidden,true);assert.equal(h.buttons[0].disabled,true);
 for(let i=0;i<20;i++)h.tick();assert.equal(s.seconds,10);assert.equal(s.enemyHp,190);assert.equal(audio.length,0);
 n.get('beginBattle').onclick();assert.equal(s.phase,'intro');assert.equal(n.get('introCount').textContent,'3');assert.ok(audio.some(x=>x[0]==='music'));
 h.buttons[2].onclick();assert.equal(s.choice,null);
 h.tick();assert.equal(n.get('introCount').textContent,'2');h.tick();assert.equal(n.get('introCount').textContent,'1');assert.equal(s.seconds,10);
 h.tick();assert.equal(s.phase,'play');assert.equal(s.seconds,10);assert.equal(n.get('countLabel').hidden,false);assert.equal(h.buttons[0].disabled,false);
 h.buttons[2].onclick();h.countdown();h.settle();assert.equal(s.phase,'play');assert.equal(s.turn,2);assert.equal(s.seconds,10);
 n.get('restart').onclick();assert.equal(w.testState().phase,'ready');assert.ok(audio.some(x=>x[0]==='stop'));
});

test('training sort by many or few owned copies retains the selected card',()=>{
 const h=harness(.99,'?mode=training'),n=h.nodes,w=h.window;
 h.listeners.get('message')({source:w.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards:[
  {name:'甲',rarity:'R',stats:[7,5,4],copies:3},{name:'乙',rarity:'N',stats:[5,4,3],copies:50},{name:'丙',rarity:'SSR',stats:[9,9,9],copies:1}
 ]}});
 n.get('trainingSelect').value='0';n.get('trainingSort').value='copies';n.get('trainingSort').onchange();
 assert.deepEqual(n.get('trainingSelect').children.map(c=>c.value),['1','0','2']);assert.equal(n.get('trainingSelect').value,'0');assert.match(n.get('trainingName').textContent,/甲/);
 n.get('trainingSort').value='copiesAsc';n.get('trainingSort').onchange();
 assert.deepEqual(n.get('trainingSelect').children.map(c=>c.value),['2','0','1']);assert.equal(n.get('trainingSelect').value,'0');
 n.get('trainingSort').value='rarity';n.get('trainingSort').onchange();assert.deepEqual(n.get('trainingSelect').children.map(c=>c.value),['2','0','1']);assert.equal(n.get('trainingSelect').value,'0');
});

test('initial battle is a two-card selection screen; choosing two distinct owned cards unlocks ready only',()=>{
 const h=harness(.99,'',false),n=h.nodes,w=h.window;
 assert.equal(n.get('selectionScreen').hidden,false);assert.equal(n.get('battleScreen').hidden,true);
 h.tick();assert.equal(w.testState().seconds,10);
 const cards=[{name:'双隆角ヴァルト',rarity:'R',stats:[7,5,4],copies:10},{name:'苔灯ルミフェル',rarity:'N',stats:[5,4,3],copies:1},{name:'創世の白蝶・アルバセラフ',rarity:'LR',stats:[9,9,9],copies:1}];
 h.listeners.get('message')({source:w.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards}});
 assert.equal(n.get('demoBattle').hidden,true);assert.equal(n.get('mainCard').children.length,2);
 n.get('mainCard').value='0';n.get('reserveCard').value='0';n.get('reserveCard').onchange();assert.equal(n.get('applyDeck').disabled,true);
 n.get('reserveCard').value='1';n.get('reserveCard').onchange();assert.equal(n.get('applyDeck').disabled,false);assert.match(n.get('firstInfo').textContent,/R Lv.10/);
 n.get('applyDeck').onclick();assert.equal(n.get('selectionScreen').hidden,true);assert.equal(n.get('battleScreen').hidden,false);assert.equal(w.testState().phase,'ready');
 h.begin();assert.equal(w.testState().phase,'play');assert.equal(w.testState().seconds,10);
});

test('owned list lets players tap two distinct species, shows current level power and counts, excludes assist',()=>{
 const h=harness(.99,'',false),n=h.nodes,w=h.window;
 const cards=[{name:'双隆角ヴァルト',rarity:'R',stats:[7,5,4],copies:10},{name:'苔灯ルミフェル',rarity:'N',stats:[5,4,3],copies:1},{name:'創世の白蝶・アルバセラフ',rarity:'LR',stats:[9,9,9],copies:1}];
 h.listeners.get('message')({source:w.parent,origin:h.location.origin,data:{type:'mv-battle-owned-cards',cards}});
 assert.equal(n.get('applyDeck').disabled,true);
 const list=n.get('selectionList');
 assert.equal(list.children.length,2);
 assert.match(list.children[0].attributes['aria-label'],/双隆角ヴァルト 強さ \d+ 10枚/);
 list.children[0].onclick();assert.equal(n.get('applyDeck').disabled,true);
 list.children[1].onclick();assert.equal(n.get('applyDeck').disabled,false);
 assert.match(n.get('firstInfo').textContent,/双隆角ヴァルト.*強さ/);
 n.get('selectionSearch').value='ルミフェル';n.get('selectionSearch').oninput();
 assert.equal(list.children.length,1);assert.equal(n.get('applyDeck').disabled,false);
 n.get('applyDeck').onclick();assert.equal(n.get('pname').textContent,cards[0].name);
 assert.match(n.get('playerStrength').textContent,/強さ \d+/);
});
test('all 400 named catalogue cards have finite power, and duplicate strengthening increases it without changing stats',()=>{
 const h=harness(.99,'',false),w=h.window,p=w.mushiverseCardStrength;
 const cards=[...w.mushiverseClassicCards,...w.mushiverseArchivedCards,...w.mushiverseOriginalCards];
 assert.equal(cards.length,400);
 for(const c of cards){assert.ok(c.name);assert.ok(Number.isFinite(p.strength({...c,copies:1})),c.name)}
 assert.equal(p.strength({rarity:'N',copies:1}),130);
 assert.ok(p.strength({rarity:'N',copies:100})>130);
 assert.ok(p.strength({rarity:'SSR',copies:1})>p.strength({rarity:'N',copies:100}));
 assert.equal(p.strength({rarity:'SSR',copies:100}),300);
 for(const rarity of ['N','R','SR','SSR','LR'])for(let copies=1;copies<=100;copies++)assert.ok(p.strength({rarity,copies})<=300);
 assert.ok(p.assist({name:'創世の白蝶・アルバセラフ',rarity:'LR'}));
});

test('pre-battle compares accurate player and enemy stats before starting; it hides once intro starts',()=>{
 const h=harness(.99,'',false),n=h.nodes;
 h.demo();
 assert.equal(n.get('readyPanel').hidden,false);
 assert.match(n.get('previewPlayerName').textContent,/双隆角ヴァルト/);
 assert.match(n.get('previewEnemyName').textContent,/長弧双顎ラグナス/);
 assert.equal(n.get('previewPlayerHp').textContent,'125');
 assert.equal(n.get('previewPlayerAttack').textContent,'26');
 assert.equal(n.get('previewPlayerDefense').textContent,'10');
 assert.equal(n.get('previewEnemyHp').textContent,'190');
 assert.equal(n.get('previewEnemyAttack').textContent,'44');
 assert.equal(n.get('previewEnemyDefense').textContent,'17');
 assert.match(n.get('previewEnemyPower').textContent,/強さ \d+/);
 assert.equal(n.get('previewAssist').hidden,true);
 h.nodes.get('beginBattle').onclick();
 assert.equal(n.get('readyPanel').hidden,true);
 assert.equal(h.window.testState().phase,'intro');
});
