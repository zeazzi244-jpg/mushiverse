import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.listeners={};this.value='';this.open=false;this.disabled=false;this.isConnected=true;this.classes=new Set();this.classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),toggle:(k,v)=>v?this.classes.add(k):this.classes.delete(k),contains:k=>this.classes.has(k)};}
 set textContent(v){this.text=String(v??'');this.children=[];}
 get textContent(){return (this.text||'')+this.children.map(c=>c.textContent||'').join('');}
 append(...children){for(const c of children){c.parent=this;this.children.push(c);}}
 prepend(...children){for(const c of children)c.parent=this;this.children.unshift(...children);}
 after(node){this.parent?.append(node);}
 insertAdjacentElement(_,node){this.after(node);}
 replaceChildren(...nodes){this.children=[];this.text='';this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k];}
 addEventListener(k,fn){this.listeners[k]=fn;}
 click(){if(!this.disabled){this.onclick?.();this.listeners.click?.();}}
 showModal(){this.open=true;}
 close(){this.open=false;this.onclose?.();this.listeners.close?.();}
 focus(){}
 getContext(){return null;}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 querySelectorAll(selector){return all(this,n=>selector.split(',').some(part=>part.trim().startsWith('.')?n.className?.split(' ').includes(part.trim().slice(1)):part.trim().startsWith('#')?n.id===part.trim().slice(1):n.tagName===part.trim()));}
}
function all(root,match){return [...(match(root)?[root]:[]),...root.children.flatMap(c=>all(c,match))];}
test('actual collection mount/battle entry opens owned solo selector, READY, BATTLE, 20-second lock and one-KO result',async()=>{
 const originals={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,now:Date.now,random:Math.random};
 const root=new Element('body'),anchor=new Element('div'),nav=new Element('button');nav.id='mvBattleNav';root.append(anchor,nav);
 const events=new Map(),window={user:{id:'fixture'},mushiverseCardArt:()=>new Element('img'),matchMedia:()=>({matches:true}),addEventListener(){}};
 const document={body:root,hidden:false,readyState:'complete',documentElement:{lang:'ja'},querySelector:q=>root.querySelector(q),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>root.querySelector('#'+id),addEventListener:(n,fn)=>events.set(n,[...(events.get(n)||[]),fn]),dispatchEvent(){}};
 const data=new Map(),localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const key='mushiverse-v77-game:user:fixture';const cards=[{name:'甲虫',rarity:'N'},{name:'乙虫',rarity:'SR'}];
 data.set(key,JSON.stringify({coins:70,cards}));
 let ms=1000,seq=0;const jobs=new Map();
 const advance=(duration)=>{const end=ms+duration;while(true){const task=[...jobs].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!task)break;jobs.delete(task[0]);ms=task[1].time;task[1].fn();}ms=end;};
 try{
  Object.assign(globalThis,{window,document,localStorage});
  await import('../js/battle-v1-preview.mjs?solo-entry-test');
  globalThis.setTimeout=(fn,delay)=>{const id=++seq;jobs.set(id,{fn,time:ms+Number(delay)});return id;};globalThis.clearTimeout=id=>jobs.delete(id);Date.now=()=>ms;Math.random=()=>.99;
  runInNewContext(readFileSync('js/card-battle.js','utf8'),{window,document,localStorage,Option:Element,console});
  window.mushiverseBattle.mount(anchor,[['甲虫','N'],['乙虫','SR'],['未所持虫','N']],()=>cards,()=> 'ja',{singleOnly:true});
  // A malformed navigation payload must not crash or mutate the player's wallet.
  assert.doesNotThrow(()=>window.mushiverseOpenBattlePreview(cards,null));
  assert.equal(root.querySelector('.mvBattleV1Dialog').open,true);
  assert.match(root.querySelector('[role=alert]')?.textContent??root.querySelector('.soloTutorial').textContent,/対戦相手を読み込めません/);
  root.querySelector('.rpsPrimary').click();
  assert.equal(root.querySelector('.mvBattleV1Dialog').open,false);
  assert.deepEqual(JSON.parse(data.get(key)),{coins:70,cards});
  const entry=document.getElementById('mvDuelOpen');entry.click();
  const dialog=root.querySelector('.mvBattleV1Dialog');assert.equal(dialog.open,true);
  assert.ok(root.querySelector('.soloTutorial'));
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null);
  all(dialog,n=>n.dataset.tutorialSample==='0')[0].click();
  for(const hand of ['rock','scissors','paper'])assert.ok(all(dialog,n=>n.dataset.tutorialHand===hand)[0].children.some(c=>c.getAttribute('data-hand-art')===hand));
  all(dialog,n=>n.dataset.tutorialHand==='scissors')[0].click();assert.match(root.querySelector('.soloTutorialFeedback').textContent,/パー/);
  all(dialog,n=>n.dataset.tutorialHand==='rock')[0].click();assert.match(root.querySelector('.soloTutorialFeedback').textContent,/あいこ/);
  all(dialog,n=>n.dataset.tutorialHand==='paper')[0].click();
  all(dialog,n=>n.dataset.tutorialSkill==='true')[0].click();
  assert.match(root.querySelector('.soloTutorial').textContent,/クリア/);
  all(dialog,n=>n.dataset.tutorialDone==='true')[0].click();
  assert.equal(data.get('mushiverse-solo-tutorial-v1:user:fixture'),'done');
  assert.equal(JSON.parse(data.get(key)).coins,70);assert.equal(data.has('mushiverse-solo-growth-v1:user:fixture'),false);
  assert.deepEqual(JSON.parse(data.get(key)).cards,cards);
  root.querySelector('.soloTutorialReplay').click();assert.ok(root.querySelector('.soloTutorial'));
  all(dialog,n=>n.dataset.tutorialSkip==='true')[0].click();
  assert.equal(root.querySelectorAll('.soloRosterRow').length,2);
  assert.equal(root.querySelector('.soloVisualChoice'),null,'experimental 3D cannot be selected');
  assert.equal(root.querySelector('.rpsPrimary'),null,'do not show an unusable start button before selection');
  assert.equal(root.querySelector('.soloComparison'),null);
  assert.equal(root.querySelectorAll('.soloRosterThumb').length,2);
  assert.equal(root.querySelectorAll('.soloRosterMove').length,0);
  assert.match(root.querySelector('.soloStepTitle').textContent,/1匹/);
  const row=root.querySelectorAll('.soloRosterRow').find(n=>n.textContent.includes('甲虫'));row.click();
  assert.equal(root.querySelector('.rpsPrimary').disabled,false);
  assert.equal(root.querySelector('.soloRoster'),null,'the comparison is a separate screen');
  assert.equal(root.querySelectorAll('.soloCompare').length,2);
  assert.match(root.querySelector('.soloStepTitle').textContent,/対戦相手/);
  root.querySelector('.soloBack').click();
  assert.equal(root.querySelectorAll('.soloRosterRow').length,2);
  root.querySelectorAll('.soloRosterRow').find(n=>n.textContent.includes('甲虫')).click();
  assert.match(root.querySelector('.soloCompare').textContent,/甲虫.*130/);
  assert.match(root.querySelector('.soloMatchup').textContent,/相性：.*通常攻撃/);
  const preloadedArt=root.querySelector('.soloCompare').querySelector('img');
  assert.ok(preloadedArt);
  root.querySelector('.rpsPrimary').click();assert.equal(root.querySelector('.soloIntro').textContent,'READY');
  advance(2000);assert.equal(root.querySelector('.soloIntro').textContent,'BATTLE');
  advance(1000);assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/20/);
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer').parent.className,'rpsArena');
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer').getAttribute('role'),'timer');
  assert.equal(all(dialog,n=>n.dataset.art==='true').length,2);
  assert.equal(all(dialog,n=>n.dataset.model==='true').length,0);
  assert.equal(root.querySelector('.rpsArena').dataset.visualMode,'art');
  assert.ok(dialog.classList.contains('soloBattleFocus'));
  assert.equal(root.querySelectorAll('.soloVersusBadge').length,1);
  assert.equal(root.querySelectorAll('.rpsCard')[0].querySelector('img'),preloadedArt,'same decoded art reused from prep');
  for(const hand of ['rock','scissors','paper'])assert.ok(all(dialog,n=>n.dataset.hand===hand)[0].children.some(c=>c.getAttribute('data-hand-art')===hand));
  const currentHand=()=>all(dialog,n=>n.dataset.hand==='scissors')[0];
  const selected=()=>currentHand().click();
  selected();assert.equal(currentHand().disabled,true);advance(17000);
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/3/);
  assert.ok(root.querySelector('#mvBattleV1ChoiceTimer').classList.contains('mvBattleV1TimeLow'));
  advance(2999);
  assert.equal(root.querySelector('.rpsRoundReadout'),null);
  advance(1);assert.match(root.querySelector('.rpsRoundReadout').textContent,/勝ち/);
  assert.equal(root.querySelectorAll('.mvBattleV1Panel').length,2);
  assert.equal(all(dialog,n=>n.getAttribute('data-hand-art') && n.parent?.dataset.handShown).length,2);
  assert.equal(all(dialog,n=>n.dataset.cpuOption&&n.dataset.revealed==='true').length,1);
  advance(550);
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/20/);
  assert.equal(root.querySelectorAll('.rpsCard')[0].querySelector('img'),preloadedArt,'art survives each turn');
  for(let i=0;i<20&&!root.querySelector('.rpsResult');i++){selected();advance(20_000);advance(550);}
  assert.match(root.querySelector('.rpsResult').textContent,/VICTORY/);
  assert.equal(JSON.parse(data.get(key)).coins,73);
  const progress=JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture'));assert.equal(progress.wins,1);assert.equal(progress.xp,30);assert.equal(progress.cards['甲虫'].xp,20);assert.match(root.querySelector('.soloXpResult').textContent,/30 XP/);
  assert.deepEqual(JSON.parse(data.get(key)).cards,cards);
  advance(40_000);assert.equal(JSON.parse(data.get(key)).coins,73);assert.equal(JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture')).wins,1);
  // From the actual result/selection flow, a boss battle grants only existing coins + local practice XP.
  all(dialog,n=>n.tagName==='button'&&n.textContent==='カードを選び直す')[0].click();
  all(dialog,n=>n.tagName==='button'&&n.textContent==='ボス戦')[0].click();
  root.querySelectorAll('.soloRosterRow').find(n=>n.textContent.includes('甲虫')).click();
  assert.match(root.querySelectorAll('.soloCompare')[1].textContent,/BOSS/);
  root.querySelector('.rpsPrimary').click();assert.equal(root.querySelector('.soloIntro').textContent,'BOSS READY');
  advance(3000);
  for(let i=0;i<30&&!root.querySelector('.rpsResult');i++){selected();advance(20_000);advance(550);}
  assert.match(root.querySelector('.rpsResult').textContent,/BOSS CLEAR/);
  assert.equal(JSON.parse(data.get(key)).coins,76);
  const grown=JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture'));
  assert.equal(grown.bossWins,1);assert.equal(grown.wins,2);assert.equal(grown.xp,80);assert.ok(grown.titles.includes('boss'));
  assert.deepEqual(JSON.parse(data.get(key)).cards,cards);
  // Open the actual home story list, play floor 1, and persist a single
  // clear/reward without giving the ordinary +3 coins a second time.
  dialog.close();
  const profile=new Element('section');profile.id='profile';const intro=new Element('div');intro.className='mvSectionIntro';profile.append(intro);root.append(profile);
  await import('../js/story-home.mjs?story-entry-test');
  const story=root.querySelector('#mvStoryHome');assert.ok(story);
  all(story,n=>n.tagName==='button'&&n.textContent==='冒険を始める')[0].click();
  const floor1=all(story,n=>n.tagName==='button'&&n.textContent.startsWith('1階'))[0];
  const floor2=all(story,n=>n.tagName==='button'&&n.textContent.startsWith('2階'))[0];
  assert.equal(floor1.disabled,false);assert.equal(floor2.disabled,true);
  floor1.click();assert.equal(dialog.open,true);assert.match(root.querySelector('.soloStoryInfo').textContent,/1\/100/);
  root.querySelectorAll('.soloRosterRow').find(n=>n.textContent.includes('甲虫')).click();
  root.querySelector('.rpsPrimary').click();advance(3000);
  for(let i=0;i<30&&!root.querySelector('.rpsResult');i++){selected();advance(20_000);advance(550);}
  assert.match(root.querySelector('.rpsResult').textContent,/1階クリア/);
  const afterStory=JSON.parse(data.get(key));assert.equal(afterStory.coins,81);assert.deepEqual(afterStory.cards,cards);
  assert.deepEqual(afterStory.storyProgress.cleared,['forest-01']);
  const storyGrowth=JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture'));
  assert.equal(storyGrowth.xp,115);
  assert.ok(all(dialog,n=>n.tagName==='button'&&n.textContent==='次の階層へ').length);
  advance(40_000);assert.equal(JSON.parse(data.get(key)).coins,81);
  all(dialog,n=>n.tagName==='button'&&n.textContent==='次の階層へ')[0].click();
  assert.match(root.querySelector('.soloStoryInfo').textContent,/2\/100/);
  window.user={id:'other'};for(const cb of events.get('mushiverse:profile-account')||[])cb();assert.equal(dialog.open,false);
 }finally{
  for(const k of ['window','document','localStorage','setTimeout','clearTimeout']){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}
  Date.now=originals.now;Math.random=originals.random;
 }
});
test('app nav invokes the collection entry with single-only mode enabled',()=>{
 const html=readFileSync('index.html','utf8');
 assert.match(html,/mushiverseBattle\?\.mount\([^\n]+\{singleOnly:true\}\)/);
 assert.match(html,/const entry=document\.getElementById\('mvDuelOpen'\);if\(entry\)entry\.click\(\)/);
});
test('illustrated card picker loads only 12 cards per page, filters, and preserves a single selection before battle',async()=>{
 const originals={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
 const root=new Element('body'),nav=new Element('button');nav.id='mvBattleNav';root.append(nav);
 const data=new Map(),localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const document={body:root,hidden:false,readyState:'complete',documentElement:{lang:'ja'},querySelector:q=>root.querySelector(q),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>root.querySelector('#'+id),addEventListener(){},dispatchEvent(){}};
 const cards=Array.from({length:26},(_,i)=>({name:'昆虫'+String(i+1).padStart(2,'0'),rarity:'N',stats:[100,20,8],copies:1}));
 const window={user:{id:'chooser'},mushiverseCardArt:()=>new Element('img'),matchMedia:()=>({matches:true}),addEventListener(){}};
 try{
  Object.assign(globalThis,{window,document,localStorage});
  await import('../js/battle-v1-preview.mjs?large-illustrated-roster-test');
  window.mushiverseOpenBattlePreview(cards,{opponents:cards,locale:()=> 'ja'});
  all(root,n=>n.dataset.tutorialSkip==='true')[0].click();
  let rows=()=>root.querySelectorAll('.soloRosterRow');
  assert.equal(rows().length,12);assert.equal(root.querySelector('.soloRosterCount').textContent,'1–12 / 26');
  assert.equal(root.querySelectorAll('.soloRosterThumb').every(n=>n.querySelector('img')),true);
  const pageNav=root.querySelector('.soloRosterPages');
  pageNav.children[2].click();assert.equal(rows().length,12);assert.equal(root.querySelector('.soloRosterCount').textContent,'13–24 / 26');
  pageNav.children[2].click();assert.equal(rows().length,2);assert.equal(root.querySelector('.soloRosterCount').textContent,'25–26 / 26');
  assert.equal(pageNav.children[2].disabled,true);
  const search=root.querySelector('input');search.value='昆虫26';search.listeners.input();
  assert.equal(rows().length,1);assert.match(rows()[0].textContent,/昆虫26/);
  rows()[0].click();assert.equal(rows().length,0);assert.equal(root.querySelectorAll('.soloCompare').length,2);
  assert.match(root.querySelector('.soloCompare').textContent,/昆虫26/);
  assert.equal(root.querySelector('.rpsPrimary').disabled,false);
  root.querySelector('.soloBack').click();assert.equal(rows().length,1);assert.equal(root.querySelector('input').value,'昆虫26');
  const searchAgain=root.querySelector('input');searchAgain.value='不存在';searchAgain.listeners.input();
  assert.equal(rows().length,0);assert.match(root.querySelector('.soloRoster').textContent,/該当するカードがありません/);
  assert.equal(root.querySelector('.rpsPrimary'),null);
  assert.equal(data.has('mushiverse-v77-game:user:chooser'),false);
 }finally{for(const k of Object.keys(originals)){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}}
});

test('both hands and charged specials are visible on their own side without revealing a CPU hand early',async()=>{
 const originals={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,now:Date.now,random:Math.random};
 const root=new Element('body'),nav=new Element('button');nav.id='mvBattleNav';root.append(nav);
 const data=new Map(),localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const document={body:root,hidden:false,readyState:'complete',documentElement:{lang:'ja'},querySelector:q=>root.querySelector(q),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>root.querySelector('#'+id),addEventListener(){},dispatchEvent(){}};
 const cards=[{name:'甲虫',rarity:'SSR',stats:[100,20,8],copies:1},{name:'乙虫',rarity:'SSR',stats:[100,20,8],copies:1}];
 const window={user:{id:'duel-ui'},mushiverseCardArt:()=>new Element('img'),matchMedia:()=>({matches:true}),addEventListener(){}};
 let ms=1000,seq=0;const jobs=new Map();
 const advance=duration=>{const end=ms+duration;while(true){const next=[...jobs].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!next)break;jobs.delete(next[0]);ms=next[1].time;next[1].fn();}ms=end;};
 try{
  Object.assign(globalThis,{window,document,localStorage});
  await import('../js/battle-v1-preview.mjs?cpu-hand-special-ui-test');
  globalThis.setTimeout=(fn,delay)=>{const id=++seq;jobs.set(id,{fn,time:ms+Number(delay)});return id;};globalThis.clearTimeout=id=>jobs.delete(id);Date.now=()=>ms;Math.random=()=>.99;
  window.mushiverseOpenBattlePreview(cards,{opponents:cards,locale:()=> 'ja',difficulty:0});
  all(root,n=>n.dataset.tutorialSkip==='true')[0].click();
  root.querySelectorAll('.soloRosterRow')[0].click();root.querySelector('.rpsPrimary').click();advance(3000);
  const cpuOptions=()=>all(root,n=>n.dataset.cpuOption);
  const pickedCPU=()=>cpuOptions().filter(n=>n.dataset.revealed==='true');
  const hand=value=>all(root,n=>n.dataset.hand===value)[0];
  const playerSkill=()=>root.querySelector('.rpsSkill');
  const cpuSkill=()=>root.querySelector('.soloCpuSkill');
  assert.equal(cpuOptions().length,3);assert.ok(cpuOptions().every(n=>n.tagName==='span'&&!n.listeners.click));
  assert.equal(pickedCPU().length,0);assert.equal(playerSkill().disabled,true);
  for(let i=0;i<10;i++){
   hand('paper').click();assert.equal(pickedCPU().length,0,'CPU hand hidden even after player locks');
   advance(20000);assert.equal(pickedCPU().length,1);assert.equal(pickedCPU()[0].dataset.cpuOption,'paper');advance(550);
  }
  assert.equal(playerSkill().dataset.ready,'true');assert.equal(playerSkill().disabled,false);assert.equal(cpuSkill().dataset.ready,'true');assert.equal(pickedCPU().length,0);
  hand('rock').click();advance(20000);
  assert.equal(cpuSkill().dataset.fired,'true');assert.equal(pickedCPU()[0].dataset.special,'true');assert.equal(pickedCPU()[0].dataset.cpuOption,'paper');advance(550);
  assert.equal(cpuSkill().dataset.ready,'false');assert.equal(pickedCPU().length,0);
  playerSkill().click();assert.equal(playerSkill().getAttribute('aria-pressed'),'true');hand('scissors').click();
  assert.equal(pickedCPU().length,0);advance(20000);
  assert.equal(playerSkill().dataset.fired,'true');assert.equal(hand('scissors').dataset.special,'true');
 }finally{
  for(const k of ['window','document','localStorage','setTimeout','clearTimeout']){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}Date.now=originals.now;Math.random=originals.random;
 }
});
test('support collection and single optional slot share story unlocks and activate visibly once in a real battle',async()=>{
 const originals={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,now:Date.now,random:Math.random};
 const root=new Element('body'),nav=new Element('button');nav.id='mvBattleNav';const collection=new Element('section');collection.id='collection';root.append(nav,collection);
 const data=new Map(),localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const events=new Map(),document={body:root,hidden:false,readyState:'complete',documentElement:{lang:'ja'},querySelector:q=>root.querySelector(q),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>root.querySelector('#'+id),addEventListener:(n,fn)=>events.set(n,[...(events.get(n)||[]),fn]),dispatchEvent(){}};
 const cards=[{name:'甲虫',rarity:'SSR',stats:[100,20,8],copies:1},{name:'乙虫',rarity:'SSR',stats:[100,20,8],copies:1}];
 const window={user:{id:'support-ui'},mushiverseCardArt:()=>new Element('img'),matchMedia:()=>({matches:true}),addEventListener(){}};
 const key='mushiverse-v77-game:user:support-ui';
 data.set(key,JSON.stringify({coins:70,cards,storyProgress:{cleared:['forest-01']}}));
 let ms=1000,seq=0;const jobs=new Map();
 const advance=duration=>{const end=ms+duration;while(true){const next=[...jobs].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!next)break;jobs.delete(next[0]);ms=next[1].time;next[1].fn();}ms=end;};
 try{
  Object.assign(globalThis,{window,document,localStorage});
  await import('../js/battle-v1-preview.mjs?support-ui-test');
  globalThis.setTimeout=(fn,delay)=>{const id=++seq;jobs.set(id,{fn,time:ms+Number(delay)});return id;};globalThis.clearTimeout=id=>jobs.delete(id);Date.now=()=>ms;Math.random=()=>.99;
  const shelf=root.querySelector('#mvSoloSupportCollection');assert.match(shelf.textContent,/サポートカード 2\/6/);
  assert.equal(shelf.querySelectorAll('.soloSupportTile').length,6);
  window.mushiverseOpenBattlePreview(cards,{opponents:cards,locale:()=> 'ja',difficulty:0});
  all(root,n=>n.dataset.tutorialSkip==='true')[0].click();root.querySelectorAll('.soloRosterRow')[0].click();
  const equipped=id=>all(root,n=>n.dataset.supportId===id)[0];
  assert.equal(equipped('riock').disabled,true);assert.equal(equipped('centipede').disabled,false);assert.equal(equipped('tiger-beetle').disabled,false);
  equipped('centipede').click();assert.equal(equipped('centipede').getAttribute('aria-pressed'),'true');
  equipped('tiger-beetle').click();assert.equal(equipped('centipede').getAttribute('aria-pressed'),'false');assert.equal(equipped('tiger-beetle').getAttribute('aria-pressed'),'true');
  equipped('centipede').click();root.querySelector('.rpsPrimary').click();advance(3000);
  assert.match(root.querySelector('.soloSupportBattleState').textContent,/ムカデ.*発動待ち/);
  const chosen=()=>all(root,n=>n.dataset.hand==='scissors')[0].click();
  chosen();advance(20000);
  assert.equal(root.querySelector('.soloSupportBattleState').dataset.activated,'true');assert.match(root.querySelector('.soloSupportBattleState').textContent,/毒牙/);
  advance(550);chosen();advance(20000);
  assert.equal(root.querySelector('.soloSupportBattleState').dataset.activated,'false');assert.match(root.querySelector('.soloSupportBattleState').textContent,/使用済み/);
  assert.deepEqual(JSON.parse(data.get(key)),{coins:70,cards,storyProgress:{cleared:['forest-01']}});
  window.user={id:'another'};for(const fn of events.get('mushiverse:profile-account')||[])fn();
  assert.match(shelf.textContent,/サポートカード 1\/6/);assert.equal(root.querySelector('.mvBattleV1Dialog').open,false);
 }finally{
  for(const k of ['window','document','localStorage','setTimeout','clearTimeout']){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}Date.now=originals.now;Math.random=originals.random;
 }
});
