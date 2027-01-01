import {HANDS} from './battle-modes-engine.mjs';
import {authorizedDeveloperReplay} from './developer-tutorial-replay.mjs';
import {chooseCpuHand} from './battle-modes-adapter.mjs';
import {battleCopy} from './battle-rps-copy.js';
import {animateArcadeBeat,arcadeBeatTiming,quietMotion} from './battle-motion.js';
import {battleHaptic,stopBattleHaptics} from './battle-haptics.mjs';
import {playKoNarration,stopKoNarration,isKoNarrationPlaying} from './battle-ko-narration.mjs';
import {battleSfx,battleCardSfx,battleCountdownSfx,battleWindupSfx,battleContactSfx,cancelBattleTension,stopBattleSfx,startBattleMusic,stopBattleMusic,battleAudioEnabled,setBattleAudioEnabled,battleMusicEnabled,battleEffectsEnabled,stopBattleEffects} from './battle-sfx.mjs';
import {SERAPH,SOLO_TURN_MS,READY_MS,BATTLE_MS,isAssist,soloCardStats,soloProfile,soloMove,chooseSoloOpponent,createSoloBattle,lockSoloHand,resolveSoloRound,soloNormalMatchup,createGuidedTutorialBattle,guidedTutorialStep,guidedTutorialAttempt,resolveGuidedTutorialRound} from './solo-battle.mjs';
import {readSoloProgress,awardSoloProgress,practiceLevel,xpToNext,playerBattleProgress} from './solo-progress.mjs';
import {newTutorial,tutorialAction,tutorialSeen,markTutorialSeen} from './solo-tutorial.mjs';
import {STORY_STAGES,storyStageById,storyStageStatus,storyOpponent,storyRewardPreview,readStoryProgress,settleStoryVictory} from './story-mode.mjs';

