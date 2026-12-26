import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {TRACKS} from './helpers/approved-battle-audio-fixture.mjs';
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
 const originals={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval,fetch:globalThis.fetch,Audio:globalThis.Audio,now:Date.now,performance:globalThis.performance,random:Math.random};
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
 let noteStarts=0,bossFetches=0,bossStarts=0,bossStops=0,selectionStarts=0,selectionStops=0;
 const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const fakeAudio={state:'running',currentTime:0,destination:{},
  createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(){noteStarts++;},stop(){}};},
  createGain(){return {gain:param(),connect(){},disconnect(){}};},
  decodeAudioData:async input=>{const track=Object.values(TRACKS).find(t=>t.bytes===input.byteLength);assert.ok(track);return {duration:track.duration,track:track.name};},
  createBuffer(channels,length,rate){const data=Array.from({length:channels},()=>new Float32Array(length));return {duration:length/rate,getChannelData:i=>data[i]};},
  createBufferSource(){return {loop:false,connect(){},disconnect(){},start(){assert.equal(this.loop,true);if(this.buffer.track===TRACKS.selection.name)selectionStarts++;else if(this.buffer.track===TRACKS.boss.name)bossStarts++;else combatSources.add(this);},stop(){if(this.buffer.track===TRACKS.selection.name)selectionStops++;else if(this.buffer.track===TRACKS.boss.name)bossStops++;else combatSources.delete(this);}};},
  suspend(){this.state='suspended';return Promise.resolve();},
  resume(){this.state='running';return Promise.resolve();}
 };
 window.AudioContext=class{constructor(){return fakeAudio;}};
 const koVoices=[];
 class NarrationAudio{
  constructor(url){this.url=url;this.paused=false;this.playCount=0;this.currentTime=0;this.listeners={};koVoices.push(this);}
  addEventListener(name,callback){this.listeners[name]=callback;}
  play(){this.playCount++;return Promise.resolve();}
  pause(){this.paused=true;}
 }
 const combatSources=new Set();
 const key='mushiverse-v77-game:user:fixture';const cards=[{name:'甲虫',rarity:'N'},{name:'乙虫',rarity:'SR'}];
 data.set(key,JSON.stringify({coins:70,cards}));
 let ms=1000,seq=0,wallOffset=0;const jobs=new Map();
 const advance=(duration)=>{const end=ms+duration;while(true){const task=[...jobs].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!task)break;jobs.delete(task[0]);ms=Math.max(ms,task[1].time);task[1].fn();}ms=end;};
 try{
  Object.assign(globalThis,{window,document,localStorage,Audio:NarrationAudio});
  globalThis.fetch=async url=>{const t=Object.values(TRACKS).find(x=>String(url).endsWith('/assets/audio/'+x.name));assert.ok(t);if(t===TRACKS.boss)bossFetches++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(t.bytes)};};
  const flushAudio=()=>new Promise(resolve=>setImmediate(resolve));
  await import('../js/battle-v1-preview.mjs?solo-entry-test');
  globalThis.setTimeout=(fn,delay)=>{const id=++seq;jobs.set(id,{fn,time:ms+Number(delay)});return id;};globalThis.clearTimeout=id=>jobs.delete(id);globalThis.setInterval=()=>{throw Error('battle music must not synthesize an interval loop');};globalThis.clearInterval=()=>{};Date.now=()=>ms+wallOffset;globalThis.performance={now:()=>ms};Math.random=()=>.99;
  runInNewContext(readFileSync('js/card-battle.js','utf8'),{window,document,localStorage,Option:Element,console});
  window.mushiverseBattle.mount(anchor,[['甲虫','N'],['乙虫','SR'],['未所持虫','N']],()=>cards,()=> 'ja',{singleOnly:true});
  const entry=document.getElementById('mvDuelOpen');entry.click();await flushAudio();
  const dialog=root.querySelector('.mvBattleV1Dialog');assert.equal(dialog.open,true);
  assert.ok(root.querySelector('.soloTutorial'));
  assert.equal(selectionStarts,1,'first actual battle tap unlocks preparation soundtrack');assert.equal(combatSources.size,0);assert.equal(bossFetches,0);
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null);assert.equal(koVoices.length,0);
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
  assert.equal(combatSources.size,0,'combat track must not start during selection');
  assert.equal(selectionStarts,1,'roster/tutorial/comparison/back retain the single selection loop');
  assert.equal(selectionStops,0);
  root.querySelector('.rpsAudioToggle').click();assert.equal(selectionStops,1);
  assert.equal(root.querySelector('.rpsAudioToggle').getAttribute('aria-pressed'),'false');
  assert.equal(data.get('mushiverse-battle-mute'),'true');
  root.querySelector('.rpsAudioToggle').click();await flushAudio();
  assert.equal(selectionStarts,2);assert.equal(data.get('mushiverse-battle-mute'),'false');
  root.querySelector('.rpsPrimary').click();assert.equal(root.querySelector('.soloIntro').textContent,'READY');
  await flushAudio();assert.equal(selectionStarts,2,'READY retains preparation music');
  assert.equal(combatSources.size,0);assert.equal(bossFetches,0);
  document.hidden=true;for(const cb of events.get('visibilitychange')||[])cb();assert.equal(selectionStops,2);
  document.hidden=false;for(const cb of events.get('visibilitychange')||[])cb();await flushAudio();
  assert.equal(selectionStarts,3,'READY resumes selection after foregrounding');
  advance(2000);await flushAudio();assert.equal(root.querySelector('.soloIntro').textContent,'BATTLE');
  assert.equal(selectionStops,3,'selection stops at READY to BATTLE');assert.equal(combatSources.size,1);
  assert.equal(bossFetches,0,'normal duel must not load boss music');assert.ok(noteStarts>0);
  assert.equal([...combatSources][0].buffer.track,TRACKS.normal.name,'normal mode uses exact track');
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
  const currentHand=()=>all(dialog,n=>n.dataset.hand==='scissors')[0];
  const selected=()=>currentHand().click();
  const finishRound=()=>{advance(280);advance(root.querySelector('.rpsDamage')?2000:270);};
  // The deadline measures elapsed foreground time; wall-clock changes cannot end the round.
  wallOffset=60*60*1000;advance(3000);assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/7/);
  document.hidden=true;for(const cb of events.get('visibilitychange')||[])cb();
  for(const cb of events.get('mushiverse:language-changed')||[])cb();
  wallOffset=-60*60*1000;advance(3000);
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/7/);
  selected();assert.equal(root.querySelector('.rpsRoundReadout'),null,'no input accepted while backgrounded');
  document.hidden=false;for(const cb of events.get('visibilitychange')||[])cb();await Promise.resolve();
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/7/);
  advance(4000);assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/3/);
  assert.ok(root.querySelector('#mvBattleV1ChoiceTimer').classList.contains('mvBattleV1TimeLow'));
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer').dataset.seconds,'3');
  assert.equal(root.querySelector('.mvBattleV1Body').dataset.clockPressure,'urgent');
  document.hidden=true;for(const cb of events.get('visibilitychange')||[])cb();
  advance(2000);assert.equal(root.querySelector('#mvBattleV1ChoiceTimer').dataset.seconds,'3');
  document.hidden=false;for(const cb of events.get('visibilitychange')||[])cb();await Promise.resolve();
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer').dataset.seconds,'3');
  assert.equal(root.querySelector('.rpsRoundReadout'),null);
  assert.equal(all(dialog,n=>n.dataset.cpuOption&&n.dataset.revealed==='true').length,0);
  const shownHp=()=>root.querySelectorAll('.rpsHp').map(n=>n.getAttribute('aria-valuenow'));
  const beforeHp=shownHp();
  const obsolete=currentHand(),beforeCues=noteStarts;selected();
  assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null,'both confirmed, no remaining wait');
  assert.equal(root.querySelector('.mvBattleV1Body').dataset.clockPressure,'idle');
  assert.equal(currentHand().disabled,true);assert.match(root.querySelector('.rpsRoundReadout').textContent,/勝ち/);
  assert.equal(noteStarts-beforeCues,3,'hand and dual reveal only; no premature hit');
  assert.deepEqual(shownHp(),beforeHp,'HP is held for the readable reveal');
  assert.equal(root.querySelector('.rpsDamage'),null,'no damage before contact');
  const settledReadout=root.querySelector('.rpsRoundReadout').textContent;
  obsolete.click();assert.equal(root.querySelector('.rpsRoundReadout').textContent,settledReadout,'duplicate click cannot settle twice');
  assert.equal(root.querySelectorAll('.mvBattleV1Panel').length,2);
  assert.equal(all(dialog,n=>n.getAttribute('data-hand-art') && n.parent?.dataset.handShown).length,2);
  assert.equal(all(dialog,n=>n.dataset.cpuOption&&n.dataset.revealed==='true').length,1);
  advance(279);assert.deepEqual(shownHp(),beforeHp);assert.equal(root.querySelector('.rpsDamage'),null);
  assert.equal(noteStarts-beforeCues,3,'nothing fires ahead of contact');
  advance(1);assert.equal(noteStarts-beforeCues,6,'contact plays the actual hit and one added impact transient once');
  assert.ok(Number(shownHp()[1])<Number(beforeHp[1]));assert.ok(root.querySelector('.rpsDamage'));assert.equal(koVoices.length,0,'ordinary contact does not announce KO');
  const damageText=root.querySelector('.rpsDamage').textContent;
  advance(1999);assert.equal(root.querySelector('.rpsDamage').textContent,damageText);assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null);
  assert.equal(noteStarts-beforeCues,6,'contact is not replayed while damage is held');
  advance(1);
  assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/10/);
  assert.equal(root.querySelectorAll('.rpsCard')[0].querySelector('img'),preloadedArt,'art survives each turn');
  // Simulate a queued timer delayed until the exact 10-second limit.
  ms+=10_000;selected();assert.equal(root.querySelector('.rpsRoundReadout'),null);
  advance(0);assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null);assert.ok(root.querySelector('.rpsRoundReadout'));
  const autoReadout=root.querySelector('.rpsRoundReadout').textContent;
  selected();assert.equal(root.querySelector('.rpsRoundReadout').textContent,autoReadout);
  finishRound();assert.match(root.querySelector('#mvBattleV1ChoiceTimer').textContent,/10/);wallOffset=0;
  for(let i=0;i<20&&!root.querySelector('.rpsResult');i++){selected();finishRound();}
  assert.match(root.querySelector('.rpsResult').textContent,/VICTORY/);
  assert.equal(koVoices.length,1);assert.match(koVoices[0].url,/mushiverse_ko_narrator_high_rise_v2\.wav$/);assert.equal(koVoices[0].playCount,1);
  root.querySelector('.rpsAudioToggle').click();assert.equal(koVoices[0].paused,true,'mute cancels narration');
  root.querySelector('.rpsAudioToggle').click();assert.equal(koVoices.length,1,'unmute in results never replays KO');
  assert.equal(combatSources.size,0,'KO stops the background music');
  assert.equal(JSON.parse(data.get(key)).coins,73);
  const progress=JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture'));assert.equal(progress.wins,1);assert.equal(progress.xp,30);assert.equal(progress.cards['甲虫'].xp,20);assert.match(root.querySelector('.soloXpResult').textContent,/30 XP/);
  assert.deepEqual(JSON.parse(data.get(key)).cards,cards);
  advance(40_000);assert.equal(JSON.parse(data.get(key)).coins,73);assert.equal(JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture')).wins,1);
  // From the actual result/selection flow, a boss battle grants only existing coins + local practice XP.
  all(dialog,n=>n.tagName==='button'&&n.textContent==='カードを選び直す')[0].click();
  all(dialog,n=>n.tagName==='button'&&n.textContent==='ボス戦')[0].click();
  root.querySelectorAll('.soloRosterRow').find(n=>n.textContent.includes('甲虫')).click();
  assert.match(root.querySelectorAll('.soloCompare')[1].textContent,/BOSS/);
  await flushAudio();assert.equal(selectionStarts,4,'result back restarts selection');
  root.querySelector('.rpsPrimary').click();assert.equal(root.querySelector('.soloIntro').textContent,'BOSS READY');
  await flushAudio();assert.equal(selectionStarts,4);assert.equal(bossStarts,0,'boss track awaits BATTLE');
  advance(2000);await flushAudio();assert.equal(selectionStops,4);assert.equal(bossStarts,1);assert.equal(bossFetches,1);assert.equal(combatSources.size,0,'boss uses only DREAD ARENA');
  document.hidden=true;for(const cb of events.get('visibilitychange')||[])cb();assert.equal(bossStops,1);
  document.hidden=false;for(const cb of events.get('visibilitychange')||[])cb();await flushAudio();assert.equal(bossStarts,2);assert.equal(combatSources.size,0);
  root.querySelector('.rpsAudioToggle').click();assert.equal(bossStops,2);
  root.querySelector('.rpsAudioToggle').click();await flushAudio();assert.equal(bossStarts,3);assert.equal(bossFetches,3);assert.equal(combatSources.size,0);
  advance(1000);
  for(let i=0;i<30&&!root.querySelector('.rpsResult');i++){selected();finishRound();}
  assert.match(root.querySelector('.rpsResult').textContent,/BOSS CLEAR/);
  assert.equal(koVoices.length,2);assert.match(koVoices[1].url,/mushiverse_boss_ko_narrator_high_rise_v2\.wav$/);assert.equal(koVoices[1].playCount,1);
  document.hidden=true;for(const cb of events.get('visibilitychange')||[])cb();assert.equal(koVoices[1].paused,true,'background cancels boss narration');
  document.hidden=false;for(const cb of events.get('visibilitychange')||[])cb();assert.equal(koVoices.length,2,'foreground result never replays KO');
  assert.equal(bossStops,3,'KO stops the boss loop');assert.equal(bossFetches,3,'no repeated loads on hand choices');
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
  root.querySelector('.rpsPrimary').click();await flushAudio();advance(3000);await flushAudio();
  assert.equal(selectionStops,5,'story selection loop stops at BATTLE');
  assert.equal(combatSources.size,1,'normal story encounter restores normal music');assert.equal(bossStarts,3);
  for(let i=0;i<30&&!root.querySelector('.rpsResult');i++){selected();finishRound();}
  assert.match(root.querySelector('.rpsResult').textContent,/1階クリア/);assert.equal(koVoices.length,3);assert.match(koVoices[2].url,/mushiverse_ko_narrator_high_rise_v2\.wav$/);
  const afterStory=JSON.parse(data.get(key));assert.equal(afterStory.coins,81);assert.deepEqual(afterStory.cards,cards);
  assert.deepEqual(afterStory.storyProgress.cleared,['forest-01']);
  const storyGrowth=JSON.parse(data.get('mushiverse-solo-growth-v1:user:fixture'));
  assert.equal(storyGrowth.xp,115);
  assert.ok(all(dialog,n=>n.tagName==='button'&&n.textContent==='次の階層へ').length);
  advance(40_000);assert.equal(JSON.parse(data.get(key)).coins,81);
  all(dialog,n=>n.tagName==='button'&&n.textContent==='次の階層へ')[0].click();
  assert.match(root.querySelector('.soloStoryInfo').textContent,/2\/100/);assert.equal(koVoices[2].paused,true,'next battle selection cancels prior KO voice');
  await flushAudio();assert.equal(selectionStarts,6,'next floor preparation uses selection');
  window.user={id:'other'};for(const cb of events.get('mushiverse:profile-account')||[])cb();assert.equal(dialog.open,false);assert.equal(combatSources.size,0,'account switch closes and stops the battle');assert.equal(selectionStops,6,'account switch stops preparation');
 }finally{
  for(const k of ['window','document','localStorage','setTimeout','clearTimeout','setInterval','clearInterval','fetch','Audio']){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}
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
 let ms=1000,seq=0;const jobs=new Map();
 const advance=duration=>{const end=ms+duration;while(true){const next=[...jobs].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!next)break;jobs.delete(next[0]);ms=next[1].time;next[1].fn();}ms=end;};
 try{
  Object.assign(globalThis,{window,document,localStorage});
  await import('../js/battle-v1-preview.mjs?cpu-hand-special-ui-test');
  globalThis.setTimeout=(fn,delay)=>{const id=++seq;jobs.set(id,{fn,time:ms+Number(delay)});return id;};globalThis.clearTimeout=id=>jobs.delete(id);Date.now=()=>ms;globalThis.performance={now:()=>ms};Math.random=()=>.99;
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
   assert.equal(pickedCPU().length,0,'CPU hand hidden before player confirms');
   hand('paper').click();assert.equal(pickedCPU().length,1);assert.equal(pickedCPU()[0].dataset.cpuOption,'paper');
   assert.equal(root.querySelector('#mvBattleV1ChoiceTimer'),null);advance(550);
  }
  assert.equal(playerSkill().dataset.ready,'true');assert.equal(playerSkill().disabled,false);assert.equal(cpuSkill().dataset.ready,'true');assert.equal(pickedCPU().length,0);
  hand('rock').click();
  assert.equal(cpuSkill().dataset.fired,'true');assert.equal(pickedCPU()[0].dataset.special,'true');assert.equal(pickedCPU()[0].dataset.cpuOption,'paper');advance(2280);
  assert.equal(cpuSkill().dataset.ready,'false');assert.equal(pickedCPU().length,0);
  playerSkill().click();assert.equal(playerSkill().getAttribute('aria-pressed'),'true');hand('scissors').click();
  assert.equal(pickedCPU().length,1);
  assert.equal(playerSkill().dataset.fired,'true');assert.equal(hand('scissors').dataset.special,'true');
 }finally{
  for(const k of ['window','document','localStorage','setTimeout','clearTimeout']){if(originals[k]===undefined)delete globalThis[k];else globalThis[k]=originals[k];}Date.now=originals.now;globalThis.performance=originals.performance;Math.random=originals.random;
 }
});
