import {BATTLE_MODES,HANDS,damageTotals,resolveTurn} from './battle-modes-engine.mjs';
import {startSingleCardBattle,startTeamBattle,chooseCpuHand} from './battle-modes-adapter.mjs';
import {insectPortrait} from './battle-insect-mesh.mjs';
import {battleCopy} from './battle-rps-copy.js';
import {animateStrike,quietMotion,IMPACT_MS,SPECIAL_IMPACT_MS,battleCueTiming} from './battle-motion.js';
import {battleSfx,stopBattleSfx} from './battle-sfx.mjs';
import {specialMoveFor} from './battle-special-moves.mjs';

const WIN_COINS=3;
const walletKey=()=> 'mushiverse-v77-game:'+(window.user?.id?'user:'+window.user.id:'guest');
function saveWinReward(key){
  if(key!==walletKey())return false;
  try{
    const saved=JSON.parse(localStorage.getItem(key)??'{}');
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return false;
    const balance=Number(saved.coins??0);
    if(!Number.isSafeInteger(balance)||balance<0||balance>Number.MAX_SAFE_INTEGER-WIN_COINS)return false;
    localStorage.setItem(key,JSON.stringify({...saved,coins:balance+WIN_COINS}));
  }catch{return false;}
  document.dispatchEvent(new Event('mushiverse:local-battle-coins'));
  document.dispatchEvent(new Event('mushiverse:coin-reward'));
  return true;
}