import {battleHandArt,battleSoundArt} from './battle-hand-art.js';
const text=(ja,en,lang)=>lang==='ja'?ja:en;
const walletKey=()=> 'mushiverse-v77-game:'+(window.user?.id?'user:'+window.user.id:'guest');
const growthKey=()=> 'mushiverse-solo-growth-v1:'+(window.user?.id?'user:'+window.user.id:'guest');
window.mushiversePlayerBattleProgress=()=>{try{return playerBattleProgress(window.localStorage,window.user?.id??null);}catch{return null;}};
function saveWinReward(key){
 if(key!==walletKey())return false;
 try{
  const saved=JSON.parse(localStorage.getItem(key)??'{}');
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return false;
  const balance=Number(saved.coins??0);
  if(!Number.isSafeInteger(balance)||balance<0||balance>Number.MAX_SAFE_INTEGER-3)return false;
  localStorage.setItem(key,JSON.stringify({...saved,coins:balance+3}));
 }catch{return false;}
 document.dispatchEvent(new Event('mushiverse:local-battle-coins'));
 document.dispatchEvent(new Event('mushiverse:coin-reward'));
 return true;
}
function make(tag,value,cls){
 const node=document.createElement(tag);
 if(value!==undefined)node.textContent=value;
 if(cls)node.className=cls;
 return node;
}
// Cosmetic battle-only finish. Rarity powers and card ownership are never read or changed here.
const displayRarity=card=>globalThis.window?.mushiverseCardDisplayRarity?.(card)??card?.rarity??'N';
const RARITY_SPARKLES=Object.freeze({N:0,R:2,SR:4,SSR:6,LR:8});
function decorateRarity(frame,rarity){
 const tier=Object.prototype.hasOwnProperty.call(RARITY_SPARKLES,rarity)?rarity:'N';
 frame.dataset.rarityFinish=tier;
 const fx=make('span',undefined,'soloRarityFX');fx.setAttribute('aria-hidden','true');
 for(let n=0;n<RARITY_SPARKLES[tier];n++){
  const star=make('i',undefined,'soloRaritySpark');fx.append(star);
 }
 const badge=make('span',tier,'soloRarityBadge');
 // The existing match HUD and preparation text announce rarity; avoid duplicates.
 badge.setAttribute('aria-hidden','true');
 frame.append(fx,badge);
}
function button(value,click,cls){
 const node=make('button',value,cls);node.type='button';
 node.addEventListener('click',()=>{if(node.isConnected&&!node.disabled)click();});return node;
}
function usable(card){return card&&typeof card.name==='string'&&card.name.length<=120&&Array.isArray(card.stats)&&card.stats.length===3&&card.stats.every(Number.isFinite)&&!isAssist(card);}
function validCards(cards){return [...new Map((Array.isArray(cards)?cards:[]).filter(usable).map(c=>[c.name,c])).values()].slice(0,500)}
export function mountBattleV1Preview(){
 if(window.mushiverseOpenBattlePreview||!document.querySelector('#mvBattleNav,#mvDuelOpen'))return;
 const dialog=make('dialog',undefined,'mvBattleV1Dialog');
 const body=make('div',undefined,'mvBattleV1Body');
 const prepNav=make('nav',undefined,'soloPrepNav');prepNav.hidden=true;dialog.append(body,prepNav);document.body.append(dialog);
 const duelArtCache=new Map();
 let config={},roster=[],opponents=[],selected=null,opponent=null,game=null,assist=false,phase='prep';
 let assistStatus='idle',assistLookup=null;
 let koAnnounced=false,timer=null,resultAudioTimer=null,victoryVoiceTimer=null,deadline=0,remaining=0,lastTickSeconds=null,impact=null,impactStep=null,impactTiming=null,impactBefore=null,hand=null,cpuHand=null,pendingSkill=false,difficulty=1,played=false,reward=null;
 let storyStage=null,storyAward=null,storyBattleId=null,storySerial=0,openingMatchup=null;
 let introAudio=false,proofPending=null;
 let originScreen=null,audio=false,accountKey=null,search='',sort='power',rosterPage=0,demo=false,notice='',boss=false,progress=null,progressAward=null,progressFailed=false,manualTurns=0,tutorial=null,tutorialOwner=null;
 const lang=()=>config.locale?.()||document.documentElement.lang||'ja';
 const words=()=>battleCopy[lang()]||battleCopy.en;
 const tr=(ja,en)=>text(ja,en,lang());
 const matchupLabel=estimate=>estimate.advantage==='favorable'?tr('有利','Favorable'):estimate.advantage==='unfavorable'?tr('不利','Unfavorable'):tr('互角','Even');
 const titleFor=t=>t==='boss'?tr('ボス撃破','Boss slayer'):t==='streak3'?tr('3連勝','3-win streak'):tr('5連勝','5-win streak');
 const valid=()=>dialog.open&&accountKey===walletKey()&&(!config.developerReplay||authorizedDeveloperReplay(config.developerReplay,window.user?.id));
 const stopClock=()=>{clearTimeout(timer);timer=null;deadline=0;};
 // Use elapsed monotonic time: manual/NTP clock adjustments must not alter a turn.
 const now=()=>globalThis.performance.now();
 function stopAudio(suspend=true,keepSelection=false){clearTimeout(victoryVoiceTimer);victoryVoiceTimer=null;window.mushiverseKuromuVoice?.stop('battle');stopKoNarration();stopBattleSfx({suspend,keepSelection});}
 // The first-card intro borrows the archived, owner-approved IRON VAULT
 // dark EDM asset. The READY explanation uses DARK METAL × EDM, then
 // the normal/crisis/result battle lifecycle switches tracks and effects.
 const startIntroAudio=()=>{if(introAudio&&!dialog.open&&!document.hidden&&battleMusicEnabled())startBattleMusic(undefined,{intro:true,retryPending:true});};
 document.addEventListener('mushiverse:tutorial-audio-open',()=>{introAudio=true;startIntroAudio();});
 document.addEventListener('mushiverse:tutorial-audio-close',()=>{introAudio=false;if(!dialog.open)stopAudio();});
 document.addEventListener('pointerdown',event=>{if(event.isTrusted)startIntroAudio();},{capture:true,passive:true});
 // One battle music engine (native iOS or browser WebAudio) owns all
 // modes. First tap starts selection; READY→BATTLE switches once.
 function startCurrentMusic(retryPending=false){
  if(!audio||!valid()||document.hidden||phase==='result')return;
  if(!game||phase==='ready')startBattleMusic(undefined,{selection:true,retryPending});
  else {
    // A round settles before the reveal animation. Use HP actually visible
    // on screen until contact, so crisis music never reveals a hidden result.
    const before=phase==='impact'&&impactStep!=='contact'?impactBefore:null;
    const fighters=before?[before.player,before.cpu]:[game.player[0],game.cpu[0]];
    if(!before&&game.winner){stopBattleMusic();return;}
    const crisis=fighters.some(card=>card.hp>0&&card.hp/card.maxHp<=.30);
    startBattleMusic(undefined,{boss:game.boss===true,crisis,retryPending});
  }
 }
 function cleanup(suspendAudio=true,keepSelection=false){proofPending=null;stopClock();stopBattleHaptics();clearTimeout(resultAudioTimer);resultAudioTimer=null;stopAudio(suspendAudio,keepSelection);game=null;koAnnounced=false;phase='prep';impact=null;impactStep=null;impactTiming=null;impactBefore=null;hand=null;cpuHand=null;pendingSkill=false;remaining=0;}
 dialog.addEventListener('close',()=>{if(!dialog.open){cleanup();originScreen=null;duelArtCache.clear();document.dispatchEvent(new Event('mushiverse:battle-audio-close'));}});
 function closeForRoute(){if(dialog.open){cleanup();dialog.close();}}
 window.mushiverseCloseDeveloperTutorialBattle=ticket=>{if(ticket&&config.developerReplay===ticket)closeForRoute();};
 document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open&&!valid())closeForRoute();});
 document.addEventListener('mushiverse:home-opened',closeForRoute);
 document.addEventListener('mushiverse:gacha-audio-start',closeForRoute);
 document.addEventListener('click',event=>{if(dialog.open&&event.target?.closest?.('nav.nav button[data-tab]'))closeForRoute();},{capture:true});
 if(typeof MutationObserver==='function')new MutationObserver(()=>{if(dialog.open&&document.body?.dataset?.screen!==originScreen)closeForRoute();}).observe(document.body,{attributes:true,attributeFilter:['data-screen']});
 window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close();cleanup();});
 document.addEventListener('visibilitychange',()=>{
  if(!dialog.open){if(introAudio){if(document.hidden)stopAudio();else startIntroAudio();}return;}
  if(document.hidden){if(deadline)remaining=Math.max(0,deadline-now());stopClock();stopAudio();stopBattleHaptics();}
  else if(valid()){startCurrentMusic();render();beginClock();}
 });
 window.addEventListener('focus',()=>{if(valid())startCurrentMusic(true);else startIntroAudio();});
 document.addEventListener('mushiverse:global-sound-settings',()=>{
  if(!battleMusicEnabled())stopBattleMusic();
  if(!battleEffectsEnabled()){stopKoNarration();stopBattleEffects();}
  if(valid()){audio=config.music!==false&&battleAudioEnabled();startCurrentMusic(true);render();}
  else startIntroAudio();
 });
 document.addEventListener('mushiverse:language-changed',()=>{if(valid())render();});
 function enter(next,ms){stopClock();phase=next;remaining=ms;lastTickSeconds=null;render();beginClock();}
 // Visual pressure never changes the deadline, selected hand or combat rules.
 function paintChoiceClock(clock,ms){
  const seconds=Math.max(0,Math.ceil(ms/1000));
  const urgent=seconds<=3;
  const digit=clock.querySelector('.soloClockNumber');if(digit)digit.textContent=String(seconds);
  clock.dataset.seconds=String(seconds);
  clock.classList.toggle('mvBattleV1TimeLow',urgent);
  clock.setAttribute('aria-label',words().seconds.replace('{n}',seconds));
  clock.style.setProperty?.('--clock-fraction',String(Math.max(0,Math.min(1,ms/SOLO_TURN_MS))));
  body.dataset.clockPressure=urgent?'urgent':'normal';
 }
 function makeChoiceClock(w,ms){
  const clock=make('span',undefined,'mvBattleV1ChoiceTimer soloRoundTimer');
  clock.id='mvBattleV1ChoiceTimer';clock.setAttribute('role','timer');
  const [before='',after='']=w.seconds.split('{n}');
  const label=make('span',before,'soloClockLabel'),digit=make('strong',undefined,'soloClockNumber'),unit=make('span',after,'soloClockUnit');
  const track=make('i',undefined,'soloClockTrack');track.setAttribute('aria-hidden','true');
  clock.append(label,digit,unit,track);paintChoiceClock(clock,ms);return clock;
 }
 function updateClock(){
  timer=null;
  if(!valid()||!game){stopClock();return;}
  if(document.hidden){if(deadline)remaining=Math.max(0,deadline-now());stopClock();return;}
  const ms=Math.max(0,deadline-now());
  if(ms===0){
   if(phase==='play'&&lastTickSeconds!==0){lastTickSeconds=0;try{if(audio)battleCountdownSfx(0);}catch{}}
   advance();return;
  }
  // Keep the countdown alive even if optional rendering or audio fails.
  timer=setTimeout(updateClock,Math.min(ms,(ms%1000)||1000));
  const seconds=Math.ceil(ms/1000);
  try{
   const el=body.querySelector('#mvBattleV1ChoiceTimer');
   if(el)paintChoiceClock(el,ms);
   if(phase==='play'){if(audio&&lastTickSeconds!==null&&seconds<lastTickSeconds)battleCountdownSfx(seconds);lastTickSeconds=seconds;}
  }catch{}
 }
 function beginClock(){
  if(!valid()||document.hidden||!game||proofPending||!['ready','battle','play','impact'].includes(phase))return;
  if(!deadline){
   // CPU commits independently before the player's current choice.
   if(phase==='play'&&!cpuHand)cpuHand=guidedTutorialStep(game)?.cpuHand??chooseCpuHand(game,Math.random,difficulty);
   deadline=now()+remaining;
  }
  if(phase==='play'&&hand&&cpuHand){advance();return;}
  if(timer===null)updateClock();
 }
 // Settlement is synchronous on both commitments; this timeline delays only
 // the visible HP/gauge change and contact effects, never the combat result.
 function startImpactStep(step){
  if(!valid()||document.hidden||!impact||!impactTiming)return;
  impactStep=step;
  if(step==='lunge'&&audio){try{battleWindupSfx(impact.skillUsed);}catch{}}
  if(step==='contact'&&impact.outcome!==0){
   // Align the approved track switch/stop with the visible damage and KO.
   if(impact.knockout&&game.winner)stopBattleMusic();
   else startCurrentMusic();
   const attacker=impact.outcome===1?game.player[0]:game.cpu[0];
   try{battleHaptic(impact.skillUsed||impact.knockout?'heavy':'medium');}catch{}
   if(audio)try{
    battleContactSfx(impact.skillUsed?'special':impact.outcome===1?'hit-dealt':'hit-received',attacker.rarity);
    if(impact.knockout)battleSfx('ko',.14);
   }catch{}
   // The rules have already settled. Announce only the final visible KO,
   // once per match, never a reveal-only animation or an ordinary hit.
   if(impact.knockout&&game.winner&&!koAnnounced){
    window.mushiverseKuromuVoice?.stop('battle');
    koAnnounced=true;playKoNarration({boss:game.boss===true,enabled:audio});
   }else if(impact.skillUsed&&impact.outcome===1&&audio&&battleEffectsEnabled()){
    window.mushiverseKuromuVoice?.play('special','battle');
   }
  }
  enter('impact',impactTiming[step]);
 }
 function advance(){
  stopClock();
  if(!valid()||document.hidden)return;
  if(phase==='ready'){if(audio){startBattleMusic(undefined,{boss:game.boss===true});battleSfx('select');if(battleEffectsEnabled())window.mushiverseKuromuVoice?.play('battle_start','battle');}enter('battle',BATTLE_MS);return;}
  if(phase==='battle'){enter('play',SOLO_TURN_MS);return;}
  if(phase==='play'){resolve();return;}
  if(phase==='impact'){
   if(impactStep==='reveal'){startImpactStep(impactTiming.lunge?'lunge':'contact');return;}
   if(impactStep==='lunge'){startImpactStep('contact');return;}
   impact=null;impactStep=null;impactTiming=null;impactBefore=null;
   if(game.winner){
    phase='result';stopBattleMusic();if(audio)try{battleSfx(game.winner==='player'?'win':'loss');}catch{}
    render();resultAudioTimer=setTimeout(()=>{resultAudioTimer=null;if(phase==='result')stopBattleSfx();},1100);
    if(game.winner==='player'&&audio&&battleEffectsEnabled()){
     // Wait for the retained KO narration instead of dropping victory when it
     // is still playing; never carry a delayed voice into another match.
     const winGame=game,endBy=now()+6500;
     const speak=()=>{
      victoryVoiceTimer=null;
      if(!valid()||document.hidden||phase!=='result'||game!==winGame||!audio||!battleEffectsEnabled())return;
      if(isKoNarrationPlaying()){if(now()<endBy)victoryVoiceTimer=setTimeout(speak,250);return;}
      window.mushiverseKuromuVoice?.play('victory','battle',{guard:()=>valid()&&phase==='result'&&game===winGame&&!isKoNarrationPlaying()});
     };
     victoryVoiceTimer=setTimeout(speak,2400);
    }
   }else enter('play',SOLO_TURN_MS);
  }
 }
 function chooseOpponent(card){return storyStage?storyOpponent(storyStage,opponents):chooseSoloOpponent(card,opponents,{boss,difficulty});}
 function storyAvailable(){return !storyStage||['available','cleared'].includes(storyStageStatus(storyStage,readStoryProgress(localStorage,accountKey),readSoloProgress(localStorage,growthKey()).xp));}
 function selectCard(card){if(!valid())return;startCurrentMusic(true);selected=card;opponent=chooseOpponent(card);notice='';render();dialog.scrollTop=0;body.querySelector('.soloStepTitle')?.focus();}
 function start(){
  if(!valid()||!selected||!opponent||game&&phase!=='result')return;
  if(storyStage&&!storyAvailable()){notice=tr('この階層はまだ挑戦できません。','This stage is still locked.');cleanup(false,true);startCurrentMusic();render();return;}
  if((!demo||config.firstPartner)&&config.stillOwned&&!config.stillOwned(selected.name)){
   const removed=selected.name;cleanup(false,true);startCurrentMusic();roster=roster.filter(c=>c.name!==removed);selected=null;opponent=null;
   notice=tr('所持情報が変わりました。別のカードを選んでね。','Ownership changed. Choose another card.');render();return;
  }
  if(assist&&config.canAssist&&!config.canAssist()){assist=false;config={...config,assistOwned:false};}
  cleanup(false,true); // Keep the selection loop and unlocked context through READY.
  window.mushiverseKuromuVoice?.primeBattle?.();
  game=config.firstPartner||config.developerReplay?createGuidedTutorialBattle(selected,opponent):createSoloBattle(selected,opponent,{assist:assist&&config.assistOwned===true,boss});openingMatchup=game.guidedTutorial?null:soloNormalMatchup(selected,opponent,{assist:game.assist,boss});guidedFeedback='';guidedAttempt=null;
  played=false;manualTurns=0;reward=null;progressAward=null;progressFailed=false;storyAward=null;
  storyBattleId=storyStage?(globalThis.crypto?.randomUUID?.()||'story-'+Date.now()+'-'+(++storySerial)+'-'+Math.random().toString(36).slice(2)):null;
  if(audio){startBattleMusic(undefined,{selection:true,retryPending:true});battleSfx('select');battleCardSfx('card-appear',game.assist?'LR':game.player[0].rarity,.12);}
  enter('ready',READY_MS);dialog.scrollTop=0;
 }
 function back(){cleanup(false,true);selected=null;opponent=null;demo=false;startCurrentMusic(true);render();dialog.scrollTop=0;body.querySelector('.soloStepTitle')?.focus();}
 function openTutorial(){if(!valid()||game)return;tutorial=newTutorial();phase='tutorial';startCurrentMusic(true);render();}
 function closeTutorial(){
  if(!valid())return;
  if(!config.tutorialReplay&&!config.developerReplay)markTutorialSeen(localStorage,tutorialOwner);
  tutorial=null;phase='prep';startCurrentMusic(true);render();
 }
 function tutorialScreen(w){
  const state=tutorial||newTutorial(),step=['choose','hand','skill','finish'].indexOf(state.step);
  const pane=make('section',undefined,'soloTutorial');
  pane.setAttribute('aria-label',tr('バトルのあそびかた','How to battle'));
  const progress=make('div',undefined,'soloTutorialProgress');
  progress.append(make('strong',tr('はじめてのバトル','First battle')),make('span',String(step+1)+' / 4'));pane.append(progress);
  const samples=opponents.filter(c=>c.rarity==='N'||c.rarity==='R').slice(0,2);
  if(!samples.length)samples.push(...opponents.slice(0,2));
  const sample=samples[state.sample]??samples[0];
  const act=(action,value)=>{if(!valid())return;tutorial=tutorialAction(state,action,value);render();};
  if(state.step==='choose'){
   pane.append(make('h3',tr('① むしを1ぴき えらぼう！','1. Choose one insect!')),make('p',tr('カードには 名前・つよさ・HP・とくいなわざ があるよ。','Cards show name, power, HP and their special move.')));
   const choices=make('div',undefined,'soloTutorialCards');
   samples.forEach((card,index)=>{
     const info=soloCardStats(card),pick=button(undefined,()=>act('choose',index),'soloTutorialChoice');
     pick.dataset.tutorialSample=String(index);const art=window.mushiverseCardArt?.(card.name,card.rarity);if(art)pick.append(art);
     pick.append(make('strong',card.name),make('b',tr('つよさ','Power')+' '+info.power));choices.append(pick);
   });
   pane.append(choices);
  }else if(state.step==='hand'){
   pane.append(make('h3',tr('② グーに かつ手は？','2. Which hand beats rock?')),make('p',tr('あいては グー を出したよ。勝つ手を押してみよう！','Your opponent chose rock. Tap the winning hand!')));
   const face=make('div',undefined,'soloTutorialFoe');face.append(make('span',tr('あいて','Opponent')),battleHandArt('rock'),make('strong',w.rock));pane.append(face);
   const buttons=make('div',undefined,'mvBattleV1Hands');
   for(const hand of HANDS){const pick=button(w[hand],()=>act('hand',hand));pick.prepend(battleHandArt(hand));pick.dataset.tutorialHand=hand;buttons.append(pick);}
   pane.append(buttons);
   if(state.feedback){const note=make('p',state.feedback==='tie'?tr('あいこ！もう一度えらぼう。','A tie! Try again.'):tr('おしい！パーはグーに勝つよ。','Try again! Paper beats rock.'),'soloTutorialFeedback');note.setAttribute('role','status');pane.append(note);}
   pane.append(make('small',tr('グー → チョキ → パー → グー に勝つよ。','Rock beats scissors, scissors beats paper, paper beats rock.')));
  }else if(state.step==='skill'){
   pane.append(make('h3',tr('③ 勝ったら こうげき！','3. A winning hand attacks!')),make('p',tr('せいかい！相手のHPがへったよ。ゲージが100%になると必殺技をつかえるよ。','Correct! The opponent lost HP. A full gauge unlocks your special move.')));
   const hp=make('div',undefined,'rpsHp');const fill=make('span');fill.style.transform='scaleX(0.8)';hp.append(fill);hp.setAttribute('role','meter');hp.setAttribute('aria-label','HP 80 / 100');hp.setAttribute('aria-valuemin','0');hp.setAttribute('aria-valuemax','100');hp.setAttribute('aria-valuenow','80');pane.append(hp,make('strong','HP 100 → 80','soloPower'));
   const skill=button('⚡ '+tr('必殺技をためす','Try a special'),()=>act('skill'),'rpsSkill soloTutorialSpecial');skill.dataset.tutorialSkill='true';pane.append(skill);
  }else{
   pane.append(make('h3',tr('④ れんしゅうクリア！','4. Lesson complete!')),make('p',tr('必殺技がきまった！相手のHPを0にしたら勝利。','Special move landed! Reduce the opponent’s HP to zero to win.')),make('strong','HP 80 → 50','soloPower'),make('p',tr('本番は10秒のあいだにグー・チョキ・パーをえらぼう。勝ったり負けたりすると経験値がたまるよ。','In a real duel, choose rock, scissors or paper within 10 seconds. Battles earn practice XP.')));
   const done=button(tr('カードをえらぶ','Choose my card'),closeTutorial,'rpsPrimary');done.dataset.tutorialDone='true';pane.append(done);
  }
  if(sample&&state.step!=='choose')pane.append(make('small',tr('れんしゅうカード：','Practice card: ')+sample.name));
  pane.append(make('small',tr('この練習だけではコイン・カード・経験値は変わらないよ。','This tutorial never changes coins, cards or XP.')));
  const skip=button(tr('スキップして対戦へ','Skip to battle'),closeTutorial,'soloTutorialSkip');skip.dataset.tutorialSkip='true';
  pane.append(skip);body.append(pane);
 }
 // Preserve decoded artwork across preparation, countdown, impacts and
 // repeated rounds. The shared art loader normally shows a temporary SVG
 // while decoding; rebuilding it every turn would flash the lower-quality art.
 function duelArt(card,side){
  const name=card.id??card.name,rarity=displayRarity(card);
  const cached=duelArtCache.get(side);
  if(cached?.name===name&&cached.rarity===rarity)return cached.art;
  const art=window.mushiverseCardArt?.(name,rarity,true,card.edition);
  if(art)duelArtCache.set(side,{name,rarity,art});
  return art;
 }
 function previewCard(card,label,w,boost=false){
  const box=make('section',undefined,'soloCompare');
  box.dataset.side=label===w.you?'player':'cpu';
  box.append(make('strong',label,'soloCompareTitle'));
  if(!card){box.append(make('span',tr('カードを選ぶ','Choose a card')));return box;}
  const stats=soloCardStats(card),move=soloMove(card),profile=soloProfile(card);
  box.append(make('strong',card.name,'soloName'),make('span',displayRarity(card)+' · Lv.'+stats.level+' · '+(lang()==='ja'?profile.ja:profile.en)));
  const art=duelArt(card,box.dataset.side);if(art){const frame=make('div',undefined,'soloCompareCardFrame');frame.append(art);decorateRarity(frame,displayRarity(card));box.append(frame);}
  box.append(make('b',tr('つよさ','Power')+' '+stats.power,'soloPower'));
  const values=make('div',undefined,'soloCompareValues');
  for(const [key,value] of [['HP',stats.hp],[tr('攻撃','Attack'),stats.attack*(boost?2:1)],[tr('防御','Defense'),stats.defense*(boost?3:1)]]){
   const row=make('span');row.append(make('span',key),make('b',String(value)));values.append(row);
  }
  box.append(values,make('small',tr('必殺技','Special')+'：'+(lang()==='ja'?move.name:move.en),'soloMove'),make('small',(lang()==='ja'?move.effect.ja+' · '+move.effect.jaDetail:move.effect.en+' · '+move.effect.enDetail),'soloEffect'));
  return box;
 }
 function refreshAssistProof(){
   if(!valid()||game||config.firstPartner||config.developerReplay||config.assistOwned===true||
      typeof config.resolveAssist!=='function'||assistStatus==='pending')return;
   const token={config};assistLookup=token;assistStatus='pending';
   if(phase==='prep'&&selected)render();
   Promise.resolve().then(()=>token.config.resolveAssist()).then(done,()=>done('unknown'));
   function done(verdict){
    if(assistLookup!==token||config!==token.config||!valid())return;
    assistLookup=null;
    const owned=verdict==='owned'&&config.canAssist?.()===true;
    assistStatus=owned?'owned':verdict==='not-owned'?'not-owned':'unknown';
    if(owned)config={...config,assistOwned:true};
    // A match already underway never changes its engine's fixed assist value.
    if(!game&&phase==='prep'&&selected)render();
   }
  }
  function prepare(w){
  const comparing=!!selected;
  const heading=make('section',undefined,'soloStep');
  heading.append(make('span',comparing?'2 / 3':'1 / 3','soloStepCount'));
  const title=make('h3',comparing?tr('対戦相手を確認しよう','Check your opponent'):tr('戦う虫を1匹えらぼう','Choose one insect'),'soloStepTitle');
  title.tabIndex=-1;heading.append(title);body.append(heading);
  const xp=progress?.xp??0,level=practiceLevel(xp);
  if(storyStage){
    const stageInfo=make('section',undefined,'soloProgress soloStoryInfo');
    const preview=storyRewardPreview(storyStage,readStoryProgress(localStorage,accountKey));
    stageInfo.append(make('strong',tr('ストーリー ','Story ')+storyStage.number+'/100 · '+storyStage.title+(storyStage.boss?' 👑':'')),
      make('small',tr('勝利報酬：','Win reward: ')+preview.coins+tr(' ムシコイン（端末保存分）',' device MUSHI COIN')+' + '+preview.xp+' XP'));
    body.append(stageInfo);
  }else if(!comparing){
    const modes=make('div',undefined,'rpsChoices soloModeTabs');
    for(const [value,label] of [[false,tr('通常バトル','Normal battle')],[true,tr('ボス戦','Boss battle')]]){
      const choice=button(label,()=>{boss=value;startCurrentMusic(true);render();});
      choice.setAttribute('aria-pressed',String(boss===value));modes.append(choice);
    }
    body.append(modes);
  }
  if(notice){const msg=make('p',notice,'soloNotice');msg.setAttribute('role','status');body.append(msg);}
  if(comparing){
   const comparison=make('div',undefined,'soloComparison');
   comparison.append(previewCard(selected,w.you,w,assist),previewCard(opponent,boss?'BOSS':tr('あいて','Opponent'),w));
   body.append(comparison);
   if(opponent){
    const estimate=soloNormalMatchup(selected,opponent,{assist:assist&&config.assistOwned===true,boss});
    const matchup=make('section',undefined,'soloMatchup');
    matchup.dataset.advantage=estimate.advantage;
    const label=matchupLabel(estimate);
    matchup.append(make('strong',tr('相性：','Matchup: ')+label),make('span',tr('通常攻撃で倒すまでの目安：自分 ','Normal hits to KO: You ')+estimate.playerHits+tr('回 / 相手 ',' / CPU ')+estimate.enemyHits+tr('回',' hits')),make('small',tr('じゃんけんと必殺技で逆転できるよ。','Hands and specials can change the result.')));
    body.append(matchup);
   }
   if(config.assistOwned===true){
    const label=make('label',undefined,'soloAssist');const toggle=make('input');toggle.type='checkbox';toggle.checked=assist;
    toggle.addEventListener('change',()=>{assist=toggle.checked;render();});label.append(toggle,make('span','LR アルバセラフ · '+tr('攻撃×2・防御×3（助っ人）','Attack ×2 · Defense ×3 (assist)')));body.append(label);
   }else if(assistStatus==='pending'){
    const status=make('p',tr('アルバセラフの所持情報を確認中…','Checking Alba Seraph ownership…'),'soloNotice');status.setAttribute('role','status');body.append(status);
   }else if(assistStatus==='unknown'){
    body.append(button(tr('アルバセラフの所持情報を再確認','Recheck Alba Seraph ownership'),refreshAssistProof,'soloAssistRetry'));
   }
   if(!opponent)body.append(make('p',tr('対戦相手を選べませんでした。カードを選び直してね。','No opponent available. Choose another card.'),'soloNotice'));
   const ready=button(tr('③ バトル開始','3. Start battle'),start,'rpsPrimary');ready.disabled=!opponent||!storyAvailable();body.append(ready);
   body.append(button(tr('← カードをえらび直す','← Choose another card'),back,'soloBack'));
   return;
  }
  if(!roster.length){
   body.append(make('p',storyStage?tr('カードを集めてから挑戦しよう。','Collect an insect card to challenge this stage.'):tr('カードがなくても、お試し対戦で遊べるよ（報酬なし）。','No owned fighters. Try a practice match without rewards.'),'soloNotice'));
   if(!storyStage){
    const sample=opponents.find(c=>c.rarity==='N')||opponents[0];
    const tryButton=button(tr('お試し昆虫を選ぶ','Choose practice insect'),()=>{demo=true;selectCard({...sample,loan:true});},'rpsPrimary');
    tryButton.disabled=!sample;body.append(tryButton);
   }
  }else{
   const filters=make('div',undefined,'soloFilters');
   const input=make('input');input.type='search';input.placeholder=tr('名前で検索','Search name');input.setAttribute('aria-label',input.placeholder);input.value=search;
   const order=make('select');order.setAttribute('aria-label',tr('並び順','Sort'));
   for(const [v,label] of [['power',tr('つよさ順','Power')],['name',tr('名前順','Name')],['copies',tr('枚数順','Copies')]]){const opt=make('option',label);opt.value=v;order.append(opt);}
   order.value=sort;
   const list=make('div',undefined,'soloRoster');list.setAttribute('role','group');list.setAttribute('aria-label',tr('所持カードを選ぶ','Choose an owned card'));
   const pages=make('div',undefined,'soloRosterPages');pages.setAttribute('role','group');pages.setAttribute('aria-label',tr('カードのページ','Card pages'));
   const repaint=()=>paintRoster(list,pages);
   input.addEventListener('input',()=>{search=input.value;rosterPage=0;repaint();});
   order.addEventListener('change',()=>{sort=order.value;rosterPage=0;repaint();});
   filters.append(input,order);body.append(filters,list,pages);repaint();
  }
  const record=make('details',undefined,'soloCompactRecord');
  const summary=make('summary',tr('バトルLv.','Battle Lv.')+level+' · '+xp+' XP');record.append(summary,
    make('small',tr('連勝','Streak')+' '+(progress?.streak??0)+' · '+tr('最高','Best')+' '+(progress?.bestStreak??0)+' · '+tr('ボス勝利','Boss wins')+' '+(progress?.bossWins??0)),
    make('small',xpToNext(xp)?tr('次のLvまで ','Next Lv in ')+xpToNext(xp)+' XP':tr('最大レベル','Max level')));
  if(progress?.titles?.length)record.append(make('small',tr('称号：','Titles: ')+progress.titles.map(titleFor).join(' · ')));
  body.append(record,button(tr('？ あそびかた','？ How to play'),openTutorial,'soloTutorialReplay'));
 }
 function paintRoster(list,pages){
  const q=search.normalize('NFKC').toLowerCase().trim();
  const filtered=roster.filter(c=>c.name.normalize('NFKC').toLowerCase().includes(q));
  filtered.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'ja'):sort==='copies'?(b.copies||1)-(a.copies||1):soloCardStats(b).power-soloCardStats(a).power||a.name.localeCompare(b.name,'ja'));
  const pageSize=12,pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
  rosterPage=Math.max(0,Math.min(rosterPage,pageCount-1));
  list.replaceChildren(...filtered.slice(rosterPage*pageSize,(rosterPage+1)*pageSize).map(c=>{
   const row=button(undefined,()=>{demo=false;selectCard(c);},'soloRosterRow');
   const stats=soloCardStats(c);
   row.dataset.rarity=displayRarity(c);
   row.setAttribute('aria-label',c.name+' '+displayRarity(c)+' '+tr('つよさ','Power')+' '+stats.power+' Lv.'+stats.level);
   const thumb=make('span',undefined,'soloRosterThumb');
   const art=window.mushiverseCardArt?.(c.name,displayRarity(c),false,c.edition);
   if(art){art.setAttribute('aria-hidden','true');thumb.append(art);}
   else thumb.append(make('span',tr('昆虫','Insect')));
   const caption=make('span',undefined,'soloRosterCaption');
   caption.append(make('strong',c.name,'soloRosterName'),make('small',displayRarity(c)+' · Lv.'+stats.level+' · ×'+(c.copies||1),'soloRosterMeta'),make('b',tr('つよさ ','Power ')+stats.power,'soloPower'));
   row.append(thumb,caption);return row;
  }));
  if(!filtered.length)list.append(make('p',tr('該当するカードがありません','No matching cards'),'soloNotice'));
  const prev=button('‹ '+tr('前へ','Previous'),()=>{rosterPage--;paintRoster(list,pages);list.scrollIntoView?.({block:'start'});});
  const next=button(tr('次へ','Next')+' ›',()=>{rosterPage++;paintRoster(list,pages);list.scrollIntoView?.({block:'start'});});
  prev.disabled=rosterPage===0;next.disabled=rosterPage===pageCount-1;
  const count=make('span',filtered.length?((rosterPage*pageSize+1)+'–'+Math.min((rosterPage+1)*pageSize,filtered.length)+' / '+filtered.length):'0','soloRosterCount');
  count.setAttribute('role','status');pages.replaceChildren(prev,count,next);
 }
 function hud(card,side,w){
  const box=make('section',undefined,'mvBattleV1Panel');box.dataset.side=side;
  const ratio=card.hp/card.maxHp;
  box.dataset.health=card.hp===0?'ko':ratio<=.35?'critical':ratio<=.5?'warning':'normal';
  box.append(make('h3',side==='player'?w.you:game.boss?'BOSS':'CPU'),make('strong',card.id,'mvBattleV1CardName'),(window.mushiverseBattleHudIdentity?.(card,lang())??make('small',displayRarity(card)+' · '+tr('つよさ','Power')+' '+card.power)));
  const hp=make('div',undefined,'rpsHp');hp.setAttribute('role','meter');hp.setAttribute('aria-label',card.id+' HP');hp.setAttribute('aria-valuemin','0');hp.setAttribute('aria-valuemax',String(card.maxHp));hp.setAttribute('aria-valuenow',String(card.hp));
  const fill=make('span');fill.style.transform='scaleX('+ratio+')';hp.dataset.condition=ratio<=.35?'low':ratio<=.5?'mid':'high';hp.append(fill);
  if(impactStep==='contact'&&impactBefore&&!quietMotion()){
   const before=impactBefore[side].hp;
   if(before!==card.hp)try{
    const move=fill.animate?.([{transform:'scaleX('+Math.max(0,before/card.maxHp)+')'},{transform:fill.style.transform}],{duration:Math.min(320,impactTiming.contact),easing:'ease-out'});
    if(move)move.currentTime=Math.min(320,Math.max(0,impactTiming.contact-(deadline?Math.max(0,deadline-now()):remaining)));
   }catch{}
  }
  const value=make('span','HP '+card.hp+' / '+card.maxHp,'rpsValue');
  if(box.dataset.health==='critical')value.append(make('small',tr('ピンチ','DANGER'),'soloDangerLabel'));
  if(box.dataset.health==='ko')value.append(make('small','KO','soloDangerLabel'));
  box.append(hp,value);if(card.shield)box.append(make('small',tr('守護','Shield')+' −'+card.shield+'%','soloShield'));
  return box;
 }
 function fighter(card,side,hit,w,pose='idle'){
  const node=make('div',undefined,'rpsCard');node.dataset.side=side;node.dataset.rarity=displayRarity(card);
  // Quality gate: the released duel uses the actual catalogue illustration
  // exclusively. Do not expose the experimental mesh renderer to players.
  node.dataset.art='true';
  const art=duelArt(card,side);
  if(art)node.append(art);else node.append(make('span',card.id,'soloArtMissing'));
  decorateRarity(node,displayRarity(card));
  if(hit?.knockout)node.classList.add('rpsKnockout');
  if(pose==='victory')node.classList.add('soloVictor');if(pose==='knockout')node.classList.add('soloDefeated');
  const handReveal=impact||(game.guidedTutorial&&phase==='play'?guidedAttempt:null);
  if(handReveal){const h=side==='player'?handReveal.playerHand:handReveal.cpuHand;const reveal=make('span',undefined,'rpsRevealedHand');reveal.append(battleHandArt(h));reveal.dataset.handShown=h;node.append(reveal);}
  return node;
 }
 function revealReason(w){
  if(impact.outcome===0)return {title:w.tie,reason:w[impact.playerHand]+' × '+w[impact.cpuHand]};
  const win=impact.outcome===1,actor=win?w.you:game.boss?'BOSS':tr('あいて','Opponent');
  const winnerHand=win?impact.playerHand:impact.cpuHand,loserHand=win?impact.cpuHand:impact.playerHand;
  return {title:tr(actor+'の'+w.win+'！',actor+' · '+w.win+'!'),reason:tr(w[winnerHand]+' は '+w[loserHand]+' に勝つ',w[winnerHand]+' > '+w[loserHand])};
 }
 function revealPair(w){
  const pair=make('div',undefined,'soloRevealPair');
  pair.setAttribute('aria-hidden','true');pair.dataset.outcome=String(impact.outcome);
  for(const [side,h,label] of [['player',impact.playerHand,w.you],['cpu',impact.cpuHand,game.boss?'BOSS':tr('あいて','Opponent')]]){
   const item=make('div',undefined,'soloRevealSide');
   item.dataset.revealSide=side;item.dataset.won=String(impact.outcome===(side==='player'?1:-1));
   const art=battleHandArt(h);item.append(art,make('span',label));pair.append(item);
  }
  const verdict=make('strong',impact.outcome===0?w.tie:impact.outcome===1?tr('あなたの勝ち','YOU WIN'):tr('あいての勝ち','CPU WINS'),'soloRevealVerdict');
  pair.append(verdict);return pair;
 }
 let guidedFeedback='',guidedAttempt=null;
 let firstPartnerFinishing=false;
 async function finishFirstPartner(status){
  if(firstPartnerFinishing||!valid()||!config.firstPartner||config.firstPartner.owner!==window.user?.id||
     (!config.firstPartner.legacy&&status!=='completed')||
     (status==='completed'&&(phase!=='result'||game?.winner!=='player'||!played||!game.guidedTutorial||game.turn!==4||!game.history.at(-1)?.skillUsed)))return;
  const partner=config.firstPartner;
  firstPartnerFinishing=true;
  try{
   // Persist the server-side battle stage before marking the tutorial complete.
   // A rapid double tap must never submit two finish requests.
   const saved=await partner.finish?.(status);
   if(!valid()||partner!==config.firstPartner)return;
   if(saved===true){
    if(partner.legacy)markTutorialSeen(localStorage,tutorialOwner);closeForRoute();
   }else{
    const error=body.querySelector('.soloFirstPartnerError');
    if(error)error.textContent=tr('保存できませんでした。もう一度お試しください。','Could not save. Please try again.');
   }
  }catch{
   if(valid()&&partner===config.firstPartner){
    const error=body.querySelector('.soloFirstPartnerError');
    if(error)error.textContent=tr('保存できませんでした。もう一度お試しください。','Could not save. Please try again.');
   }
  }finally{firstPartnerFinishing=false;}
 }
 function firstPartnerTip(){
  const tip=make('section',undefined,'soloFirstPartnerTip');tip.setAttribute('aria-label',tr('バトルの説明','Battle instructions'));
  let message;
  if(game.guidedTutorial){
    const step=guidedTutorialStep(game),w=words();
    if(phase==='impact'&&impact)message=impact.skillUsed?tr('ひっさつわざでKO！','Special move KO!'):tr('勝った！ '+impact.damage+' ダメージ。HPゲージは体力だよ。','You won! '+impact.damage+' damage. The HP bar shows health.');
    else if(step){
     const preferred=w[['rock','scissors','paper'][game.player[0].trait]||'rock'];
     const explanation=[tr('グーはチョキに勝つよ。攻撃してダメージをあたえよう。','Rock beats scissors. Attack to deal damage.'),tr('チョキはパーに勝つよ。HPゲージは体力だよ。','Scissors beats paper. HP shows health.'),tr('パーはグーに勝つよ。得意な手は '+preferred+'。勝つと必殺技ゲージがたまるよ。','Paper beats rock. Your preferred hand is '+preferred+'. Wins charge your special.'),tr('必殺技ゲージ100%！必殺技をセットしてから光る手をえらぼう。','Special gauge 100%! Arm your special and choose the glowing hand.')][game.turn];
     message=explanation+' '+(step.special&&!pendingSkill?tr('光る必殺技ボタンを押してね。','Tap the glowing special button.'):tr('光る「'+w[step.hand]+'」をえらぼう。','Choose the glowing '+w[step.hand]+'.'))+' '+tr('10秒でえらぼう。','Choose in 10 seconds.');
     if(guidedAttempt){
      const result=guidedAttempt.outcome===0?tr('あいこ！','A tie!'):guidedAttempt.outcome<0?tr('じゃんけんはまけ。でもHPはへらないよ。','That hand loses, but no HP is lost.'):tr('じゃんけんは勝ち！ 必殺技をセットしよう。','Your hand wins! Arm the special.');
      message=tr('あなた：','You: ')+w[guidedAttempt.playerHand]+' / '+tr('あいて：','CPU: ')+w[guidedAttempt.cpuHand]+'。 '+result+' '+tr('もう一度えらぼう。','Try another hand.')+' '+message;
     }else if(guidedFeedback)message=(guidedFeedback==='network'?tr('通信を確認できなかったよ。もう一度えらぼう。','Could not verify. Try again.'):guidedFeedback==='timeout'?tr('だいじょうぶ！もう一度10秒あるよ。','No worries! You have another 10 seconds.'):tr('おしい！光るボタンを押してね。','Almost! Tap the glowing button.'))+' '+message;
    }
   }else if(phase==='ready'||phase==='battle'||game.turn===0)message=tr('グーはチョキ、チョキはパー、パーはグーに勝つよ！10秒で手をえらぼう。','Rock beats scissors, scissors beats paper, paper beats rock. Choose in 10 seconds.');
  else if(phase==='impact'&&impact)message=impact.outcome===0?tr('あいこ！ダメージは0。必殺技ゲージがたまるよ。','Tie! No damage. Special gauge increases.'):tr('ダメージ '+impact.damage+'！ HPが減るよ。HPが0になるとKO。','Damage '+impact.damage+'! HP goes down. HP 0 means KO.');
  else if(game.player[0].gauge>=100)message=tr('必殺技OK！先に必殺技を押して、じゃんけんに勝とう。','Special ready! Arm it first, then win rock-paper-scissors.');
  else message=tr('HPは体力。じゃんけんで勝つとダメージ。必殺技ゲージ100%でわざが使えるよ。','HP is health. Win a hand to deal damage. At 100% gauge you can use your special.');
  const instruction=make('p',message);if(game.guidedTutorial){instruction.setAttribute('role','status');if(guidedAttempt){instruction.dataset.guidedAttempt=String(guidedAttempt.outcome);instruction.dataset.playerHand=guidedAttempt.playerHand;instruction.dataset.cpuHand=guidedAttempt.cpuHand;}}tip.append(instruction,config.firstPartner?.legacy?button(tr('スキップ','Skip'),()=>finishFirstPartner('skipped')):button(config.developerReplay?tr('ホームへもどる','Back to Home'):tr('あとでつづける','Continue later'),closeForRoute));
  const error=make('small','','soloFirstPartnerError');error.setAttribute('role','status');tip.append(error);return tip;
 }
 // A modal makes the underlying application tabs inert. Mirror their
 // actual controls inside the modal, and dispatch the original route only
 // after the modal's close event has finished battle/audio cleanup.
 function renderPrepNav(){
  const show=!game&&phase==='prep';prepNav.hidden=!show;prepNav.replaceChildren();
  if(!show)return;
  prepNav.setAttribute('aria-label',tr('メインメニュー','Main menu'));
  for(const [tab,selector,label] of [
   ['profile','nav.nav button[data-tab="profile"]',tr('ホーム','Home')],
   ['battle','nav.nav #mvBattleNav',tr('バトル','Battle')],
   ['gacha','nav.nav button[data-tab="gacha"]',tr('ガチャ','Gacha')],
   ['collection','nav.nav button[data-tab="collection"]',tr('カード','Cards')]
  ]){
   const original=document.querySelector(selector);
   const item=button(undefined,()=>{
    if(tab==='battle'||!valid()||game||phase!=='prep'||!original?.isConnected)return;
    const owner=accountKey;
    prepNav.querySelectorAll('button').forEach(b=>{b.disabled=true;});
    dialog.addEventListener('close',()=>{if(!dialog.open&&owner===walletKey()&&original.isConnected)original.click();},{once:true});
    closeForRoute();
   },'soloPrepNavItem');
   item.dataset.prepTab=tab;item.setAttribute('aria-label',label);
   const icon=original?.querySelector('b')?.cloneNode(true);
   if(icon){icon.removeAttribute('id');icon.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));icon.setAttribute('aria-hidden','true');item.append(icon);}
   item.append(make('span',label));
   if(tab==='battle')item.setAttribute('aria-current','page');
   prepNav.append(item);
  }
 }
 function render(){
  renderPrepNav();
  const w=words();dialog.lang=battleCopy[lang()]?lang():'en';dialog.setAttribute('aria-label',w.title);
  body.replaceChildren();body.classList.toggle('mvBattleV1Playing',!!game);dialog.classList.toggle('soloBattleFocus',!!game);dialog.classList.toggle('soloPrepFocus',!game&&phase==='prep');body.dataset.phase=phase;body.dataset.clockPressure='idle';body.dataset.stakes='normal';body.dataset.guidedTutorial=String(game?.guidedTutorial===true);
  const header=make('div',undefined,'mvBattleV1Top');header.append(make('h2',game?tr('ムシバース バトル','MUSHIVERSE BATTLE'):phase==='prep'?tr('バトル準備','Battle setup'):w.title));
  if(game||phase==='prep'||phase==='tutorial'){const mute=button(undefined,()=>{audio=!audio;setBattleAudioEnabled(audio);if(audio&&phase!=='result'){startCurrentMusic(true);battleSfx('select');}else stopAudio();render();},'rpsAudioToggle');mute.append(battleSoundArt(audio));mute.setAttribute('aria-label',w.sound);mute.setAttribute('aria-pressed',String(audio));header.append(mute);}
  header.append(button(w.close,closeForRoute));body.append(header);
  if(!game){if(phase==='tutorial')tutorialScreen(w);else prepare(w);return;}
  const contacting=impactStep==='contact';
  const player=game.player[0],cpu=game.cpu[0],displayPlayer=impactBefore&&!contacting?impactBefore.player:player,displayCpu=impactBefore&&!contacting?impactBefore.cpu:cpu;
  const low=card=>card.hp>0&&card.hp/card.maxHp<=.35;
  if(low(displayPlayer)&&low(displayCpu))body.dataset.stakes='clash';
  else if(low(displayPlayer))body.dataset.stakes='player-danger';
  else if(low(displayCpu))body.dataset.stakes='cpu-danger';
  const status=make('div',undefined,'mvBattleV1TopStatus');status.append(make('span',w.turn+' '+(phase==='impact'||phase==='result'?game.turn:game.turn+1)));if(storyStage)status.append(make('span',tr('階層 ','Stage ')+storyStage.number+'/100'));
  if(body.dataset.stakes==='clash')status.append(make('strong',tr('大接戦！','CLOSE DUEL!'),'soloClashBadge'));
  if(openingMatchup){const badge=make('span',tr('相性：','Matchup: ')+matchupLabel(openingMatchup),'soloOpeningMatchup');badge.dataset.advantage=openingMatchup.advantage;badge.setAttribute('aria-label',tr('開始時の通常攻撃の相性：','Initial normal-attack matchup: ')+matchupLabel(openingMatchup));status.append(badge);}
  body.append(status);
  if((config.firstPartner||config.developerReplay)&&phase!=='result')body.append(firstPartnerTip());
  const panels=make('div',undefined,'mvBattleV1Panels');panels.append(hud(displayPlayer,'player',w),hud(displayCpu,'cpu',w));body.append(panels);
  const middle=make('div',undefined,'rpsCenter'),arena=make('div',undefined,'rpsArena');arena.dataset.visualMode='art';if(game.boss)arena.dataset.boss='true';
  const target=impact?.outcome===1?'cpu':impact?.outcome===-1?'player':null;
  const pose=side=>phase==='result'?(game.winner===side?'victory':'knockout'):contacting&&target===side?'recoil':'idle';
  const left=fighter(player,'player',contacting&&target==='player'?impact:null,w,pose('player')),right=fighter(cpu,'cpu',contacting&&target==='cpu'?impact:null,w,pose('cpu'));arena.append(left,right);
  if(impact){
   arena.dataset.impactStage=impactStep;arena.append(revealPair(w));
   if(target&&impactStep!=='contact'){
    const veil=make('span',undefined,'soloTensionVeil');veil.setAttribute('aria-hidden','true');arena.append(veil);
   }
  }
  const versus=make('span','VS','soloVersusBadge');versus.setAttribute('aria-hidden','true');arena.append(versus);
  // Keep the clock within the actual battlefield, below the fighters. It
  // never competes with the upper HUD, hand controls or KO/readout.
  if(phase==='play'){
   const ms=deadline?Math.max(0,deadline-now()):remaining;
   arena.append(makeChoiceClock(w,ms));
  }

  if(game.assist){
   arena.dataset.assist='true';
   if(phase==='ready'||phase==='battle'){
    const aura=make('div',undefined,'soloMythicAura');
    try{
     const avatar=window.mushiverseCardArt?.(SERAPH,'LR',true);
     if(avatar){const frame=make('div',undefined,'soloMythicCardFrame');frame.setAttribute('aria-hidden','true');frame.append(avatar);decorateRarity(frame,'LR');aura.append(frame);}
    }catch{}
    aura.append(make('span','ALBA SERAPH · ASSIST'));arena.append(aura);
   }
  }
  if(phase==='ready'||phase==='battle'){const word=make('strong',phase==='ready'?(game.boss?'BOSS READY':'READY'):'BATTLE','soloIntro');word.setAttribute('role','status');arena.append(word);}
  if(target){
   const attacker=target==='cpu'?player:cpu,move=soloMove(attacker);
   arena.dataset.tier=attacker.rarity;arena.dataset.species=move.choreography;arena.dataset.attacker=target==='cpu'?'player':'cpu';arena.dataset.signature=String(move.signature);arena.dataset.special=String(impact.skillUsed);
   arena.style.setProperty?.('--solo-vfx-angle',(move.signature%360)+'deg');arena.style.setProperty?.('--solo-vfx-scale',String(.75+(move.signature%53)/100));
   if(contacting){
    arena.dataset.target=target;arena.dataset.kind=impact.kind;
    if(impact.knockout)arena.dataset.knockout='true';
    const burst=make('i',undefined,'rpsImpact');burst.setAttribute('aria-hidden','true');arena.append(burst);
    // Keep damage separate from the animated/recoiling/KO card so it stays readable.
    const damage=make('strong','−'+impact.damage,'rpsDamage');damage.dataset.side=target;damage.setAttribute('aria-hidden','true');arena.append(damage);
   }
   if(impact.skillUsed&&impactStep!=='reveal'){const banner=make('strong',lang()==='ja'?move.name:move.en,'rpsSpecialBanner');arena.append(banner);}
   if(impactStep!=='reveal'){
    const elapsed=Math.max(0,impactTiming[impactStep]-(deadline?Math.max(0,deadline-now()):remaining));
    animateArcadeBeat(target==='cpu'?left:right,target==='cpu'?right:left,target==='cpu'?1:-1,impact,move.choreography,impactStep,impactTiming[impactStep],elapsed);
   }
  }
  middle.append(arena);
  if(game.assist)middle.append(make('p',tr('アルバセラフの加護：攻撃×2・防御×3','Alba Seraph assist: attack ×2 · defense ×3'),'soloAssistNotice'));
  if(impact){
   const readout=make('p',undefined,'rpsRoundReadout');readout.dataset.outcome=String(impact.outcome);readout.dataset.beat=impactStep;
   if(impactStep!=='lunge')readout.setAttribute('role','status');
   const result=revealReason(w);
   readout.append(make('strong',result.title,'soloRoundVerdict'),make('span',result.reason,'soloRoundReason'));
   if(contacting&&impact.outcome!==0)readout.append(make('b','−'+impact.damage+' HP'+(impact.knockout?' · KO':''),'soloRoundDamage'));
   if(contacting&&impact.effect){const actor=impact.outcome===1?player:cpu;readout.append(make('small',(lang()==='ja'?actor.effect.ja:actor.effect.en)+(impact.healed?' +'+impact.healed+' HP':''),'soloEffect'));}
   if(contacting&&impact.blocked)readout.append(make('small',tr('守護で軽減 ','Shield blocked ')+impact.blocked,'soloShield'));
   middle.append(readout);
  }
  if(phase==='result'){
   const won=game.winner==='player',totals={dealt:game.damageDealt||0,taken:game.damageTaken||0};
   const box=make('section',undefined,'rpsResult');box.dataset.verdict=won?'win':'loss';box.setAttribute('role','status');
   box.append(make('strong',won?(game.boss?'BOSS CLEAR':'VICTORY'):'DEFEAT'),make('p',won?w.victory:w.defeat),make('p',w.dealt+' '+totals.dealt+' · '+w.taken+' '+totals.taken));
   if(reward?.failed)box.append(make('p',w.failed));
   else if(won&&storyAward){box.append(make('strong',storyAward.complete?tr('100階層制覇！','All 100 stages cleared!'):tr(storyStage.number+'階クリア！','Stage '+storyStage.number+' clear!')),make('p','+'+storyAward.coins+tr(' ムシコイン（端末保存分）',' device MUSHI COIN')));}
   else if(won&&reward?.granted)box.append(make('p',w.coins));
   else if(won&&storyStage)box.append(make('p',tr('手動で半分以上のターンを選ぶと階層クリア・報酬を獲得できます。','Choose at least half of the turns manually to clear the stage and earn the reward.')));
   else if(demo||!played)box.append(make('p',tr('お試し・自動対戦は報酬なし','No reward for practice or automatic play')));
   if(progressAward){
    const xpBox=make('section',undefined,'soloXpResult');
    xpBox.append(make('strong','+'+progressAward.xp+' XP'),make('span',tr('バトルLv.','Battle Lv.')+progressAward.previousLevel+' → '+progressAward.level),make('span',tr('連勝ボーナス・ボスボーナス ','Streak/boss bonus ')+progressAward.bonus+' XP'),make('span',tr('昆虫熟練度 ','Insect mastery ')+'+'+progressAward.cardXp+' XP · Lv.'+progressAward.mastery));
    if(progressAward.newTitles.length)xpBox.append(make('b',tr('称号獲得！ ','New title! ')+progressAward.newTitles.map(titleFor).join(' · ')));
    box.append(xpBox);
   }else if(progressFailed)box.append(make('p',tr('経験値を保存できませんでした。','Could not save practice XP.')));
   else if(!demo&&played&&manualTurns<Math.ceil(game.turn/2))box.append(make('small',tr('手動選択が半分以上で経験値がもらえるよ。','Choose at least half the turns manually to earn XP.')));

   if(config.developerReplay){
    box.append(make('p',won?tr('相手のHPを0にして勝利！','You won by reducing the opponent to HP 0!'):tr('自分のHPが0になると負け。','HP 0 means defeat.')));
    box.append(make('p',tr('開発者用れんしゅう：カード・コイン・経験値・初回記録には変更ありません。','Developer practice: no changes to cards, coins, XP or first-run records.')));
    if(!won)box.append(button(tr('もう一度挑戦','Try again'),start,'rpsPrimary'));
    const done=button(config.developerReplay.pilot&&won?tr('招待コードのテストへ','Test referral code'):tr('ホームへもどる','Back to Home'),async()=>{
     if(!valid()||done.disabled)return;done.disabled=true;
     const ticket=config.developerReplay;
     try{await config.finishDeveloperReplay?.(won);}catch{}finally{if(dialog.open&&config.developerReplay===ticket)closeForRoute();}
    },'rpsPrimary');done.dataset.developerReplayDone='true';box.append(done);
   }else if(config.firstPartner){
    box.append(make('p',won?tr('相手のHPを0にして勝利！','You won by reducing the opponent to HP 0!'):tr('自分のHPが0になったら負け。次のバトルでまた挑戦できるよ。','HP 0 means defeat. You can try again.')));
    box.append(make('p',tr('必殺技はゲージ100%でセットし、勝った手で発動するよ。','At 100% gauge, arm your special and win the hand to use it.')));
    if(won&&played){const done=button(tr('チュートリアル完了・次へ','Finish tutorial and continue'),()=>finishFirstPartner('completed'),'rpsPrimary');done.dataset.firstPartnerDone='true';box.append(done);}
    else box.append(button(tr('もう一度挑戦','Try again'),start,'rpsPrimary'));
    box.append(config.firstPartner.legacy?button(tr('チュートリアルをスキップ','Skip tutorial'),()=>finishFirstPartner('skipped')):button(tr('あとでつづける','Continue later'),closeForRoute));
    const error=make('small','','soloFirstPartnerError');error.setAttribute('role','status');box.append(error);
   }else box.append(button(w.again,start,'rpsPrimary'),button(tr('カードを選び直す','Choose another card'),back));
   if(storyStage){
    const next=STORY_STAGES[storyStage.number];
    if(storyAward&&next&&storyStageStatus(next,readStoryProgress(localStorage,accountKey),progress?.xp??0)==='available'){
      box.append(button(tr('次の階層へ','Next stage'),()=>{cleanup(false,true);storyStage=next;boss=next.boss;difficulty=Math.min(3,Math.floor((next.number-1)/25));opponent=chooseOpponent(selected);startCurrentMusic(true);render();},'rpsPrimary'));
    }
    box.append(button(tr('階層一覧へ戻る','Return to stage list'),closeForRoute));
   }
   middle.append(box);
  }
  body.append(middle);
  if(phase==='result')return;
  const footer=make('div',undefined,'rpsControls soloDuelControls');
  const playerReady=displayPlayer.gauge>=100,cpuReady=displayCpu.gauge>=100;
  const playerSpecial=!!impact?.skillUsed&&impact.outcome===1,cpuSpecial=!!impact?.skillUsed&&impact.outcome===-1;
  const groups=make('div',undefined,'soloDuelHands');
  const own=make('section',undefined,'soloHandSide');own.dataset.side='player';
  const foe=make('section',undefined,'soloHandSide');foe.dataset.side='cpu';
  own.append(make('strong',tr('あなた','You'),'soloHandSideLabel'));
  foe.append(make('strong',game.boss?'BOSS':tr('あいて','Opponent'),'soloHandSideLabel'));
  const move=soloMove(player);
  const skillLabel=playerSpecial?tr('必殺技 発動！','SPECIAL!'):pendingSkill?tr('必殺技 セット済み','Special armed'):playerReady?tr('必殺技 OK！','Special READY'):tr('必殺技 ','Special ')+displayPlayer.gauge+'%';
  const skill=button(skillLabel,()=>{if(!valid()||document.hidden||phase!=='play'||hand||!deadline||now()>=deadline)return;if(game.guidedTutorial){pendingSkill=true;guidedFeedback='';guidedAttempt=null;if(audio)try{battleSfx('select');}catch{}}else pendingSkill=!pendingSkill;render();},'rpsSkill soloSideSkill');
  skill.disabled=phase!=='play'||!playerReady||!!hand;skill.setAttribute('aria-pressed',String(pendingSkill));
  skill.setAttribute('aria-label',skillLabel+' · '+(lang()==='ja'?move.name+'：'+move.effect.jaDetail:move.en+': '+move.effect.enDetail));
  skill.dataset.ready=String(playerReady||playerSpecial);skill.dataset.fired=String(playerSpecial);if(phase==='play'&&guidedTutorialStep(game)?.special&&!pendingSkill)skill.dataset.guidedTarget='true';own.append(skill);
  const enemyLabel=cpuSpecial?tr('必殺技 発動！','SPECIAL!'):cpuReady?tr('必殺技 OK！','Special READY'):tr('必殺技 ','Special ')+displayCpu.gauge+'%';
  const enemySkill=make('span',enemyLabel,'soloSideSkill soloCpuSkill');
  enemySkill.dataset.ready=String(cpuReady||cpuSpecial);enemySkill.dataset.fired=String(cpuSpecial);foe.append(enemySkill);
  const hands=make('div',undefined,'mvBattleV1Hands');
  const enemyHands=make('div',undefined,'soloFoeHands');
  enemyHands.setAttribute('role','group');enemyHands.setAttribute('aria-label',tr('相手のじゃんけん（結果は同時公開）','Opponent hands (revealed together)'));
  for(const value of HANDS){
   const key=button(w[value],()=>{
    if(!valid()||document.hidden||phase!=='play'||hand||!deadline||now()>=deadline)return;
    // Every genuine choice has its own approved tap cue, even in a retry.
    try{if(audio){startCurrentMusic(true);battleSfx('rps-'+value);}}catch{}
    const attempt=guidedTutorialAttempt(game,value,{special:pendingSkill});
    if(attempt&&!attempt.accepted){
     guidedAttempt=attempt;guidedFeedback='wrong';
     // Reveal both hands without settling damage or locking the three buttons.
     // The beginner can immediately retry the same step with a fresh timer.
     enter('play',SOLO_TURN_MS);return;
    }
    guidedFeedback='';guidedAttempt=null;hand=lockSoloHand(hand,value);
    // Both choices are now committed; reveal together without waiting for zero.
    if(cpuHand){advance();return;}
    render();
   });
   key.prepend(battleHandArt(value));key.dataset.hand=value;key.disabled=phase!=='play'||!!hand;const step=guidedTutorialStep(game);if(phase==='play'&&step?.hand===value&&(!step.special||pendingSkill))key.dataset.guidedTarget='true';
   const picked=(impact?.playerHand??hand??(game.guidedTutorial?guidedAttempt?.playerHand:null))===value;
   key.setAttribute('aria-pressed',String(picked));key.dataset.revealed=String(!!(impact||guidedAttempt)&&picked);
   key.dataset.special=String(playerSpecial&&picked);hands.append(key);
   // Never read the committed CPU choice here. Reveal only an actual round
   // or an explicit, harmless tutorial attempt after the player taps.
   const shown=(impact?.cpuHand??(game.guidedTutorial?guidedAttempt?.cpuHand:null))===value;
   const icon=make('span',undefined,'soloCpuHand');icon.dataset.cpuOption=value;
   icon.dataset.revealed=String(shown);icon.dataset.special=String(cpuSpecial&&shown);
   icon.setAttribute('aria-label',w[value]+(shown?tr('（出した手）',' (revealed)'):''));
   icon.append(battleHandArt(value),make('small',w[value]));enemyHands.append(icon);
  }
  own.append(hands);foe.append(enemyHands);groups.append(own,foe);footer.append(groups);
  const message=impact?(impactStep==='reveal'?tr('ふたりの手を公開！','Both hands revealed!'):impactStep==='lunge'?tr('攻撃！','Attack!'):tr('結果を確認！','Round result!')):hand?tr('手を決めたよ！ 相手の確定を待とう。','Hand locked. Waiting for the opponent.'):phase==='play'&&playerReady&&!pendingSkill?tr('必殺技を押してから、手をえらぼう！','Tap special, then choose your hand!'):phase==='play'?tr('自分のグー・チョキ・パーをえらぼう！','Choose your hand!'):tr('まもなくスタート！','Starting soon!');
  const prompt=make('p',proofPending?tr('確認中…','Verifying…'):game.guidedTutorial&&phase==='play'?(guidedFeedback?tr('何度でもえらび直せるよ！','Try again as often as needed!'):tr('光っているボタンを押そう！','Tap the glowing button!')):message,'soloHandPrompt');
  prompt.setAttribute('role','status');footer.append(prompt);body.append(footer);
 }
 function resolve(){
  if(!valid()||phase!=='play'||game.winner||proofPending)return;
  try{cancelBattleTension();}catch{}
  if(game.guidedTutorial&&!hand){guidedAttempt=null;guidedFeedback='timeout';enter('play',SOLO_TURN_MS);return;}
   const automatic=!hand;
  const chosen=hand||HANDS[Math.floor(Math.random()*HANDS.length)],foe=cpuHand||chooseCpuHand(game,Math.random,difficulty);
  impactBefore={player:{...game.player[0]},cpu:{...game.cpu[0]}};
  const next=game.guidedTutorial?resolveGuidedTutorialRound(game,chosen,{special:pendingSkill,automatic}):resolveSoloRound(game,chosen,foe,{special:pendingSkill&&!automatic,cpuSkill:game.cpu[0].gauge>=100,automatic});
   if(next===game){hand=null;cpuHand=null;impactBefore=null;guidedAttempt=null;guidedFeedback='wrong';enter('play',SOLO_TURN_MS);return;}
   // Server-confirmed new-user onboarding records each legal step before
   // advancing the local game; other battle modes remain entirely synchronous.
   if(config.firstPartner&&!config.firstPartner.legacy){
    const token={game,partner:config.firstPartner,armed:pendingSkill};proofPending=token;render();
    Promise.resolve().then(()=>proofPending===token&&token.partner.recordStep?.(next.turn,chosen,token.armed)).then(ok=>finishProof(ok===true),()=>finishProof(false));
    function finishProof(ok){
     if(proofPending!==token||!valid()||game!==token.game||config.firstPartner!==token.partner)return;
     proofPending=null;
     if(!ok||document.hidden){
      hand=null;cpuHand=null;impactBefore=null;guidedAttempt=null;guidedFeedback='network';remaining=SOLO_TURN_MS;
      if(!document.hidden)enter('play',SOLO_TURN_MS);
      return;
     }
     settleRound(next,automatic);
    }
    return;
   }
   settleRound(next,automatic);
 }
 function settleRound(next,automatic){
   game=next;
  played ||= !automatic;if(!automatic)manualTurns++;hand=null;cpuHand=null;pendingSkill=false;impact=game.history.at(-1);
  if(game.winner&&played&&!config.developerReplay&&!config.firstPartner&&!demo&&selected&&!selected.loan&&(!config.stillOwned||config.stillOwned(selected.name))){
   const manualEnough=manualTurns>=Math.ceil(game.turn/2);
   if(game.winner==='player'){
    if(storyStage){
     if(manualEnough)try{
      storyAward=settleStoryVictory(localStorage,accountKey,{stageId:storyStage.id,battleId:storyBattleId,winner:game.winner,manualTurns,totalTurns:game.turn,xp:readSoloProgress(localStorage,growthKey()).xp,eligible:true});
      if(!storyAward)reward={failed:true};
      else{
       document.dispatchEvent(new Event('mushiverse:local-battle-coins'));
       document.dispatchEvent(new Event('mushiverse:coin-reward'));
      }
     }catch{reward={failed:true};}
    }else{const granted=saveWinReward(accountKey);reward={granted,failed:!granted};}
   }
   if(manualEnough&&(!storyStage||game.winner==='cpu'||storyAward))try{
    const key=growthKey(),award=awardSoloProgress(readSoloProgress(localStorage,key),{winner:game.winner,boss:game.boss,cardName:selected.name,eligible:true,storyXp:storyAward?.xp});
    localStorage.setItem(key,JSON.stringify(award.next));progress=award.next;progressAward=award;
   }catch{progressFailed=true;}
   if(storyStage||progressAward)document.dispatchEvent(new Event('mushiverse:story-progress'));
  }
  if(audio){
   try{
    battleSfx('rps-reveal',0,1.35);
    if(automatic)battleSfx('timeout');
    if(impact.outcome===0)battleSfx('tie',.12);
   }catch{}
  }
  impactTiming=arcadeBeatTiming(impact,quietMotion());startImpactStep('reveal');
 }
 window.mushiverseOpenBattlePreview=(owned=[],options={})=>{
  if(dialog.open)return;
  if(options.developerReplay&&(!authorizedDeveloperReplay(options.developerReplay,window.user?.id)||options.firstPartner||options.storyStageId))return false;
  cleanup();config=options;assistStatus='idle';assistLookup=null;roster=validCards(owned).filter(c=>!c.loan);opponents=validCards(options.opponents??options.deck);
  if(!opponents.length)return;
  selected=null;opponent=null;assist=false;demo=false;notice='';search='';sort='power';rosterPage=0;boss=false;progressAward=null;progressFailed=false;progress=readSoloProgress(localStorage,growthKey());
  storyStage=storyStageById(options.storyStageId);storyAward=null;storyBattleId=null;accountKey=walletKey();
  if(options.storyStageId&&(!storyStage||!storyAvailable())){storyStage=null;return;}
  boss=storyStage?.boss===true;
  difficulty=storyStage?Math.min(3,Math.floor((storyStage.number-1)/25)):Number.isInteger(options.difficulty)?Math.max(0,Math.min(3,options.difficulty)):1;
  audio=options.music!==false&&battleAudioEnabled();tutorialOwner=window.user?.id??null;tutorial=newTutorial();
  if(options.developerReplay){
   selected=roster.find(card=>card.name===options.developerReplay.name);
   if(!selected||selected.rarity!=='N')return false;
   // Ephemeral tutorial simulation, with fixed reward-free settings. No inventory,
   // progression, onboarding or referral operation is called on this route.
   difficulty=0;boss=false;assist=false;demo=true;storyStage=null;opponent=chooseOpponent(selected);
   if(!opponent)return false;
   originScreen=document.body?.dataset?.screen;dialog.showModal();document.dispatchEvent(new Event('mushiverse:battle-audio-open'));start();return true;
  }
  if(options.firstPartner){
   const record=window.mushiverseFirstPartnerState?.(tutorialOwner);
   if(options.firstPartner.owner!==tutorialOwner||record?.status!=='pending'||!record.card||record.card.name!==options.firstPartner.name)return false;
   selected=roster.find(card=>card.name===record.card.name);
   if(!selected||!config.stillOwned?.(selected.name))return false;
    if(!options.firstPartner.legacy&&(typeof options.firstPartner.recordStep!=='function'||options.firstPartner.finalHand!==HANDS[soloMove(selected).key]))return false;
   // Real one-insect battle, real timer and damage rules. This guided match
   // does not award repeatable coins/XP or affect normal battles.
   difficulty=0;boss=false;assist=false;demo=true;storyStage=null;opponent=chooseOpponent(selected);
   if(!opponent)return false;
   originScreen=document.body?.dataset?.screen;dialog.showModal();document.dispatchEvent(new Event('mushiverse:battle-audio-open'));start();return true;
  }
  if(!tutorialSeen(localStorage,tutorialOwner))phase='tutorial';originScreen=document.body?.dataset?.screen;dialog.showModal();document.dispatchEvent(new Event('mushiverse:battle-audio-open'));startCurrentMusic(true);render();dialog.scrollTop=0;refreshAssistProof();return true;
 };
 // Safe local lesson replay retains the onboarding marker unchanged.
 window.mushiverseReplayBattleLesson=()=>{
  if(!valid()||config.firstPartner||config.developerReplay||game)return false;
  tutorial=newTutorial();config={...config,tutorialReplay:true};phase='tutorial';startCurrentMusic(true);render();return true;
 };
 window.mushiverseSoloStats=soloCardStats;window.mushiverseSoloMove=soloMove;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountBattleV1Preview);
