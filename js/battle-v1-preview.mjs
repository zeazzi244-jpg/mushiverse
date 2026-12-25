import {HANDS} from './battle-modes-engine.mjs';
import {chooseCpuHand} from './battle-modes-adapter.mjs';
import {battleCopy} from './battle-rps-copy.js';
import {animateStrike,quietMotion,IMPACT_MS,SPECIAL_IMPACT_MS,officialBattleAudioCues} from './battle-motion.js';
import {battleSfx,stopBattleSfx,battleAudioEnabled,setBattleAudioEnabled} from './battle-sfx.mjs';
import {SERAPH,SOLO_TURN_MS,READY_MS,BATTLE_MS,isAssist,soloCardStats,soloProfile,soloMove,chooseSoloOpponent,createSoloBattle,lockSoloHand,resolveSoloRound,soloNormalMatchup} from './solo-battle.mjs';
import {readSoloProgress,readSoloProgressForWrite,awardSoloProgress,practiceLevel,xpToNext} from './solo-progress.mjs';
import {newTutorial,tutorialAction,tutorialSeen,markTutorialSeen} from './solo-tutorial.mjs';
import {STORY_STAGES,storyStageById,storyStageStatus,storyOpponent,storyRewardPreview,readStoryProgress,settleStoryVictory} from './story-mode.mjs';

