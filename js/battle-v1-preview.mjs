import { BATTLE_MODES } from './battle-modes-engine.mjs';
import { startSingleCardBattle, playFiveCardTurn } from './battle-modes-adapter.mjs';
// This offline preview can only earn device-local coins, never shared or purchased coins.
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
const labels={rock:'✊ グー',scissors:'✌️ チョキ',paper:'✋ パー'};
const sampleNames=['森の守護虫','紅蓮の甲虫','白銀の蝶','蒼雷の羽虫','大地の戦虫'];
const demoTeam=()=>sampleNames.map((name,i)=>({name,rarity:i===4?'SSR':'N',stats:[4+i,8-i,6],element:['forest','storm','flame','forest','storm'][i]}));
function make(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;}
export function mountBattleV1Preview(){
  if(typeof window.mushiverseOpenBattlePreview==='function')return;
  if(!document.getElementById('mvBattleNav')&&!document.getElementById('mvDuelOpen'))return;
  const dialog=make('dialog',undefined,'mvBattleV1Dialog');
  dialog.setAttribute('aria-label','ムシバース新バトル体験版');
  const body=make('div',undefined,'mvBattleV1Body');
  dialog.append(body);document.body.append(dialog);
  let mode=BATTLE_MODES.CLASSIC,game=null,skillSelected=false,animating=false,animationTimer=null,animationEpoch=0;
  let matchWallet=null,playedManually=false,winReward=null;
  let roster=[],selected=0,prepWallet=null;
  const ANIMATION_MS=2000;
  const CHOICE_MS=30000;
  let choiceDeadline=0,choiceTimer=null;
  function stopChoiceTimer(){if(choiceTimer!==null)clearInterval(choiceTimer);choiceTimer=null;choiceDeadline=0;}
  function beginChoiceTimer(){if(choiceDeadline||animating||!game||game.winner)return;choiceDeadline=Date.now()+CHOICE_MS;choiceTimer=setInterval(()=>{if(!dialog.open||!game||game.winner||animating){stopChoiceTimer();return;}const left=Math.max(0,Math.ceil((choiceDeadline-Date.now())/1000));const display=body.querySelector('#mvBattleV1ChoiceTimer');if(display){display.textContent='残り '+left+' 秒';display.classList.toggle('mvBattleV1TimeLow',left<=10);}if(left===0){const hand=['rock','scissors','paper'][Math.floor(Math.random()*3)];submitHand(hand,true);}},250);}

  function cancelAnimation(){stopChoiceTimer();animationEpoch++;if(animationTimer!==null)clearTimeout(animationTimer);animationTimer=null;animating=false;}
  dialog.addEventListener('close',cancelAnimation);
  document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open&&prepWallet!==walletKey())dialog.close();});
  function action(text,fn){const b=make('button',text);b.type='button';b.addEventListener('click',fn);return b;}
  function draw(){
    body.replaceChildren();
    body.classList.toggle('mvBattleV1Playing',Boolean(game));
    const top=make('div',undefined,'mvBattleV1Top');
    top.append(make('h2',game?'じゃんけん対戦':'新バトル体験版'),action('閉じる ×',()=>dialog.close()));
    body.append(top);
    if(!game){
      body.append(make('p','CPUとの対戦に勝つと虫コイン＋3（この端末の無料残高）。'));
      body.append(make('h3','モードを選ぼう'));
      for(const [value,name] of [[BATTLE_MODES.CLASSIC,'王道じゃんけん'],[BATTLE_MODES.STRATEGY,'戦略バトル']]){
        const b=action(name,()=>{mode=value;draw()});b.setAttribute('aria-pressed',String(mode===value));body.append(b);
      }
      body.append(make('p',mode===BATTLE_MODES.CLASSIC?'属性補正なし。じゃんけんの読み合いで勝負！':'属性：森 → 雷 → 炎 → 森。相性は最大±15%。'));
      const candidates=roster.length?roster:demoTeam().map(card=>({...card,loan:true}));
      const chosen=candidates[selected];
      const prep=make('section',undefined,'mvBattlePrep');
      const field=make('label',roster.length?'出す虫を選ぶ':'練習用の貸し出し虫を選ぶ');
      const select=make('select');
      for(const [index,card] of candidates.entries()){
        const boost=card.duplicateLevel||0;
        const option=make('option',card.name+(boost?' · 強化＋'+boost:''));
        option.value=String(index);select.append(option);
      }
      select.value=String(selected);
      select.addEventListener('change',()=>{selected=Number(select.value);draw();body.querySelector('.mvBattlePrep select')?.focus()});
      field.append(select);
      const practiceOpponent=demoTeam().at(-1);
      const build=()=>startSingleCardBattle(chosen,practiceOpponent,mode);
      const stats=build().player[0];
      const boost=chosen.duplicateLevel||0;
      prep.append(field,make('p','攻撃 '+stats.attack+' · HP '+stats.hp+(boost?' · ダブり強化＋'+boost:'')),
        make('p','同じ虫が2・4・8・16枚で自動強化。カードは消費しません。'));
      body.append(prep,action('1対1バトル開始',()=>{if(prepWallet!==walletKey()){dialog.close();return;}stopChoiceTimer();matchWallet=prepWallet;playedManually=false;winReward=null;game=build();draw()}));
      return;
    }
    const active=team=>team.find(c=>c.hp>0);
    const mine=active(game.player),enemy=active(game.cpu);
    const status=make('p',game.winner?'勝者：'+(game.winner==='player'?'あなた！':'CPU'):'ターン '+(game.turn+1)+' · '+(mode===BATTLE_MODES.CLASSIC?'王道':'戦略'),'mvBattleV1Status');
    status.setAttribute('role','status');
    const topStatus=make('div',undefined,'mvBattleV1TopStatus');
    topStatus.append(status);
    if(!animating&&!game.winner){
      const clock=make('p','残り '+Math.max(0,Math.ceil(((choiceDeadline||Date.now()+CHOICE_MS)-Date.now())/1000))+' 秒','mvBattleV1ChoiceTimer');
      clock.id='mvBattleV1ChoiceTimer';clock.setAttribute('role','timer');topStatus.append(clock);
    }
    body.append(topStatus);
    const panels=make('div',undefined,'mvBattleV1Panels');
    for(const [title,team] of [['あなた',game.player],['CPU',game.cpu]]){
      const panel=make('section',undefined,'mvBattleV1Panel');
      panel.append(make('h3',title+' · '+team.filter(c=>c.hp>0).length+'/'+team.length));
      const card=active(team);
      if(card){
        const name=make('strong',card.id,'mvBattleV1CardName');name.title=card.id;
        const hp=make('progress');hp.max=card.maxHp;hp.value=card.hp;
        hp.setAttribute('aria-label',title+' HP');
        const info='HP '+card.hp+'/'+card.maxHp+(mode===BATTLE_MODES.STRATEGY?
          ' · '+({forest:'森',storm:'雷',flame:'炎'}[card.element]||'–')+' · 技'+card.gauge+'%':'');
        panel.append(name,hp,make('p',info));
      }else panel.append(make('p','全カード戦闘不能'));
      panels.append(panel);
    }
    body.append(panels);
    // Original layered arena: perspective and depth without a heavy 3D runtime.
    const arena=make('section',undefined,'mvBattleArena');
    arena.setAttribute('aria-label','立体風の森の闘技場');
    const backdrop=make('div',undefined,'mvBattleArenaBackdrop');
    const platform=make('div',undefined,'mvBattleArenaPlatform');
    const stage=make('div',undefined,'mvBattleArenaStage');
    const left=make('div',undefined,'mvBattleArenaFighter mvBattleArenaAlly');
    const right=make('div',undefined,'mvBattleArenaFighter mvBattleArenaEnemy');
    const sprite=(fighter,side)=>{
      const art=make('div',side==='ally'?'🪲':'🦋','mvBattleArenaSprite');
      art.setAttribute('aria-hidden','true');
      fighter.append(art,make('span',side==='ally'?'PLAYER':'CPU','mvBattleArenaSide'));
      fighter.classList.toggle('mvBattleArenaFainted',!((side==='ally'?mine:enemy)));
    };
    sprite(left,'ally');sprite(right,'enemy');
    stage.append(left,right);
    const impact=make('div',undefined,'mvBattleArenaImpact');
    impact.setAttribute('aria-hidden','true');
    const lastEvent=game.history.at(-1);
    if(lastEvent?.outcome)arena.dataset.hit=lastEvent.outcome===1?'enemy':'ally';
    arena.append(backdrop,platform,stage,impact);
    body.append(arena);
    const last=game.history.at(-1);
    if(last)body.append(make('p',labels[last.playerHand]+' / '+labels[last.cpuHand]+' · '+(last.outcome===0?'あいこ':last.outcome===1?'勝ち':'負け')+' · '+last.damage+'ダメージ'+(last.skillUsed?' ✨':''),'mvBattleV1Last'));
    if(animating){body.append(make('p','✊ じゃんけん勝負！','mvBattleV1Announce'));return;}
    if(game.winner){
      stopChoiceTimer();
      if(game.winner==='player'){
        const message=winReward==='saved'?'勝利報酬：虫コイン ＋3':
          winReward==='failed'?'報酬を保存できませんでした。':'すべて自動で選んだ対戦は報酬なし';
        body.append(make('p',message,'mvBattleV1Status'));
      }
      body.append(action('もう一度遊ぶ',()=>{game=null;draw()}));return;
    }
    if(mode===BATTLE_MODES.STRATEGY){
      const ready=mine?.gauge>=100;
      const special=action(ready?'✨ 必殺技 '+(skillSelected?'ON':'OFF'):'✨ 必殺技（ゲージ100で使用）',()=>{
        skillSelected=!skillSelected;draw();
      });
      special.disabled=!ready;
      special.setAttribute('aria-pressed',String(ready&&skillSelected));
      body.append(special);
    }
    const hands=make('div',undefined,'mvBattleV1Hands');
    for(const hand of Object.keys(labels)){
      const key=action(labels[hand],()=>submitHand(hand,false));key.dataset.hand=hand;hands.append(key);
    }
    body.append(hands);
    beginChoiceTimer();
  }
  function submitHand(hand,automatic=false){
    if(!game||game.winner||animating||!dialog.open)return;
    stopChoiceTimer();
    const next=playFiveCardTurn(game,hand,Math.random,{playerSkill:skillSelected});
    playedManually ||= !automatic;
    // Only the first terminal transition can grant a reward; draw() never writes.
    if(next.winner==='player'&&playedManually)winReward=saveWinReward(matchWallet)?'saved':'failed';
    skillSelected=false;
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){game=next;draw();return;}
    animating=true;
    const epoch=++animationEpoch;
    draw();
    const announcement=make('div',undefined,'mvBattleV1Reveal');
    announcement.setAttribute('role','status');
    announcement.setAttribute('aria-live','polite');
    announcement.append(make('strong',automatic?'時間切れ！ 自動でじゃんけん！':'じゃんけん！'),make('div','✊ ✌️ ✋','mvBattleV1Countdown'));
    body.append(announcement);
    animationTimer=setTimeout(()=>{
      if(epoch!==animationEpoch||!dialog.open)return;
      animationTimer=null;animating=false;game=next;draw();
    },ANIMATION_MS);
  }
  window.mushiverseOpenBattlePreview=(cards=[])=>{if(dialog.open)return;cancelAnimation();
    roster=Array.isArray(cards)?cards.slice().sort((a,b)=>(b.duplicateLevel||0)-(a.duplicateLevel||0)||a.name.localeCompare(b.name,'ja')):[];
    selected=0;prepWallet=walletKey();game=null;skillSelected=false;draw();dialog.showModal();};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountBattleV1Preview);
else mountBattleV1Preview();
