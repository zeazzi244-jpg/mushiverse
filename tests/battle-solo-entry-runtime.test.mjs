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
test('actual collection mount/battle entry opens owned solo selector, READY, BATTLE, 10-second limit, immediate simultaneous reveal and one-KO result',async()=>{
 const originals={Audio:globalThis.Audio,window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval,now:Date.now,performance:globalThis.performance,random:Math.random};
 const root=new Element('body'),anchor=new Element('div'),nav=new Element('button');nav.id='mvBattleNav';root.append(anchor,nav);
 const events=new Map(),window={user:{id:'fixture'},mushiverseCardArt:()=>new Element('img'),matchMedia:()=>({matches:true}),addEventListener(){}};
 const document={body:root,hidden:false,readyState:'complete',documentElement:{lang:'ja'},querySelector:q=>root.querySelector(q),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>root.querySelector('#'+id),addEventListener:(n,fn)=>events.set(n,[...(events.get(n)||[]),fn]),dispatchEvent(){}};
 const data=new Map(),localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 // Simulate the reported regression: gacha is muted, tap sounds off,
 // and screen ambience off, but the independent battle switch is on.
 window.localStorage=localStorage;
 data.set('mushiverse-gacha-mute','true');
 data.set('mushiverse-tap-sounds-enabled','false');
 data.set('mushiverse-screen-ambience','false');
 let noteStarts=0;
 const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const fakeAudio={state:'running',currentTime:0,destination:{},
  createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(){noteStarts++;},stop(){}};},
  createGain(){return {gain:param(),connect(){},disconnect(){}};},
  suspend(){this.state='suspended';return Promise.resolve();},
  resume(){this.state='running';return Promise.resolve();}
 };
 window.AudioContext=class{constructor(){return fakeAudio;}};
 const musicIntervals=new Map();
 let media=null;class FixtureTrack{constructor(src){this.src=src;this.paused=true;this.currentTime=0;this.plays=0;media=this;}play(){this.paused=false;this.plays++;return Promise.resolve();}pause(){this.paused=true;}}
 const key='mushiverse-v77-game:user:fixture';const cards=[{name:'甲虫',rarity:'N'},{name:'乙虫',rarity:'SR'}];
 data.set(key,JSON.stringify({coins:70,cards}));
 let ms=1000,seq=0,wallOffset=0;const jobs=new Map();
 const advance=(duration)=>{const end=ms+duration;while(true){const task=[...jobs].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!task)break;jobs.delete(task[0]);ms=Math.max(ms,task[1].time);task[1].fn();}ms=end;};
 try{
  Object.assign(globalThis,{window,document,localStorage,Audio:FixtureTrack});
  await import('../js/battle-v1-preview.mjs?solo-entry-test');
  globalThis.setTimeout=(fn,delay)=>{const id=++seq;jobs.set(id,{fn,time:ms+Number(delay)});return id;};globalThis.clearTimeout=id=>jobs.delete(id);globalThis.setInterval=(fn,delay)=>{assert.equal(delay,270);const id=++seq;musicIntervals.set(id,fn);return id;};globalThis.clearInterval=id=>musicIntervals.delete(id);Date.now=()=>ms+wallOffset;globalThis.performance={now:()=>ms};Math.random=()=>.99;
  runInNewContext(readFileSync('js/card-battle.js','utf8'),{window,document,localStorage,Option:Element,console});
  window.mushiverseBattle.mount(anchor,[['甲虫','N'],['乙虫','SR'],['未所持虫','N']],()=>cards,()=> 'ja',{singleOnly:true});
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
  await Promise.resolve();assert.ok(media&&!media.paused,'battle tab starts the track before card selection');
  media.currentTime=3;const playsBeforeStart=media.plays;
  root.querySelector('.rpsPrimary').click();assert.equal(root.querySelector('.soloIntro').textContent,'READY');
  await Promise.resolve();
  assert.equal(media.paused,false,'the official battle start retains the selected MP3');assert.equal(media.currentTime,3);assert.equal(media.plays,playsBeforeStart,'battle start does not restart the track');assert.match(media.src,/battle-mindgame-heavy-bass\.mp3$/);assert.equal(media.loop,true);assert.equal(musicIntervals.size,0,'no second synthesized music loop');
  assert.ok(noteStarts>0);
  const initialPlays=media.plays;media.currentTime=4;assert.equal(initialPlays,1);
  root.querySelector('.rpsAudioToggle').click();assert.equal(media.paused,true);
  assert.equal(root.querySelector('.rpsAudioToggle').getAttribute('aria-pressed'),'false');
  assert.equal(data.get('mushiverse-battle-mute'),'true');
  root.querySelector('.rpsAudioToggle').click();await Promise.resolve();
  assert.equal(media.paused,false);assert.equal(data.get('mushiverse-battle-mute'),'false');
  document.hidden=true;for(const cb of events.get('visibilitychange')||[])cb();assert.equal(media.paused,true);
  document.hidden=false;for(const cb of events.get('visibilitychange')||[])cb();await Promise.resolve();
  assert.equal(media.paused,false,'music resumes after foregrounding');assert.equal(media.currentTime,4);
  advance(2000);assert.equal(root.querySelector('.soloIntro').textContent,'BATTLE');
  advance(1000);assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/10/);
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer').parent.className,'rpsArena');
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer').getAttribute('role'),'timer');
  assert.equal(all(dialog,n=>n.dataset.art==='true').length,2);
  assert.equal(all(dialog,n=>n.dataset.model==='true').length,0);
  assert.equal(root.querySelector('.rpsArena').dataset.visualMode,'art');
  assert.ok(dialog.classList.contains('soloBattleFocus'));
  assert.equal(root.querySelectorAll('.soloVersusBadge').length,1);
  assert.equal(root.querySelectorAll('.rpsCard')[0].querySelector('img'),preloadedArt,'same decoded art reused from prep');
  for(const hand of ['rock','scissors','paper'])assert.ok(all(dialog,n=>n.dataset.hand===hand)[0].children.some(c=>c.getAttribute('data-hand-art')===hand));
  // The in-progress 10-second timer must survive a backgrounded
  // re-render, not restart or permanently stop.
  document.hidden=true;for(const cb of events.get('visibilitychange')||[])cb();
  for(const cb of events.get('mushiverse:language-changed')||[])cb();
  advance(3000);assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/10/);
  document.hidden=false;for(const cb of events.get('visibilitychange')||[])cb();
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/10/);
  const currentHand=()=>all(dialog,n=>n.dataset.hand==='scissors')[0];
  const selected=()=>currentHand().click();
  // Device time adjustments (timezone/NTP/manual change) must not freeze or shorten a round.
  wallOffset=60*60*1000;advance(3000);
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/7/);
  assert.equal(root.querySelector('.rpsRoundReadout'),null);
  wallOffset=-60*60*1000;advance(4000);
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/3/);
  assert.ok(root.querySelector('#mvBattleV1ChoiceTimer').classList.contains('mvBattleV1TimeLow'));
  assert.equal(root.querySelector('.rpsRoundReadout'),null);
  assert.equal(all(dialog,n=>n.dataset.cpuOption&&n.dataset.revealed==='true').length,0);
  const obsolete=currentHand();selected(); // CPU committed at round start.
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null);
  assert.equal(currentHand().disabled,true);assert.match(root.querySelector('.rpsRoundReadout').textContent,/勝ち/);
  const settled=root.querySelector('.rpsRoundReadout').textContent;
  obsolete.click();assert.equal(root.querySelector('.rpsRoundReadout').textContent,settled,'duplicate tap cannot settle twice');
  assert.equal(root.querySelectorAll('.mvBattleV1Panel').length,2);
  assert.equal(all(dialog,n=>n.getAttribute('data-hand-art') && n.parent?.dataset.handShown).length,2);
  assert.equal(all(dialog,n=>n.dataset.cpuOption&&n.dataset.revealed==='true').length,1);
  advance(550);
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/10/);
  assert.equal(root.querySelectorAll('.rpsCard')[0].querySelector('img'),preloadedArt,'art survives each turn');
  // A delayed timer callback must not allow a player hand after expiry.
  ms+=10_000;selected();
  assert.equal(root.querySelector('.rpsRoundReadout'),null);
  assert.ok(root.querySelector('#mvBattleV1ChoiceTimer'));
  advance(0);
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null);
  assert.ok(root.querySelector('.rpsRoundReadout'),'timeout settles automatically once');
  const automaticReadout=root.querySelector('.rpsRoundReadout').textContent;
  selected();assert.equal(root.querySelector('.rpsRoundReadout').textContent,automaticReadout);
  advance(550);assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/10/);
  wallOffset=0;
  for(let i=0;i<20&&!root.querySelector('.rpsResult');i++){selected();advance(550);}
  assert.match(root.querySelector('.rpsResult').textContent,/VICTORY/);
  assert.equal(media.paused,true,'KO stops the background music');assert.equal(media.currentTime,0);
  assert.equal(JSON.parse(data.get(key)).coins,73);
  const progress=JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture'));assert.equal(progress.wins,1);assert.equal(progress.xp,30);assert.equal(progress.cards['甲虫'].xp,20);assert.match(root.querySelector('.soloXpResult').textContent,/30 XP/);
  assert.deepEqual(JSON.parse(data.get(key)).cards,cards);
  advance(40_000);assert.equal(JSON.parse(data.get(key)).coins,73);assert.equal(JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture')).wins,1);
  // One manual round plus unattended automatic wins cannot farm local coins.
  root.querySelector('.rpsResult').querySelector('.rpsPrimary').click();
  advance(3000);selected();advance(550);
  for(let i=0;i<30&&!root.querySelector('.rpsResult');i++){
   Math.random=()=>.5;advance(10000);Math.random=()=>.99;advance(550);
  }
  assert.match(root.querySelector('.rpsResult').textContent,/VICTORY/);
  assert.match(root.querySelector('.rpsResult').textContent,/自動対戦は報酬なし/);
  assert.equal(JSON.parse(data.get(key)).coins,73);
  assert.equal(JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture')).wins,1);
  // From the actual result/selection flow, a boss battle grants only existing coins + local practice XP.
  all(dialog,n=>n.tagName==='button'&&n.textContent==='カードを選び直す')[0].click();
  all(dialog,n=>n.tagName==='button'&&n.textContent==='ボス戦')[0].click();
  root.querySelectorAll('.soloRosterRow').find(n=>n.textContent.includes('甲虫')).click();
  assert.match(root.querySelectorAll('.soloCompare')[1].textContent,/BOSS/);
  root.querySelector('.rpsPrimary').click();assert.equal(root.querySelector('.soloIntro').textContent,'BOSS READY');
  advance(3000);
  for(let i=0;i<30&&!root.querySelector('.rpsResult');i++){selected();advance(550);}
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
  for(let i=0;i<30&&!root.querySelector('.rpsResult');i++){selected();advance(550);}
  assert.match(root.querySelector('.rpsResult').textContent,/1階クリア/);
  const afterStory=JSON.parse(data.get(key));assert.equal(afterStory.coins,81);assert.deepEqual(afterStory.cards,cards);
  assert.deepEqual(afterStory.storyProgress.cleared,['forest-01']);
  const storyGrowth=JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture'));
  assert.equal(storyGrowth.xp,115);
  assert.ok(all(dialog,n=>n.tagName==='button'&&n.textContent==='次の階層へ').length);
  advance(40_000);assert.equal(JSON.parse(data.get(key)).coins,81);
  all(dialog,n=>n.tagName==='button'&&n.textContent==='次の階層へ')[0].click();
  assert.match(root.querySelector('.soloStoryInfo').textContent,/2\/100/);
  window.user={id:'other'};for(const cb of events.get('mushiverse:profile-account')||[])cb();assert.equal(dialog.open,false);assert.equal(media.paused,true,'account switch closes and stops the battle');
 }finally{
  for(const k of ['Audio','window','document','localStorage','setTimeout','clearTimeout','setInterval','clearInterval']){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}
  Date.now=originals.now;globalThis.performance=originals.performance;Math.random=originals.random;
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
 const originals={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,now:Date.now,performance:globalThis.performance,random:Math.random};
 const root=new Element('body'),nav=new Element('button');nav.id='mvBattleNav';root.append(nav);
 const data=new Map(),localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const document={body:root,hidden:false,readyState:'complete',documentElement:{lang:'ja'},querySelector:q=>root.querySelector(q),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>root.querySelector('#'+id),addEventListener(){},dispatchEvent(){}};
 const cards=[{name:'甲虫',rarity:'SSR',stats:[100,20,8],copies:1},{name:'乙虫',rarity:'SSR',stats:[100,20,8],copies:1}];
 const window={user:{id:'duel-ui'},mushiverseCardArt:()=>new Element('img'),matchMedia:()=>({matches:true}),addEventListener(){}};
 let ms=1000,seq=0,wallOffset=0;const jobs=new Map();
 const advance=duration=>{const end=ms+duration;while(true){const next=[...jobs].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!next)break;jobs.delete(next[0]);ms=next[1].time;next[1].fn();}ms=end;};
 try{
  Object.assign(globalThis,{window,document,localStorage});
  await import('../js/battle-v1-preview.mjs?cpu-hand-special-ui-test');
  globalThis.setTimeout=(fn,delay)=>{const id=++seq;jobs.set(id,{fn,time:ms+Number(delay)});return id;};globalThis.clearTimeout=id=>jobs.delete(id);Date.now=()=>ms+wallOffset;globalThis.performance={now:()=>ms};Math.random=()=>.99;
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
   assert.equal(pickedCPU().length,0,'CPU hand hidden until player commits');hand('paper').click();
   assert.equal(pickedCPU().length,1);assert.equal(pickedCPU()[0].dataset.cpuOption,'paper');advance(550);
  }
  assert.equal(playerSkill().dataset.ready,'true');assert.equal(playerSkill().disabled,false);assert.equal(cpuSkill().dataset.ready,'true');assert.equal(pickedCPU().length,0);
  hand('rock').click();
  assert.equal(cpuSkill().dataset.fired,'true');assert.equal(pickedCPU()[0].dataset.special,'true');assert.equal(pickedCPU()[0].dataset.cpuOption,'paper');advance(550);
  assert.equal(cpuSkill().dataset.ready,'false');assert.equal(pickedCPU().length,0);
  playerSkill().click();assert.equal(playerSkill().getAttribute('aria-pressed'),'true');hand('scissors').click();
  assert.equal(pickedCPU().length,1);
  assert.equal(playerSkill().dataset.fired,'true');assert.equal(hand('scissors').dataset.special,'true');
 }finally{
  for(const k of ['window','document','localStorage','setTimeout','clearTimeout']){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}Date.now=originals.now;globalThis.performance=originals.performance;Math.random=originals.random;
 }
});