import {battleHandArt,battleSoundArt} from './battle-hand-art.js';
import {createSolo3dStage,solo3dPose,groundedPilotPose,STAGE_CAMERA_Y,STAGE_GROUND_OFFSET,STAGE_VIEW_SCALE} from './solo-3d-stage.mjs';
import {pilotMotionIdentity,pilotImpactDuration,pilotDustPlan,pilotGroundPixel,PILOT_CONTACT_POINT} from './solo-3d-motion.mjs';
import {createSoloSoftwareStage} from './solo-3d-software.mjs';
import {createSoloBattleTrack} from './solo-battle-track.mjs';
import {attachSoloMythicEffects} from './solo-mythic-effects.mjs';
const text=(ja,en,lang)=>lang==='ja'?ja:en;
const walletKey=()=> 'mushiverse-v77-game:'+(window.user?.id?'user:'+window.user.id:'guest');
const growthKey=()=> 'mushiverse-solo-growth-v1:'+(window.user?.id?'user:'+window.user.id:'guest');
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
function button(value,click,cls){
 const node=make('button',value,cls);node.type='button';
 node.addEventListener('click',()=>{if(node.isConnected&&!node.disabled)click();});return node;
}
function usable(card){return card&&typeof card.name==='string'&&card.name.length<=120&&Array.isArray(card.stats)&&card.stats.length===3&&card.stats.every(Number.isFinite)&&!isAssist(card);}
function validCards(cards){return [...new Map((Array.isArray(cards)?cards:[]).filter(usable).map(c=>[c.name,c])).values()].slice(0,500)}
export function mountBattleV1Preview(){
 if(window.mushiverseOpenBattlePreview||!document.querySelector('#mvBattleNav,#mvDuelOpen'))return;
 const dialog=make('dialog',undefined,'mvBattleV1Dialog');
 const body=make('div',undefined,'mvBattleV1Body');dialog.append(body);document.body.append(dialog);
 const duelArtCache=new Map();
 const track=createSoloBattleTrack({volume:()=>{try{const raw=localStorage.getItem('mushiverse-battle-volume');return raw===null?.55:Number(raw)*.72;}catch{return .55;}}});
 const startBattleMusic=()=>track.start();
 const stopBattleMusic=()=>track.stop({reset:true});
 // GPU first; keep the actual 3D model on devices with unavailable WebGL
 // by rendering it in a bounded software scene. Card art is last resort.
 let scene3d=null,visualMode='3d',visualFallback=false,preferSoftware=false;
 function disposeScene(){scene3d?.dispose();scene3d=null;}
 let config={},roster=[],opponents=[],selected=null,opponent=null,game=null,assist=false,phase='prep';
 let timer=null,resultAudioTimer=null,deadline=0,remaining=0,lastTickSeconds=null,impact=null,hand=null,cpuHand=null,pendingSkill=false,difficulty=1,played=false,reward=null;
 let storyStage=null,storyAward=null,storyBattleId=null,storySerial=0,openingMatchup=null;
 let audio=false,accountKey=null,search='',sort='power',rosterPage=0,demo=false,notice='',boss=false,progress=null,progressAward=null,progressFailed=false,manualTurns=0,tutorial=null,tutorialOwner=null;
 const lang=()=>config.locale?.()||document.documentElement.lang||'ja';
 const words=()=>battleCopy[lang()]||battleCopy.en;
 const tr=(ja,en)=>text(ja,en,lang());
 const matchupLabel=estimate=>estimate.advantage==='favorable'?tr('有利','Favorable'):estimate.advantage==='unfavorable'?tr('不利','Unfavorable'):tr('互角','Even');
 const titleFor=t=>t==='boss'?tr('ボス撃破','Boss slayer'):t==='streak3'?tr('3連勝','3-win streak'):tr('5連勝','5-win streak');
 const valid=()=>dialog.open&&accountKey===walletKey();
 const stopClock=()=>{clearTimeout(timer);timer=null;deadline=0;};
 // All battle deadlines measure elapsed foreground time, never wall-clock changes.
 const now=()=>globalThis.performance.now();
 // Motion duration changes only for physical pilot 3D impacts. The rules,
 // 10-second decision clock, immediate reveal and HP calculation are untouched.
 function visualImpactDuration(event,reduced=quietMotion()){
  if(reduced)return 550;
  const pilot=visualMode==='3d'&&game?pilotImpactDuration(game.player[0],game.cpu[0],event):null;
  return pilot??(event?.skillUsed?SPECIAL_IMPACT_MS:IMPACT_MS);
 }
 function mountPilotDust(arena,player,cpu,event){
  try{
  if(phase!=='impact'||quietMotion()||arena.dataset.visualMode!=='3d')return;
  const bursts=pilotDustPlan(player,cpu,event),canvas=arena.querySelector('.solo3dCanvas');
  if(!bursts.length||!canvas?.getBoundingClientRect||!arena.getBoundingClientRect||!globalThis.getComputedStyle)return;
  const box=canvas.getBoundingClientRect(),area=arena.getBoundingClientRect();
  const scale=Math.min(box.width/canvas.width,box.height/canvas.height);
  if(!(scale>0))return;
  // Object-fit contain and object-position match the renderer at real screen dimensions.
  const width=canvas.width*scale,height=canvas.height*scale,align=globalThis.getComputedStyle(canvas).objectPosition.split(/\s+/).map(x=>parseFloat(x)/100);
  const left=box.left-area.left+(box.width-width)*(Number.isFinite(align[0])?align[0]:.5);
  const top=box.top-area.top+(box.height-height)*(Number.isFinite(align[1])?align[1]:.5);
  const duration=visualImpactDuration(event),elapsed=Math.max(0,duration-(deadline?Math.max(0,deadline-now()):remaining));
  for(const plan of bursts){
   const card=plan.side==='player'?player:cpu,other=plan.side==='player'?cpu:player;
   const pose=groundedPilotPose(card,solo3dPose(plan.side,'impact',event,plan.sample,card,other));
   const [x,y]=pilotGroundPixel(pose.x,pose.y+.08,width,height,STAGE_CAMERA_Y,STAGE_GROUND_OFFSET,STAGE_VIEW_SCALE);
   const life=Math.min(230,Math.max(120,duration*(1-plan.t))),delay=duration*plan.t-elapsed;
   if(delay+life<=0)continue;
   const dust=make('i',undefined,'soloPilotDust');dust.setAttribute('aria-hidden','true');
   dust.style.left=(left+x)+'px';dust.style.top=(top+y)+'px';
   dust.style.animationDelay=delay+'ms';dust.style.animationDuration=life+'ms';
   dust.style.setProperty('--pilot-dust-scale',String(plan.scale));
   dust.style.setProperty('--pilot-dust-drift',(plan.side==='player'?-9:9)+'px');
   arena.append(dust);
  }
  }catch{/* Decorative effects must not interrupt a round. */}
 }

 function stopAudio(suspend=true){track.stop();stopBattleSfx({suspend});}
 function cleanup(suspendAudio=true,keepTrack=false){body.querySelector('.soloMythicFx')?.remove?.();disposeScene();stopClock();clearTimeout(resultAudioTimer);resultAudioTimer=null;stopBattleSfx({suspend:suspendAudio});if(!keepTrack)stopBattleMusic();game=null;phase='prep';impact=null;hand=null;cpuHand=null;pendingSkill=false;remaining=0;}
 dialog.addEventListener('close',()=>{if(!dialog.open){cleanup();duelArtCache.clear();document.dispatchEvent(new Event('mushiverse:battle-audio-close'));}});
 document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open&&!valid())dialog.close();});
 window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close();cleanup();});
 document.addEventListener('visibilitychange',()=>{
  if(!dialog.open)return;
  if(document.hidden){body.querySelector('.soloMythicFx')?.setAttribute('data-paused','true');if(deadline)remaining=Math.max(0,deadline-now());stopClock();try{scene3d?.pause();}finally{stopAudio();}}
  else if(valid()){try{scene3d?.resume();if(audio&&phase!=='result')startBattleMusic();render();}finally{beginClock();}}
 });
 document.addEventListener('mushiverse:language-changed',()=>{if(valid())render();});
 function enter(next,ms){stopClock();phase=next;remaining=ms;lastTickSeconds=null;render();beginClock();}
 function updateClock(){
  timer=null;
  if(!valid()||!game){stopClock();if(dialog.open&&game&&!valid())dialog.close();return;}
  if(document.hidden){if(deadline)remaining=Math.max(0,deadline-now());stopClock();return;}
  const ms=Math.max(0,deadline-now());
  if(ms===0){
   if(phase==='play'&&lastTickSeconds!==0){lastTickSeconds=0;try{if(audio)battleSfx('countdown',0,.85);}catch{}}
   advance();return;
  }
  // Schedule first: a failed optional DOM/audio update must not stop a round.
  timer=setTimeout(updateClock,Math.min(ms,(ms%1000)||1000));
  const seconds=Math.ceil(ms/1000);
  try{
   const el=body.querySelector('#mvBattleV1ChoiceTimer');
   if(el){el.textContent=words().seconds.replace('{n}',seconds);el.classList.toggle('mvBattleV1TimeLow',ms<=3000);}
   if(phase==='play'){if(audio&&lastTickSeconds!==null&&seconds<lastTickSeconds)battleSfx('countdown',0,.85);lastTickSeconds=seconds;}
  }catch{/* Optional visual/audio feedback must not stop the clock. */
  }
 }
 function beginClock(){
  if(!valid()||document.hidden||!game||!['ready','battle','play','impact'].includes(phase))return;
  if(!deadline){
   if(phase==='play'&&!cpuHand)cpuHand=chooseCpuHand(game,Math.random,difficulty);
   deadline=now()+remaining;
  }
  // CPU commits at round start, independently of the player's current hand.
  // Once both have committed, settle now rather than waiting out the limit.
  if(phase==='play'&&hand&&cpuHand){advance();return;}
  if(timer===null)updateClock();
 }
 function advance(){
  stopClock();
  if(!valid()||document.hidden)return;
  if(phase==='ready'){if(audio)battleSfx('select');enter('battle',BATTLE_MS);return;}
  if(phase==='battle'){enter('play',SOLO_TURN_MS);return;}
  if(phase==='play'){resolve();return;}
  if(phase==='impact'){
   impact=null;
   if(game.winner){phase='result';stopBattleMusic();render();resultAudioTimer=setTimeout(()=>{resultAudioTimer=null;if(phase==='result')stopBattleSfx();},1100);}
   else enter('play',SOLO_TURN_MS);
  }
 }
 function chooseOpponent(card){return storyStage?storyOpponent(storyStage,opponents):chooseSoloOpponent(card,opponents,{boss,difficulty});}
 function storyAvailable(){return !storyStage||['available','cleared'].includes(storyStageStatus(storyStage,readStoryProgress(localStorage,accountKey),readSoloProgress(localStorage,growthKey()).xp));}
 function stillOwnsSelected(){try{return !!selected&&(!config.stillOwned||config.stillOwned(selected.name)===true);}catch{return false;}}
 function canUseAssist(){try{return !config.canAssist||config.canAssist()===true;}catch{return false;}}
 function selectCard(card){if(!valid())return;selected=card;opponent=chooseOpponent(card);notice='';render();dialog.scrollTop=0;body.querySelector('.soloStepTitle')?.focus();}
 function start(){
  if(!valid()||!selected||!opponent||game&&phase!=='result')return;
  if(storyStage&&!storyAvailable()){notice=tr('この階層はまだ挑戦できません。','This stage is still locked.');cleanup();render();return;}
  if(!demo&&!stillOwnsSelected()){
   const removed=selected.name;cleanup();roster=roster.filter(c=>c.name!==removed);selected=null;opponent=null;
   notice=tr('所持情報が変わりました。別のカードを選んでね。','Ownership changed. Choose another card.');render();return;
  }
  if(assist&&!canUseAssist()){assist=false;config={...config,assistOwned:false};}
  cleanup(false,true); // Keep the battle-entry track and audio unlock, without restarting it.
  game=createSoloBattle(selected,opponent,{assist:assist&&config.assistOwned===true,boss});openingMatchup=soloNormalMatchup(selected,opponent,{assist:game.assist,boss});
  played=false;manualTurns=0;reward=null;progressAward=null;progressFailed=false;storyAward=null;
  storyBattleId=storyStage?(globalThis.crypto?.randomUUID?.()||'story-'+Date.now()+'-'+(++storySerial)+'-'+Math.random().toString(36).slice(2)):null;
  if(audio){startBattleMusic();battleSfx('battle-start');}
  enter('ready',READY_MS);dialog.scrollTop=0;
 }
 function back(){cleanup(false,true);if(audio&&!document.hidden)startBattleMusic();selected=null;opponent=null;demo=false;render();dialog.scrollTop=0;body.querySelector('.soloStepTitle')?.focus();}
 function openTutorial(){if(!valid()||game)return;tutorial=newTutorial();phase='tutorial';render();}
 function closeTutorial(){
  if(!valid())return;
  markTutorialSeen(localStorage,tutorialOwner);tutorial=null;phase='prep';render();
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
  const name=card.id??card.name,rarity=card.rarity;
  const cached=duelArtCache.get(side);
  if(cached?.name===name&&cached.rarity===rarity)return cached.art;
  const art=window.mushiverseCardArt?.(name,rarity,true);
  if(art)duelArtCache.set(side,{name,rarity,art});
  return art;
 }
 function previewCard(card,label,w,boost=false){
  const box=make('section',undefined,'soloCompare');
  box.dataset.side=label===w.you?'player':'cpu';
  box.append(make('strong',label,'soloCompareTitle'));
  if(!card){box.append(make('span',tr('カードを選ぶ','Choose a card')));return box;}
  const stats=soloCardStats(card),move=soloMove(card),profile=soloProfile(card);
  box.append(make('strong',card.name,'soloName'),make('span',card.rarity+' · Lv.'+stats.level+' · '+(lang()==='ja'?profile.ja:profile.en)));
  const art=duelArt(card,box.dataset.side);if(art)box.append(art);
  box.append(make('b',tr('つよさ','Power')+' '+stats.power,'soloPower'));
  const values=make('div',undefined,'soloCompareValues');
  for(const [key,value] of [['HP',stats.hp],[tr('攻撃','Attack'),stats.attack*(boost?2:1)],[tr('防御','Defense'),stats.defense*(boost?3:1)]]){
   const row=make('span');row.append(make('span',key),make('b',String(value)));values.append(row);
  }
  box.append(values,make('small',tr('必殺技','Special')+'：'+(lang()==='ja'?move.name:move.en),'soloMove'),make('small',(lang()==='ja'?move.effect.ja+' · '+move.effect.jaDetail:move.effect.en+' · '+move.effect.enDetail),'soloEffect'));
  return box;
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
      const choice=button(label,()=>{boss=value;render();});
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
   }
   const display=make('section',undefined,'solo3dOptions');
   display.append(make('small',tr('バトルの表示','Battle view')));
   const options=make('div',undefined,'solo3dChoices');
   for(const [mode,label] of [['3d',tr('3D（標準）','3D (default)')],['art',tr('軽量表示','Low-load card art')]]){
    const choose=button(label,()=>{visualMode=mode;visualFallback=false;preferSoftware=false;render();},'solo3dChoice');choose.dataset.mode=mode;choose.setAttribute('aria-pressed',String(visualMode===mode));options.append(choose);
   }
   display.append(options,make('small',tr('3Dを標準表示。描画に問題があれば軽量3Dを試し、それも使えない場合のみカード表示に戻ります。','3D is standard; light 3D is tried before card art recovery.')));body.append(display);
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
   row.dataset.rarity=c.rarity;
   row.setAttribute('aria-label',c.name+' '+c.rarity+' '+tr('つよさ','Power')+' '+stats.power+' Lv.'+stats.level);
   const thumb=make('span',undefined,'soloRosterThumb');
   const art=window.mushiverseCardArt?.(c.name,c.rarity);
   if(art){art.setAttribute('aria-hidden','true');thumb.append(art);}
   else thumb.append(make('span',tr('昆虫','Insect')));
   const caption=make('span',undefined,'soloRosterCaption');
   caption.append(make('strong',c.name,'soloRosterName'),make('small',c.rarity+' · Lv.'+stats.level+' · ×'+(c.copies||1),'soloRosterMeta'),make('b',tr('つよさ ','Power ')+stats.power,'soloPower'));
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
  box.append(make('h3',side==='player'?w.you:game.boss?'BOSS':'CPU'),make('strong',card.id,'mvBattleV1CardName'),make('small',card.rarity+' · '+tr('つよさ','Power')+' '+card.power));
  const hp=make('div',undefined,'rpsHp');hp.setAttribute('role','meter');hp.setAttribute('aria-label',card.id+' HP');hp.setAttribute('aria-valuemin','0');hp.setAttribute('aria-valuemax',String(card.maxHp));hp.setAttribute('aria-valuenow',String(card.hp));
  const fill=make('span');const ratio=card.hp/card.maxHp;fill.style.transform='scaleX('+ratio+')';hp.dataset.condition=ratio<=.25?'low':ratio<=.5?'mid':'high';hp.append(fill);
  if(impact&&((impact.outcome===1&&side==='cpu')||(impact.outcome===-1&&side==='player'))&&!quietMotion()){
   try{fill.animate?.([{transform:'scaleX('+Math.max(0,impact.before/card.maxHp)+')'},{transform:fill.style.transform}],{duration:420,easing:'ease-out'});}catch{}
  }
  box.append(hp,make('span','HP '+card.hp+' / '+card.maxHp,'rpsValue'));if(card.shield)box.append(make('small',tr('守護','Shield')+' −'+card.shield+'%','soloShield'));
  return box;
 }
 function fighter(card,side,hit,w,pose='idle',showArt=true){
  const node=make('div',undefined,'rpsCard');node.dataset.side=side;node.dataset.rarity=card.rarity;
  // The same accessible card and damage overlays are kept as the fallback.
  if(showArt){
   node.dataset.art='true';const art=duelArt(card,side);
   if(art)node.append(art);else node.append(make('span',card.id,'soloArtMissing'));
  }else{node.dataset.stageModel='true';node.setAttribute('aria-label',card.id);}

  if(hit){node.append(make('strong','−'+hit.damage,'rpsDamage'));if(hit.knockout)node.classList.add('rpsKnockout');}
  if(pose==='victory')node.classList.add('soloVictor');if(pose==='knockout')node.classList.add('soloDefeated');
  if(impact){const h=side==='player'?impact.playerHand:impact.cpuHand;const reveal=make('span',undefined,'rpsRevealedHand');reveal.append(battleHandArt(h));reveal.dataset.handShown=h;node.append(reveal);}
  return node;
 }
 function render(){
  const w=words();dialog.lang=battleCopy[lang()]?lang():'en';dialog.setAttribute('aria-label',w.title);
  body.replaceChildren();body.classList.toggle('mvBattleV1Playing',!!game);dialog.classList.toggle('soloBattleFocus',!!game);dialog.classList.toggle('soloPrepFocus',!game&&phase==='prep');body.dataset.phase=phase;
  const header=make('div',undefined,'mvBattleV1Top');header.append(make('h2',game?tr('ムシバース バトル','MUSHIVERSE BATTLE'):phase==='prep'?tr('バトル準備','Battle setup'):w.title));
  if(game||phase==='prep'||phase==='tutorial'){const mute=button(undefined,()=>{audio=!audio;setBattleAudioEnabled(audio);if(audio&&phase!=='result'){if(!document.hidden)startBattleMusic();battleSfx('select');}else stopAudio();render();},'rpsAudioToggle');mute.append(battleSoundArt(audio));mute.setAttribute('aria-label',w.sound);mute.setAttribute('aria-pressed',String(audio));header.append(mute);}
  header.append(button(w.close,()=>dialog.close()));body.append(header);
  if(!game){if(phase==='tutorial')tutorialScreen(w);else prepare(w);return;}
  const player=game.player[0],cpu=game.cpu[0];
  const status=make('div',undefined,'mvBattleV1TopStatus');status.append(make('span',w.turn+' '+(phase==='impact'||phase==='result'?game.turn:game.turn+1)));if(storyStage)status.append(make('span',tr('階層 ','Stage ')+storyStage.number+'/100'));
  if(openingMatchup){const badge=make('span',tr('相性：','Matchup: ')+matchupLabel(openingMatchup),'soloOpeningMatchup');badge.dataset.advantage=openingMatchup.advantage;badge.setAttribute('aria-label',tr('開始時の通常攻撃の相性：','Initial normal-attack matchup: ')+matchupLabel(openingMatchup));status.append(badge);}
  body.append(status);
  const panels=make('div',undefined,'mvBattleV1Panels');panels.append(hud(player,'player',w),hud(cpu,'cpu',w));body.append(panels);
  const middle=make('div',undefined,'rpsCenter'),arena=make('div',undefined,'rpsArena');arena.dataset.visualMode='art';if(game.boss)arena.dataset.boss='true';
  if(visualMode==='3d'){
   const options={player,cpu,assist:game.assist?{id:SERAPH,rarity:'LR',species:'butterfly'}:null,reducedMotion:quietMotion()};
   const event=phase==='result'?game.winner:impact,duration=visualImpactDuration(impact);
   function newScene(software){
    let candidate;
    const onFallback=()=>{
     if(scene3d!==candidate||!candidate)return;
     scene3d=null;
     if(software){visualMode='art';visualFallback=true;}else preferSoftware=true;
     queueMicrotask(()=>{if(valid()&&game)render();});
    };
    candidate=(software?createSoloSoftwareStage:createSolo3dStage)({...options,onFallback});return candidate;
   }
   let attemptedSoftware=false;
   if(!scene3d&&!preferSoftware){scene3d=newScene(false);if(!scene3d)preferSoftware=true;}
   if(!scene3d&&preferSoftware){attemptedSoftware=true;scene3d=newScene(true);}
   let shown=scene3d?.present(phase,event,duration,true)===true;
   // A context can be lost during present(), before its queued rerender.
   // Try the software scene immediately with the same committed round.
   if(!shown&&visualMode==='3d'&&!preferSoftware){disposeScene();preferSoftware=true;}
   if(!shown&&visualMode==='3d'&&preferSoftware&&!scene3d&&!attemptedSoftware){scene3d=newScene(true);shown=scene3d?.present(phase,event,duration,true)===true;}
   if(shown&&scene3d){
    arena.dataset.visualMode='3d';arena.dataset.renderer=scene3d.engine;arena.append(scene3d.canvas);
    const badge=make('span',scene3d.engine==='software'?tr('3D 軽量','3D Lite'):'3D','soloRendererTag');
    badge.setAttribute('aria-label',scene3d.engine==='software'?tr('軽量3Dモデル描画','Lightweight 3D model rendering'):tr('通常3Dモデル描画','3D model rendering'));arena.append(badge);
    if(game.assist){arena.dataset.mythic='true';if(phase==='impact'&&impact?.skillUsed&&impact?.outcome===1)arena.dataset.mythicBurst='true';const ally=make('span',tr('LR アルバセラフ · 助っ人','LR Alba Seraph · Assist'),'solo3dAssist');arena.append(ally);try{attachSoloMythicEffects(arena,{enabled:game.assist===true,phase,impact,reducedMotion:quietMotion(),locale:lang()});}catch{/* Optional visual only; the original assist label remains. */}}
   }else{disposeScene();visualMode='art';visualFallback=true;}
  }
  const target=impact?.outcome===1?'cpu':impact?.outcome===-1?'player':null;
  const pose=side=>phase==='result'?(game.winner===side?'victory':'knockout'):target===side?(impact.knockout?'knockout':'recoil'):target?(impact.skillUsed?'special':'strike'):'idle';
  const left=fighter(player,'player',target==='player'?impact:null,w,pose('player'),arena.dataset.visualMode==='art'),right=fighter(cpu,'cpu',target==='cpu'?impact:null,w,pose('cpu'),arena.dataset.visualMode==='art');arena.append(left,right);
  const versus=make('span','VS','soloVersusBadge');versus.setAttribute('aria-hidden','true');arena.append(versus);
  // Keep the clock within the actual battlefield, below the fighters. It
  // never competes with the upper HUD, hand controls or KO/readout.
  if(phase==='play'){
   const ms=deadline?Math.max(0,deadline-now()):remaining;
   const clock=make('span',w.seconds.replace('{n}',Math.ceil(ms/1000)),'mvBattleV1ChoiceTimer soloRoundTimer');
   clock.id='mvBattleV1ChoiceTimer';clock.setAttribute('role','timer');clock.classList.toggle('mvBattleV1TimeLow',ms<=3000);
   arena.append(clock);
  }

  if(game.assist){
   arena.dataset.assist='true';
   if(arena.dataset.visualMode==='art'&&(phase==='ready'||phase==='battle')){
    const aura=make('div',undefined,'soloMythicAura');
    try{const avatar=window.mushiverseCardArt?.(SERAPH,'LR',true);if(avatar)aura.append(avatar);}catch{}
    aura.append(make('span','ALBA SERAPH · ASSIST'));arena.append(aura);
   }
  }
  if(phase==='ready'||phase==='battle'){const word=make('strong',phase==='ready'?(game.boss?'BOSS READY':'READY'):'BATTLE','soloIntro');word.setAttribute('role','status');arena.append(word);}
  if(target){
   const attacker=target==='cpu'?player:cpu,move=soloMove(attacker);
   arena.dataset.target=target;arena.dataset.kind=impact.kind;arena.dataset.tier=attacker.rarity;arena.dataset.species=move.choreography;arena.dataset.attacker=target==='cpu'?'player':'cpu';arena.dataset.signature=String(move.signature);arena.style.setProperty?.('--solo-vfx-angle',(move.signature%360)+'deg');arena.style.setProperty?.('--solo-vfx-scale',String(.75+(move.signature%53)/100));
   if(impact.knockout)arena.dataset.knockout='true';
   const burst=make('i',undefined,'rpsImpact');burst.setAttribute('aria-hidden','true');
   if(arena.dataset.visualMode==='3d'&&pilotMotionIdentity(attacker)){
    arena.dataset.pilotMotion=pilotMotionIdentity(attacker);
    if(!quietMotion()){
     const duration=visualImpactDuration(impact),elapsed=Math.max(0,duration-(deadline?Math.max(0,deadline-now()):remaining));
     burst.style.animationDelay=(duration*PILOT_CONTACT_POINT-elapsed)+'ms';
    }
   }
   arena.append(burst);
   if(impact.skillUsed){const banner=make('strong',lang()==='ja'?move.name:move.en,'rpsSpecialBanner');arena.append(banner);}
   if(arena.dataset.visualMode==='art')animateStrike(target==='cpu'?left:right,target==='cpu'?right:left,target==='cpu'?1:-1,impact.skillUsed,move.choreography);
  }
  middle.append(arena);
  
  if(visualFallback){const fallback=make('p',tr('3D描画が利用できないためカード画像で対戦しています。','3D unavailable; continuing with card art.'),'solo3dFallback');fallback.setAttribute('role','status');middle.append(fallback);}
  if(game.assist)middle.append(make('p',tr('アルバセラフの加護：攻撃×2・防御×3','Alba Seraph assist: attack ×2 · defense ×3'),'soloAssistNotice'));
  if(impact){
   const readout=make('p',undefined,'rpsRoundReadout');readout.setAttribute('role','status');
   readout.textContent=impact.outcome===0?w.tie:(impact.outcome===1?w.you:game.boss?'BOSS':'CPU')+' · '+w.win+' / −'+impact.damage+(impact.knockout?' · KO':'');
   if(impact.effect){const actor=impact.outcome===1?player:cpu;readout.append(make('small',(lang()==='ja'?actor.effect.ja:actor.effect.en)+(impact.healed?' +'+impact.healed+' HP':''),'soloEffect'));}
   if(impact.blocked)readout.append(make('small',tr('守護で軽減 ','Shield blocked ')+impact.blocked,'soloShield'));
   // In portrait the 3D readout is a stadium caption, not a new layout row.
   // Keep card-art fallback and result layout unchanged.
   if(arena.dataset.visualMode==='3d'&&phase==='impact'&&globalThis.matchMedia?.('(orientation: portrait)').matches)arena.append(readout);
   else middle.append(readout);
  }
  if(phase==='result'){
   const won=game.winner==='player',totals={dealt:game.damageDealt||0,taken:game.damageTaken||0};
   const box=make('section',undefined,'rpsResult');box.dataset.verdict=won?'win':'loss';box.setAttribute('role','status');
   box.append(make('strong',won?(game.boss?'BOSS CLEAR':'VICTORY'):'DEFEAT'),make('p',won?w.victory:w.defeat),make('p',w.dealt+' '+totals.dealt+' · '+w.taken+' '+totals.taken));
   if(reward?.failed)box.append(make('p',w.failed));
   else if(won&&storyAward){box.append(make('strong',storyAward.complete?tr('100階層制覇！','All 100 stages cleared!'):tr(storyStage.number+'階クリア！','Stage '+storyStage.number+' clear!')),make('p','+'+storyAward.coins+tr(' ムシコイン（端末保存分）',' device MUSHI COIN')));}
   else if(won&&reward?.granted)box.append(make('p',w.coins));
   else if(won&&storyStage)box.append(make('p',tr('手動で半分以上のターンを選ぶと階層クリア・報酬を獲得できます。','Choose at least half of the turns manually to clear the stage and earn the reward.')));
   else if(demo||!played||manualTurns<Math.ceil(game.turn/2))box.append(make('p',tr('お試し・自動対戦は報酬なし','No reward for practice or automatic play')));
   if(progressAward){
    const xpBox=make('section',undefined,'soloXpResult');
    xpBox.append(make('strong','+'+progressAward.xp+' XP'),make('span',tr('バトルLv.','Battle Lv.')+progressAward.previousLevel+' → '+progressAward.level),make('span',tr('連勝ボーナス・ボスボーナス ','Streak/boss bonus ')+progressAward.bonus+' XP'),make('span',tr('昆虫熟練度 ','Insect mastery ')+'+'+progressAward.cardXp+' XP · Lv.'+progressAward.mastery));
    if(progressAward.newTitles.length)xpBox.append(make('b',tr('称号獲得！ ','New title! ')+progressAward.newTitles.map(titleFor).join(' · ')));
    box.append(xpBox);
   }else if(progressFailed)box.append(make('p',tr('経験値を保存できませんでした。','Could not save practice XP.')));
   else if(!demo&&played&&manualTurns<Math.ceil(game.turn/2))box.append(make('small',tr('手動選択が半分以上で経験値がもらえるよ。','Choose at least half the turns manually to earn XP.')));

   box.append(button(w.again,start,'rpsPrimary'),button(tr('カードを選び直す','Choose another card'),back));
   if(storyStage){
    const next=STORY_STAGES[storyStage.number];
    if(storyAward&&next&&storyStageStatus(next,readStoryProgress(localStorage,accountKey),progress?.xp??0)==='available'){
      box.append(button(tr('次の階層へ','Next stage'),()=>{cleanup();storyStage=next;boss=next.boss;difficulty=Math.min(3,Math.floor((next.number-1)/25));opponent=chooseOpponent(selected);render();},'rpsPrimary'));
    }
    box.append(button(tr('階層一覧へ戻る','Return to stage list'),()=>dialog.close()));
   }
   middle.append(box);
  }
  body.append(middle);
  if(arena.dataset.visualMode==='3d')scene3d?.refresh();
  if(phase==='result')return;
  const footer=make('div',undefined,'rpsControls soloDuelControls');
  const playerReady=player.gauge>=100,cpuReady=cpu.gauge>=100;
  const playerSpecial=!!impact?.skillUsed&&impact.outcome===1,cpuSpecial=!!impact?.skillUsed&&impact.outcome===-1;
  const groups=make('div',undefined,'soloDuelHands');
  const own=make('section',undefined,'soloHandSide');own.dataset.side='player';
  const foe=make('section',undefined,'soloHandSide');foe.dataset.side='cpu';
  own.append(make('strong',tr('あなた','You'),'soloHandSideLabel'));
  foe.append(make('strong',game.boss?'BOSS':tr('あいて','Opponent'),'soloHandSideLabel'));
  const move=soloMove(player);
  const skillLabel=playerSpecial?tr('必殺技 発動！','SPECIAL!'):pendingSkill?tr('必殺技 セット済み','Special armed'):playerReady?tr('必殺技 OK！','Special READY'):tr('必殺技 ','Special ')+player.gauge+'%';
  const skill=button(skillLabel,()=>{pendingSkill=!pendingSkill;render();},'rpsSkill soloSideSkill');
  skill.disabled=phase!=='play'||!playerReady||!!hand;skill.setAttribute('aria-pressed',String(pendingSkill));
  skill.setAttribute('aria-label',skillLabel+' · '+(lang()==='ja'?move.name+'：'+move.effect.jaDetail:move.en+': '+move.effect.enDetail));
  skill.dataset.ready=String(playerReady||playerSpecial);skill.dataset.fired=String(playerSpecial);
  skill.style.setProperty?.('--solo-charge-ratio',String((playerSpecial?100:Math.max(0,Math.min(100,Number(player.gauge)||0)))/100));own.append(skill);
  const enemyLabel=cpuSpecial?tr('必殺技 発動！','SPECIAL!'):cpuReady?tr('必殺技 OK！','Special READY'):tr('必殺技 ','Special ')+cpu.gauge+'%';
  const enemySkill=make('span',enemyLabel,'soloSideSkill soloCpuSkill');
  enemySkill.dataset.ready=String(cpuReady||cpuSpecial);enemySkill.dataset.fired=String(cpuSpecial);
  enemySkill.style.setProperty?.('--solo-charge-ratio',String((cpuSpecial?100:Math.max(0,Math.min(100,Number(cpu.gauge)||0)))/100));foe.append(enemySkill);
  const hands=make('div',undefined,'mvBattleV1Hands');
  const enemyHands=make('div',undefined,'soloFoeHands');
  enemyHands.setAttribute('role','group');enemyHands.setAttribute('aria-label',tr('相手のじゃんけん（結果は同時公開）','Opponent hands (revealed together)'));
  for(const value of HANDS){
   const key=button(w[value],()=>{
    if(!valid()||document.hidden||phase!=='play'||hand||!deadline||now()>=deadline)return;
    hand=lockSoloHand(hand,value);
    try{if(audio){startBattleMusic();battleSfx('rps-'+value);}}catch{/* Sound cannot delay a committed choice. */}
    if(cpuHand){advance();return;}
    try{render();}finally{beginClock();}
   });
   key.prepend(battleHandArt(value));key.dataset.hand=value;key.disabled=phase!=='play'||!!hand;
   const picked=(impact?.playerHand??hand)===value;
   key.setAttribute('aria-pressed',String(picked));key.dataset.revealed=String(!!impact&&picked);
   key.dataset.special=String(playerSpecial&&picked);hands.append(key);
   // Never read cpuHand here. Only the settled round may reveal a CPU choice.
   const shown=impact?.cpuHand===value;
   const icon=make('span',undefined,'soloCpuHand');icon.dataset.cpuOption=value;
   icon.dataset.revealed=String(shown);icon.dataset.special=String(cpuSpecial&&shown);
   icon.setAttribute('aria-label',w[value]+(shown?tr('（出した手）',' (revealed)'):''));
   icon.append(battleHandArt(value),make('small',w[value]));enemyHands.append(icon);
  }
  own.append(hands);foe.append(enemyHands);groups.append(own,foe);footer.append(groups);
  const message=impact?tr('ふたりの手を公開！','Both hands revealed!'):hand?tr('手を決めたよ！ 相手の確定を待とう。','Hand locked. Waiting for the opponent.'):phase==='play'&&playerReady&&!pendingSkill?tr('必殺技を押してから、手をえらぼう！','Tap special, then choose your hand!'):phase==='play'?tr('自分のグー・チョキ・パーをえらぼう！','Choose your hand!'):tr('まもなくスタート！','Starting soon!');
  const prompt=make('p',message,'soloHandPrompt');
  prompt.setAttribute('role','status');
  // Read the instruction before the touch targets on tall portrait screens.
  // Keep DOM and visual order aligned for assistive technology.
  if(arena.dataset.visualMode==='3d'&&globalThis.matchMedia?.('(orientation: portrait) and (min-height: 721px)').matches)footer.prepend(prompt);
  else footer.append(prompt);
  body.append(footer);
  mountPilotDust(arena,player,cpu,impact);
 }
 function resolve(){
  if(!valid()||phase!=='play'||game.winner)return;
  const automatic=!hand;
  const chosen=hand||HANDS[Math.floor(Math.random()*HANDS.length)],foe=cpuHand||chooseCpuHand(game,Math.random,difficulty);
  game=resolveSoloRound(game,chosen,foe,{special:pendingSkill&&!automatic,cpuSkill:game.cpu[0].gauge>=100,automatic});
  played ||= !automatic;if(!automatic)manualTurns++;hand=null;cpuHand=null;pendingSkill=false;impact=game.history.at(-1);
  if(game.winner&&played&&!demo&&selected&&!selected.loan&&stillOwnsSelected()){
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
    }else if(manualEnough){const granted=saveWinReward(accountKey);reward={granted,failed:!granted};}
   }
   if(manualEnough&&(!storyStage||game.winner==='cpu'||storyAward))try{
    const key=growthKey(),award=awardSoloProgress(readSoloProgressForWrite(localStorage,key),{winner:game.winner,boss:game.boss,cardName:selected.name,eligible:true,storyXp:storyAward?.xp});
    localStorage.setItem(key,JSON.stringify(award.next));progress=award.next;progressAward=award;
   }catch{progressFailed=true;}
   if(storyStage||progressAward)document.dispatchEvent(new Event('mushiverse:story-progress'));
  }
  const reduced=quietMotion(),impactDuration=visualImpactDuration(impact,reduced);
  if(audio)for(const cue of officialBattleAudioCues(impact,{durationMs:impactDuration,reduced,assisted:game.assist}))battleSfx(cue.kind,cue.delay,cue.level);
  enter('impact',impactDuration);
 }
 window.mushiverseOpenBattlePreview=(owned=[],options={})=>{
  if(dialog.open)return;
  cleanup();visualMode='3d';visualFallback=false;preferSoftware=false;config=options;roster=validCards(owned).filter(c=>!c.loan);opponents=validCards(options.opponents??options.deck);
  if(!opponents.length)return;
  selected=null;opponent=null;assist=false;demo=false;notice='';search='';sort='power';rosterPage=0;boss=false;progressAward=null;progressFailed=false;progress=readSoloProgress(localStorage,growthKey());
  storyStage=storyStageById(options.storyStageId);storyAward=null;storyBattleId=null;accountKey=walletKey();
  if(options.storyStageId&&(!storyStage||!storyAvailable())){storyStage=null;return;}
  boss=storyStage?.boss===true;
  difficulty=storyStage?Math.min(3,Math.floor((storyStage.number-1)/25)):Number.isInteger(options.difficulty)?Math.max(0,Math.min(3,options.difficulty)):1;
  audio=options.music!==false&&battleAudioEnabled();tutorialOwner=window.user?.id??null;tutorial=newTutorial();if(!tutorialSeen(localStorage,tutorialOwner))phase='tutorial';
  try{dialog.showModal();document.dispatchEvent(new Event('mushiverse:battle-audio-open'));if(audio&&!document.hidden)startBattleMusic();render();dialog.scrollTop=0;}catch(error){if(dialog.open)dialog.close();cleanup();throw error;}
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
}