else mountBattleV1Preview();

// Collection and gacha use the exact same display model as the solo scene.
if(typeof window!=='undefined'){
 window.mushiverseSoloStats=soloCardStats;
 window.mushiverseSoloMove=soloMove;
 window.mushiverseSoloCardPanel=(card,locale)=>{
  const stats=soloCardStats(card),move=soloMove(card),profile=soloProfile(card),ja=locale==='ja';
  const panel=make('span',undefined,'soloCollectionPanel');
  if(isAssist(card)){panel.append(make('strong',ja?'助っ人専用':'Assist only'),make('small',ja?'攻撃×2・防御×3':'Attack ×2 · Defense ×3'));return panel;}
  const numeric=make('span',undefined,'soloCollectionStats');
  numeric.append(make('small','HP '+stats.hp),make('small',(ja?'攻撃 ':'ATK ')+stats.attack),make('small',(ja?'防御 ':'DEF ')+stats.defense));
  const power=make('strong',undefined,'soloCollectionPower');power.append(make('small',ja?'つよさ':'Power'),make('b',String(stats.power)));
  panel.append(numeric,power,make('small',ja?profile.ja:profile.en,'soloCollectionMove'),make('small',(ja?'必殺技：':'Special: ')+(ja?move.name:move.en),'soloCollectionMove'),make('small',ja?move.effect.ja+' · '+move.effect.jaDetail:move.effect.en+' · '+move.effect.enDetail,'soloCollectionMove'));
  return panel;
 };
 // Card-face presentation only. Use the existing solo combat calculations
 // and shared artwork supplied by the caller; no inventory or rules change.
 window.mushiverseCardFront=(card,locale,{art,title,numberLabel,tier,compact=false}={})=>{
  if(!art||!title||!tier)return null;
  const ja=locale==='ja',stats=soloCardStats(card),move=soloMove(card),assist=isAssist(card);
  const face=make(compact?'span':'article',undefined,'mvCardFace'+(compact?' mvCardFaceCompact':' mvCardFaceDetail'));
  face.dataset.cardRarity=displayRarity(card);
  face.dataset.cardName=card.name;face.dataset.level=String(stats.level);face.dataset.copies=String(Math.max(0,Number.isSafeInteger(card.copies)?card.copies:0));
  const head=make('span',undefined,'mvCardFaceHead'),heading=make('span',undefined,'mvCardFaceHeading');
  const brand=make('span',undefined,'mvCardFaceBrand');brand.append(make('b','MUSHIVERSE'));
  if(numberLabel)brand.append(numberLabel);
  heading.append(brand,title);tier.classList.add('mvCardFaceTier');head.append(heading,tier);face.append(head);
  const panel=make('span',undefined,'soloCollectionPanel mvCardFacePanel');
  const visual=make('span',undefined,'mvCardFaceArt');visual.append(art);
  const hand=HANDS[move.key];
  if(!assist&&hand){
   const badge=make('span',undefined,'mvCardFaceHand');badge.dataset.preferredHand=hand;
   const labels={rock:ja?'グー':'Rock',scissors:ja?'チョキ':'Scissors',paper:ja?'パー':'Paper'};
   const caption=make('span',undefined,'mvCardFaceHandCaption');
   caption.append(make('small',ja?'得意な手':'Preferred hand'),make('b',labels[hand]));
   badge.append(battleHandArt(hand),caption);visual.append(badge);
  }
  if(!assist){
   const power=make('strong',undefined,'soloCollectionPower mvCardFacePower');
   power.append(make('small',ja?'つよさ':'Power'),make('b',String(stats.power)));visual.append(power);
  }
  panel.append(visual);
  if(assist){
   panel.append(make('strong',ja?'助っ人専用':'Assist only','mvCardFaceAssist'),make('small',ja?'攻撃×2・防御×3':'Attack ×2 · Defense ×3','mvCardFaceAssist'));
  }else{
   const numeric=make('span',undefined,'soloCollectionStats mvCardFaceStats');
   for(const [label,value] of [['HP',stats.hp],[ja?'攻撃':'ATK',stats.attack],[ja?'防御':'DEF',stats.defense]]){
    const item=make('span',undefined,'mvCardFaceStat');item.append(make('small',label+' '),make('b',String(value)));numeric.append(item);
   }
   const special=make('span',undefined,'mvCardFaceSpecial');
   const moveTitle=make('strong');
   const moveName=ja?move.name:move.en, prefix=card.name+'・';
   if(ja&&moveName.startsWith(prefix)){moveTitle.append(document.createTextNode(prefix),make(compact?'wbr':'br'),document.createTextNode(moveName.slice(prefix.length)));}else moveTitle.textContent=moveName;
   special.append(make('small',ja?'◆ 必殺技':'◆ Special'),moveTitle);
   panel.append(numeric,special);
   if(!compact)panel.append(make('small',ja?move.effect.ja+' · '+move.effect.jaDetail:move.effect.en+' · '+move.effect.enDetail,'mvCardFaceEffect'));
  }
  const foot=make('span',undefined,'mvCardFaceFoot');
  foot.append(make('span',ja?'昆虫カード':'INSECT CARD'),make('span','Lv.'+stats.level));
  panel.append(foot);face.append(panel);
  return face;
 };

}