const symbols={rock:'✊',scissors:'✌',paper:'✋'};
const types=['charge','shell','dash','platinum'];
const choiceMs=10000;
const insectMove=card=>{
  let species=card?.species||'';
  if(!species){try{species=window.mushiverseOriginalCard?.(card?.id)?.slug||'';}catch{/* Optional catalog lookup must not interrupt a battle. */}}
  return specialMoveFor({...card,species});
};
function make(tag,text,cls){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function button(text,click,cls){
  const node=make('button',text,cls);node.type='button';
  node.addEventListener('click',()=>{if(node.isConnected&&!node.disabled)click();});
  return node;
}
function choice(label,active,fn){
  const b=button(label,fn);b.setAttribute('aria-pressed',String(active));return b;
}
const alive=team=>team.findIndex(c=>c.hp>0);
const remaining=team=>team.filter(c=>c.hp>0).length;
function shuffled(cards){
  const copy=cards.slice();
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
  return copy;
}
export function mountBattleV1Preview(){
  if(window.mushiverseOpenBattlePreview || !document.querySelector('#mvBattleNav,#mvDuelOpen'))return;
  const dialog=make('dialog',undefined,'mvBattleV1Dialog');
  const body=make('div',undefined,'mvBattleV1Body');
  dialog.append(body);document.body.append(dialog);
  let config={},roster=[],deck=[],selected=0,size=2,difficulty=1,mode=BATTLE_MODES.STRATEGY;
  let game=null,impact=null,pendingSkill=false,played=false,reward=null,accountKey=null;
  let deadline=0,secondsLeft=choiceMs,clock=null,animation=null,audio=false,haptics=false,cpuLockedHand=null;
  const lang=()=>config.locale?.()||document.documentElement.lang||'ja';
  const words=()=>battleCopy[lang()]||battleCopy.en;
  const valid=()=>dialog.open&&accountKey===walletKey();
  const sound=()=>window.mushiverseDuelSound;
  function stopClock(){clearTimeout(clock);clock=null;deadline=0;}
  function cleanup(){
    stopClock();clearTimeout(animation);animation=null;impact=null;game=null;
    sound()?.stop();stopBattleSfx();
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)cleanup();});
  document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open&&!valid())dialog.close();});
  window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close();cleanup();});
  function updateClock(){
    if(!valid()||document.hidden||!game||game.winner||impact){stopClock();return;}
    const ms=Math.max(0,deadline-Date.now());
    const text=body.querySelector('#mvBattleV1ChoiceTimer');
    if(text){text.textContent=words().seconds.replace('{n}',Math.ceil(ms/1000));text.classList.toggle('mvBattleV1TimeLow',ms<=3000);}
    if(ms===0){submit(null,true);return;}
    clock=setTimeout(updateClock,(ms%1000)||1000);
  }
  function beginClock(){
    if(deadline||document.hidden||!game||game.winner||impact||!valid())return;
    if(!cpuLockedHand)cpuLockedHand=chooseCpuHand(game,Math.random,difficulty);
    deadline=Date.now()+secondsLeft;updateClock();
  }
  document.addEventListener('visibilitychange',()=>{
    if(!dialog.open)return;
    if(document.hidden){
      if(deadline)secondsLeft=Math.max(0,deadline-Date.now());
      stopClock();
      if(impact){clearTimeout(animation);animation=null;impact=null;}
      sound()?.stop();stopBattleSfx();
    }else if(valid())render();
  });
  document.addEventListener('mushiverse:language-changed',()=>{if(valid())render();});
  function exitToDeck(){const back=config.returnToDeck;dialog.close();back?.();}
  function start(){
    if(!valid()||!deck.length)return;
    cleanup();reward=null;played=false;pendingSkill=false;secondsLeft=choiceMs;cpuLockedHand=null;
    game=size>1?startTeamBattle(deck,shuffled(deck),mode):
      startSingleCardBattle((roster.length?roster:deck)[selected],deck[deck.length-1],mode);
    if(audio)sound()?.start();
    render();body.querySelector('[data-hand]')?.focus({preventScroll:true});
  }
  function prepare(w){
    const formats=make('div',undefined,'rpsChoices');
    // Classic one-insect battle is the player-facing default; keep legacy team logic isolated for compatibility.
    formats.append(make('strong',w.single));
    body.append(formats);
    const prep=make('section',undefined,'mvBattlePrep');
    if(size>1){
      prep.append(make('h3',w.deck));
      const list=make('ol',undefined,'rpsLineup');
      for(const card of deck)list.append(make('li',card.name+(card.loan?' · '+w.loan:'')));
      prep.append(list,make('p',w.koRule.replace('{n}',size===3?2:size)),make('p',w.practiceReward));
    }else{
      const candidates=roster.length?roster:deck;
      const label=make('label',w.lead),select=make('select');
      candidates.forEach((c,i)=>{const option=make('option',c.name);option.value=String(i);select.append(option);});
      select.value=String(selected);
      select.onchange=()=>{selected=Number(select.value);render();body.querySelector('.mvBattlePrep select')?.focus();};
      label.append(select);
      const c=candidates[selected],stats=startSingleCardBattle(c,deck.at(-1),mode).player[0];
      prep.append(label,make('p',w.attack+' '+stats.attack+' · HP '+stats.hp+(c.duplicateLevel?' · '+w.boost+'＋'+c.duplicateLevel:'')),
        make('p',w.boostRule),make('p',w.singleReward));
    }
    body.append(prep,button(size>1?w.startTeam.replace('{n}',size):w.start1,start,'rpsPrimary'));
    const settings=make('div',undefined,'rpsChoices');
    settings.append(choice(w.classic,mode===BATTLE_MODES.CLASSIC,()=>{mode=BATTLE_MODES.CLASSIC;render();}),
      choice(w.strategy,mode===BATTLE_MODES.STRATEGY,()=>{mode=BATTLE_MODES.STRATEGY;render();}));
    const cpu=make('label',w.difficulty+' '),select=make('select');
    [w.easy,w.normal,w.hard,w.master].forEach((name,i)=>{const o=make('option',name);o.value=String(i);select.append(o);});
    select.value=String(difficulty);select.onchange=()=>{difficulty=Number(select.value);};cpu.append(select);
    const fx=make('div',undefined,'rpsChoices');
    fx.append(choice(w.sound,audio,()=>{audio=!audio;if(audio){battleSfx('select');if(game)sound()?.start();}else{sound()?.stop();stopBattleSfx();}render();}),choice(w.vibration,haptics,()=>{haptics=!haptics;render();}));
    body.append(settings,make('p',w.modeHint),cpu,fx,button('‹ '+w.edit,exitToDeck));
  }
  function hud(team,idx,side,w,hit){
    const card=team[idx],title=side==='player'?w.you:'CPU',panel=make('section',undefined,'mvBattleV1Panel');
    panel.dataset.side=side;
    panel.append(make('h3',title+' · '+remaining(team)+'/'+team.length),make('strong',card.id,'mvBattleV1CardName'));
    if(team.length===3){
      const knockedOut=team.filter(fighter=>fighter.hp<=0).length;
      const tally=make('div',undefined,'rpsKoTally');
      tally.setAttribute('aria-label',title+' · KO '+knockedOut+' / 2');
      tally.append(make('span','KO '+knockedOut+'/2','rpsKoLabel'));
      for(let n=0;n<2;n++){
        const mark=make('i');mark.dataset.filled=String(n<knockedOut);
        mark.setAttribute('aria-hidden','true');tally.append(mark);
      }
      panel.append(tally);
    }
    const hp=make('div',undefined,'rpsHp');
    hp.setAttribute('role','meter');hp.setAttribute('aria-label',title+' HP');
    hp.setAttribute('aria-valuemin','0');hp.setAttribute('aria-valuemax',card.maxHp);hp.setAttribute('aria-valuenow',card.hp);
    const fill=make('span');const ratio=card.hp/card.maxHp;
    fill.style.transform='scaleX('+ratio+')';hp.dataset.condition=ratio<=.25?'low':ratio<=.5?'mid':'high';hp.append(fill);
    if(hit&&!quietMotion()&&Number.isFinite(hit.before)&&card.maxHp>0){
      // HUD is rebuilt each round; animate explicitly from the pre-hit HP.
      // CSS transitions alone cannot animate a newly inserted element.
      try{fill.animate?.([{transform:'scaleX('+Math.max(0,Math.min(1,hit.before/card.maxHp))+')'},{transform:fill.style.transform}],{duration:420,easing:'cubic-bezier(.18,.7,.22,1)'});}catch{/* Keep static HP visible. */}
    }
    panel.append(hp,make('span','HP '+card.hp+' / '+card.maxHp,'rpsValue'));
    const move=insectMove(card);
    const moveName=make('span',lang().startsWith('ja')?move.name:move.en,'rpsSpecialName');
    moveName.title=move.description;
    panel.append(moveName);
    const gauge=make('div',undefined,'rpsGauge');
    const label=make('span',w.special+' '+card.gauge+'%'),bar=make('span',undefined,'rpsGaugeFill');
    bar.style.transform='scaleX('+card.gauge/100+')';gauge.append(bar,label);
    if(mode===BATTLE_MODES.STRATEGY)panel.append(gauge);
    if(team.length>1){
      // Always show HP for all three insects, including the two reserves.
      const rosterHp=make('div',undefined,'rpsTeamHp');
      rosterHp.setAttribute('aria-label',title+' · '+w.reserve+' HP');
      team.forEach((fighter,i)=>{
        const row=make('div',undefined,'rpsTeamHpRow');
        row.dataset.state=fighter.hp<=0?'out':i===idx?'active':'ready';
        const name=make('span',(i+1)+'. '+fighter.id,'rpsTeamHpName');
        const fighterMove=insectMove(fighter);
        name.title=fighter.id+' · '+(lang().startsWith('ja')?fighterMove.name:fighterMove.en);
        name.setAttribute('aria-label',name.title);
        const track=make('div',undefined,'rpsTeamHpTrack');
        track.setAttribute('role','meter');
        track.setAttribute('aria-label',title+' · '+fighter.id+' HP');
        track.setAttribute('aria-valuemin','0');
        track.setAttribute('aria-valuemax',String(fighter.maxHp));
        track.setAttribute('aria-valuenow',String(fighter.hp));
        const percent=fighter.maxHp>0?Math.max(0,Math.min(1,fighter.hp/fighter.maxHp)):0;
        track.dataset.condition=percent<=.25?'low':percent<=.5?'mid':'high';
        const bar=make('span');bar.style.transform='scaleX('+percent+')';track.append(bar);
        if(hit&&i===idx&&!quietMotion()&&Number.isFinite(hit.before)&&fighter.maxHp>0){
          const previous=Math.max(0,Math.min(1,hit.before/fighter.maxHp));
          try{bar.animate?.([{transform:'scaleX('+previous+')'},{transform:bar.style.transform}],
            {duration:420,easing:'cubic-bezier(.18,.7,.22,1)'});}catch{/* Keep static reserve HP visible. */}
        }
        const value=make('span',fighter.hp+'/'+fighter.maxHp,'rpsTeamHpValue');
        row.append(name,track,value);rosterHp.append(row);
      });
      panel.append(rosterHp);
    }
    return panel;
  }
  function fighter(card,side,hit,entered,w){
    const portrait=make('div',undefined,'rpsCard');
    portrait.dataset.side=side;portrait.dataset.rarity=card.rarity;
    if(entered)portrait.classList.add('rpsSwitch');
    if(hit?.knockout && hit.outcome!==0)portrait.classList.add('rpsKnockout');
    try{
      const picture=window.mushiverseCardArt?.(card.id,card.rarity);
      if(picture){picture.setAttribute('aria-hidden','true');portrait.append(picture);}
    }catch{/* Optional card artwork must not prevent a battle turn. */}
    try{
      const model=insectPortrait(card,side);
      if(model)portrait.append(model);
    }catch{/* Keep the card and HP UI usable if canvas rendering fails. */}
    portrait.append(make('span',card.rarity,'rpsRarity'));
    if(hit)portrait.append(make('strong','−'+hit.damage,'rpsDamage'));
    else if(entered)portrait.append(make('small',w.switch,'rpsTag'));
    return portrait;
  }
  function describe(event,w){
    const a=event.outcome===1?game.player[event.playerIndex]:game.cpu[event.cpuIndex];
    const outcome=event.outcome===0?w.tie:event.outcome>0?w.win:w.loss;
    const skill=event.skillUsed?' · '+a.id+' / '+(lang().startsWith('ja')?insectMove(a).name:insectMove(a).en):'';
    return [w.turn+' '+event.turn,w.you+' '+w[event.playerHand]+' / CPU '+w[event.cpuHand],
      outcome+(event.outcome?' · '+w[event.kind]+' −'+event.damage:'')+skill+(event.knockout?' · '+w.out:'')+(event.automatic?' · '+w.auto:'')].join(' · ');
  }
  function result(w){
    const won=game.winner==='player',totals=damageTotals(game);
    const box=make('section',undefined,'rpsResult');box.dataset.verdict=won?'win':'loss';box.setAttribute('role','status');
    box.append(make('strong',won?'VICTORY':'DEFEAT'),make('h3',won?w.victory:w.defeat),make('p',size===1?(won?w.win:w.loss):(won?w.reasonWin:w.reasonLoss)),
      make('p',w.dealt+' '+totals.dealt+' · '+w.taken+' '+totals.taken+' · '+w.turns+' '+game.turn));
    if(reward?.failed)box.append(make('p',w.failed));
    else if(!played)box.append(make('p',w.autoReward));
    else if(size===1&&won)box.append(make('p',w.coins));
    else if(size>1){
      const awards=reward?.awards||[];
      box.append(make('p',w.xp+' +'+awards.reduce((sum,row)=>sum+row.earned,0)+' XP'));
      if(!awards.length)box.append(make('p',w.noXp));
      for(const r of awards)box.append(make('p',r.name+' · +'+r.earned+' XP · Lv '+r.level+(r.form>r.previousForm?' · '+(r.form===2?w.awakened:w.evolved):'')));
    }
    const actions=make('div',undefined,'rpsChoices');
    actions.append(button(w.again,start,'rpsPrimary'),button(w.edit,exitToDeck));
    box.append(actions);return box;
  }
  function render(){
    const w=words(),last=game?.history.at(-1);
    const logOpen=body.querySelector('.rpsLog')?.open||false;
    const focused=document.activeElement?.dataset?.hand;
    dialog.lang=battleCopy[lang()]?lang():'en';dialog.setAttribute('aria-label',w.title);
    body.replaceChildren();body.classList.toggle('mvBattleV1Playing',!!game);
    const header=make('div',undefined,'mvBattleV1Top');
    header.append(make('h2',w.title));
    if(game){
      const mute=button(audio?'🔊':'🔇',()=>{
        audio=!audio;
        if(audio){sound()?.start();battleSfx('select');}
        else{sound()?.stop();stopBattleSfx();}
        render();
      },'rpsAudioToggle');
      mute.setAttribute('aria-label',w.sound+' · '+(audio?'ON':'OFF'));
      mute.setAttribute('aria-pressed',String(audio));
      header.append(mute);
    }
    header.append(button(w.close,()=>dialog.close()));body.append(header);
    if(!game){prepare(w);return;}
    const status=make('div',undefined,'mvBattleV1TopStatus');
    status.append(make('span',w.turn+' '+(game.winner||impact?game.turn:game.turn+1),'mvBattleV1Status'));
    if(!game.winner&&!impact){
      const timer=make('span',w.seconds.replace('{n}',Math.ceil((deadline?Math.max(0,deadline-Date.now()):secondsLeft)/1000)),'mvBattleV1ChoiceTimer');
      timer.id='mvBattleV1ChoiceTimer';timer.setAttribute('role','timer');timer.title=w.timeout;status.append(timer);
    }
    const lineup=[game.player,game.cpu];
    const indices=lineup.map((team,i)=>impact?(i===0?impact.playerIndex:impact.cpuIndex):alive(team)<0?team.length-1:alive(team));
    const sides=['player','cpu'],panels=make('div',undefined,'mvBattleV1Panels'),arena=make('div',undefined,'rpsArena');
    const target=impact?.outcome===1?1:impact?.outcome===-1?0:-1;
    const art=lineup.map((team,i)=>{
      const card=team[indices[i]],hit=target===i?impact:null;
      panels.append(hud(team,indices[i],sides[i],w,hit));
      const entered=last?.knockout&&!impact&&indices[i]>(i===0?last.playerIndex:last.cpuIndex);
      const sameDefender=last?.damage && (last.outcome===1?1:0)===i && indices[i]===(i===0?last.playerIndex:last.cpuIndex);
      const portrait=fighter(card,sides[i],hit||(sameDefender?last:null),entered,w);
      if(last && indices[i]===(i===0?last.playerIndex:last.cpuIndex)){
        const hand=i===0?last.playerHand:last.cpuHand;
        const reveal=make('span',symbols[hand],'rpsRevealedHand');
        reveal.dataset.handShown=hand;reveal.setAttribute('aria-hidden','true');portrait.append(reveal);
      }
      return portrait;
    });
    arena.append(...art);
    if(target!==-1){
      if(impact.knockout)arena.dataset.knockout='true';
      arena.dataset.kind=impact.kind;arena.dataset.target=sides[target];arena.dataset.tier=lineup[1-target][indices[1-target]].rarity;
      if(impact.skillUsed){
        const attacker=lineup[1-target][indices[1-target]];
        const move=insectMove(attacker);
        arena.dataset.move=types[attacker.trait];
        arena.dataset.species=move.choreography;
        arena.dataset.attacker=sides[1-target];
        arena.dataset.signature=String(move.signature);
        const banner=make('strong',lang().startsWith('ja')?move.name:move.en,'rpsSpecialBanner');
        banner.setAttribute('aria-hidden','true');arena.append(banner);
      }
      const burst=make('i',undefined,'rpsImpact');burst.setAttribute('aria-hidden','true');arena.append(burst);
      animateStrike(art[1-target],art[target],target===1?1:-1,impact.skillUsed);
    }
    if(last){
      const strip=make('section',undefined,'rpsRoundReadout');
      const victor=last.outcome===0?w.tie:(last.outcome===1?w.you:'CPU')+' · '+w.win;
      strip.append(make('strong',victor),make('span',w.turn+' '+last.turn+' · '+w.you+' '+w[last.playerHand]+' ／ CPU '+w[last.cpuHand]));
      if(last.outcome){
        const victim=last.outcome===1?game.cpu[last.cpuIndex]:game.player[last.playerIndex];
        strip.append(make('b',victim.id+'  −'+last.damage+'  ·  HP '+last.after+'/'+victim.maxHp));
      }
      panels.append(strip);
    }
    body.append(status,panels);
    const middle=make('div',undefined,'rpsCenter');
    if(game.winner&&!impact)middle.append(result(w));
    middle.append(arena);
    if(last?.damage && !impact){
      const hit=make('div',undefined,'rpsHitSummary');
      hit.setAttribute('aria-hidden','true');
      hit.append(make('span',(last.outcome===1?'CPU':w.you)+' · HP'),make('strong','−'+last.damage));
      middle.append(hit);
    }
    const line=make('p',last?describe(last,w):w.timeout,'mvBattleV1Last');line.setAttribute('role','status');middle.append(line);
    if(last){
      const log=make('details',undefined,'rpsLog');log.open=logOpen;
      log.append(make('summary',w.log+' · '+game.turn));
      const entries=make('ol');for(const event of [...game.history].reverse())entries.append(make('li',describe(event,w)));
      log.append(entries);middle.append(log);
    }
    body.append(middle);
    if(game.winner&&!impact)return;
    const footer=make('div',undefined,'rpsControls');
    const mine=game.player[indices[0]];
    if(mode===BATTLE_MODES.STRATEGY){
      const move=insectMove(mine);
      const moveLabel=lang().startsWith('ja')?move.name:move.en;
      const skill=choice('✦ '+moveLabel+' · '+mine.gauge+'%',pendingSkill,()=>{pendingSkill=!pendingSkill;render();body.querySelector('.rpsSkill')?.focus({preventScroll:true});});
      skill.className='rpsSkill';skill.disabled=!!impact||mine.gauge<100;
      skill.setAttribute('aria-label',w.special+' · '+mine.id+' · '+moveLabel+' '+mine.gauge+'%');footer.append(skill);
    }
    const hands=make('div',undefined,'mvBattleV1Hands');
    for(const hand of HANDS){
      const key=button(w[hand],()=>{if(audio)battleSfx('select');submit(hand);});
      key.prepend(make('span',symbols[hand],'rpsHandIcon'));key.dataset.hand=hand;key.disabled=!!impact;hands.append(key);
    }
    footer.append(hands);body.append(footer);beginClock();
    if(focused&&!impact)body.querySelector('[data-hand="'+focused+'"]')?.focus({preventScroll:true});
  }
  function submit(hand,automatic=false){
    if(!valid()||document.hidden||!game||game.winner||impact)return;
    automatic ||= !!deadline && Date.now()>=deadline;
    if(automatic)hand=HANDS[Math.floor(Math.random()*HANDS.length)];
    const lockedOpponent=cpuLockedHand||chooseCpuHand(game,Math.random,difficulty);
    stopClock();secondsLeft=choiceMs;cpuLockedHand=null;
    const opponent=game.player.find(card=>card.hp>0),cpu=game.cpu.find(card=>card.hp>0);
    const cpuSkill=cpu?.gauge===100&&(difficulty!==0||opponent?.hp>cpu.attack);
    game=resolveTurn(game,hand,lockedOpponent,{difficulty,playerSkill:pendingSkill&&!automatic,automatic,cpuSkill});
    played ||= !automatic;pendingSkill=false;
    const event=game.history.at(-1);
    if(game.winner&&played){
      if(size>1)reward=config.finish?.(game.player.filter(c=>c.turns).map(c=>c.id),game.winner==='player'?'ally':'enemy');
      else if(game.winner==='player')reward={failed:!saveWinReward(accountKey)};
    }
    if(audio){
      // Match the sound sequence to the on-screen hit and final verdict.
      const cues=battleCueTiming(event);
      battleSfx(event.outcome===0?'tie':event.skillUsed?'special':'hit');
      if(event.knockout)battleSfx('ko',cues.knockout);
      if(game.winner)battleSfx(game.winner==='player'?'win':'loss',cues.verdict);
    }
    if(haptics&&event.outcome&&!quietMotion()){
      try{window.mushiverseGachaHaptic?.(event.skillUsed?'heavy':'light');}
      catch{/* Optional haptics must never block battle resolution. */}
    }
    if(!quietMotion()){
      impact=event;
      animation=setTimeout(()=>{animation=null;impact=null;if(valid()&&!document.hidden)render();},event.skillUsed?SPECIAL_IMPACT_MS:IMPACT_MS);
    }
    render();
  }
  window.mushiverseOpenBattlePreview=(owned=[],options={})=>{
    if(dialog.open)return;
    const cards=options.deck;
    if(!Array.isArray(cards)||![1,2,3,5].includes(cards.length)||cards.some(c=>!c||typeof c.name!=='string')||new Set(cards.map(c=>c.name)).size!==cards.length)return;
    cleanup();config=options;deck=cards.slice();
    roster=owned.slice().sort((a,b)=>(b.duplicateLevel||0)-(a.duplicateLevel||0)||a.name.localeCompare(b.name));
    size=1;selected=0;difficulty=options.difficulty??1;mode=BATTLE_MODES.STRATEGY;audio=!!options.music;haptics=false;
    accountKey=walletKey();dialog.showModal();if(options.quickStart)start();else render();dialog.scrollTop=0;
  };
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountBattleV1Preview);
else mountBattleV1Preview();