test('formal entry reports import/open failure on current screen and resets label after retry',()=>{
 const root=new Element('body'),anchor=new Element('div'),nav=new Element('button');nav.id='mvBattleNav';root.append(anchor,nav);
 const document={getElementById:id=>root.querySelector('#'+id),createElement:t=>new Element(t),addEventListener(){}};
 let count=0,errors=[];const window={user:{id:'fixture'},toast:m=>errors.push(m),mushiverseOpenBattlePreview:()=>{if(++count===1)throw Error('fixture')},};
 const localStorage={getItem:()=>null};
 runInNewContext(readFileSync('js/card-battle.js','utf8'),{window,document,localStorage,Option:Element,console});
 const cards=[{name:'甲虫',rarity:'N'},{name:'乙虫',rarity:'SR'}];
 window.mushiverseBattle.mount(anchor,[['甲虫','N'],['乙虫','SR'],['未所持虫','N']],()=>cards,()=> 'ja',{singleOnly:true});
 const entry=document.getElementById('mvDuelOpen');entry.click();assert.equal(errors.length,1);assert.match(errors[0],/バトルを開けません/);assert.equal(entry.disabled,false);
 entry.click();assert.equal(count,2);assert.equal(entry.disabled,false);assert.doesNotMatch(entry.textContent,/開けません/);
});
