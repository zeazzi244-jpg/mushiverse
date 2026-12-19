/* Unranked HP 3v3 stage. Owns transient visuals and timers, never storage. */
(() => {
  'use strict';
  const strings=[
    '動くHPバトル|練習・3対3|自分|相手|攻撃|防御|必殺技|勝利！|敗北|再戦|編成へ|残り|反撃|交代|次の昆虫はいない|攻撃2回で必殺技。防御で次の一撃を半減し、反撃を強化。',
    'Animated HP battle|Practice · 3 vs 3|You|CPU|Attack|Guard|Special|Victory!|Defeat|Rematch|Deck|Left|Counter|Switch|No insects left|Two attacks charge your special. Guard halves the next hit and boosts your counter.',
    '움직이는 HP 배틀|연습 · 3 대 3|나|상대|공격|방어|필살기|승리!|패배|재대결|덱|남은 수|반격|교체|남은 곤충 없음|공격 두 번으로 필살기 충전. 방어는 다음 피해를 반으로 줄이고 반격을 강화합니다.',
    '动态HP对战|练习 · 3对3|自己|对手|攻击|防御|必杀技|胜利！|失败|再战|编队|剩余|反击|换位|没有剩余昆虫|攻击两次充能必杀技。防御使下一击伤害减半并增强反击。',
    '動態HP對戰|練習 · 3對3|自己|對手|攻擊|防禦|必殺技|勝利！|失敗|再戰|編隊|剩餘|反擊|換位|沒有剩餘昆蟲|攻擊兩次充能必殺技。防禦使下一擊傷害減半並增強反擊。',
    'Combate animado|Práctica · 3 contra 3|Tú|Rival|Ataque|Defensa|Especial|¡Victoria!|Derrota|Revancha|Equipo|Quedan|Contraataque|Cambio|Sin insectos|Dos ataques cargan el especial. Defender reduce a la mitad el siguiente golpe y mejora el contraataque.',
    'Combat animé|Entraînement · 3 contre 3|Vous|Rival|Attaque|Garde|Spéciale|Victoire !|Défaite|Rejouer|Équipe|Restants|Riposte|Relève|Plus d’insectes|Deux attaques chargent la spéciale. La garde réduit de moitié le prochain coup et renforce la riposte.',
    'Animierter KP-Kampf|Training · 3 gegen 3|Du|Gegner|Angriff|Block|Spezial|Sieg!|Niederlage|Revanche|Team|Übrig|Konter|Wechsel|Keine Insekten übrig|Zwei Angriffe laden Spezial. Block halbiert den nächsten Treffer und stärkt den Konter.'
  ].map(v=>v.split('|'));
  function create({el,art,armor,rerender,valid,difficulty,language,onResult,playCue,stopSound}) {
    const xpStrings=[
      ['獲得経験値','貸出カードは経験値なし','経験値を保存できませんでした'],
      ['Experience earned','Loaned cards do not earn XP','Could not save XP'],
      ['획득 경험치','대여 카드는 XP를 얻지 않습니다','경험치를 저장하지 못했습니다'],
      ['获得经验值','借用卡不获得经验值','无法保存经验值'],
      ['獲得經驗值','借用卡不獲得經驗值','無法儲存經驗值'],
      ['Experiencia obtenida','Las cartas prestadas no ganan EXP','No se pudo guardar la EXP'],
      ['Expérience gagnée','Les cartes prêtées ne gagnent pas d’XP','Impossible d’enregistrer l’XP'],
      ['Erhaltene Erfahrung','Leihkarten erhalten keine EP','EP konnten nicht gespeichert werden']
    ];
    let state=null,busy=false,timer=null,activeVisual=null,history=[],xpResult=null;
    const labels=()=>strings[language()]||strings[1];
    function stop(){clearTimeout(timer);timer=null;if(state)stopSound?.();state=null;activeVisual=null;busy=false;history=[];xpResult=null;}
    function start(ally,enemy){stop();state=window.MUSHIVERSEHPBattle.createBattle(ally,enemy);}
    const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.body.classList.contains('mvGachaEco') || document.body.classList.contains('forceReduce');
    function after(fn, delay) {
      timer=setTimeout(()=>{timer=null;if(!state||!valid()){stop();return;}fn();},delay);
    }
    function resolve(side,move) {
      const engine=window.MUSHIVERSEHPBattle;
      const prev=state.active.slice();
      if(!engine.act(state,side,move))return false;
      const row=state.log.at(-1);
      activeVisual={row,prev};history=[...history.slice(-3),row];
      playCue?.(state.winner==='ally',move==='special',!!state.winner);
      return true;
    }
    function act(move) {
      if(!state||busy||!valid())return;
      history=[];
      if(!resolve('ally',move))return;
      busy=true;rerender();
      const dwell=()=>reduced()?125:480;
      const end=()=>{busy=false;activeVisual=null;if(state.winner&&!xpResult)xpResult=onResult?.(state)||{awards:[],reason:0};rerender();};
      after(()=>{
        if(state.winner){end();return;}
        const enemy=window.MUSHIVERSEHPBattle.cpuMove(state,difficulty());
        if(!resolve('enemy',enemy)){end();return;}
        rerender();
        after(end,dwell());
      },dwell());
    }
    function render(button, reset){
      const l=labels();
      const arena=el('section',null,'mvHpArena');
      arena.append(el('h3',l[1]));
      const sides=el('div',null,'mvHpSides');
      for(const [idx,side] of ['ally','enemy'].entries()){
        const i=activeVisual?.prev[idx]??state.active[idx];
        const f=state[side][i];
        const panel=el('div',null,'mvHpFighter');
        panel.dataset.side=side;
        panel.append(el('small',l[2+idx]+' · '+l[11]+' '+(3-state.active[idx])+'/3'));
        if(!f){panel.append(el('p',l[14]));sides.append(panel);continue;}
        const v=activeVisual?.row;
        if(v)panel.dataset.pose=v.side===side?v.move:v.damage?(v.knockout?'ko':'hit'):'idle';
        const image=el('div',null,'mvHpVisual');
        const picture=art(f.name,f.rarity);
        picture.setAttribute('aria-hidden','true');
        image.append(picture);
        if(v?.side===side&&v.move==='special'&&armor)image.append(armor(f.trait));
        if(v?.side!==side && v?.damage)image.append(el('strong','−'+v.damage,'mvHpDamage'));
        const meter=el('progress');meter.max=f.maxHp;meter.value=f.hp;
        meter.setAttribute('aria-label',f.name+' HP');
        panel.append(image,el('strong',f.name,'mvHpName'),meter,el('small','HP '+f.hp+' / '+f.maxHp));
        if(f.growth)panel.append(el('small',f.growth===2?'▲▲':'▲','mvHpGrowth'));
        sides.append(panel);
      }
      arena.append(sides);
      const log=el('div',null,'mvHpLog');
      log.setAttribute('role','status');
      log.textContent=history.map(row=>row.attacker+' · '+l[row.counter?12:({attack:4,guard:5,special:6}[row.move])] +
        (row.damage?' −'+row.damage:'')+(row.knockout?' · '+l[13]:'')).join('\n');
      arena.append(log);
      if(state.winner&&!busy){
        const xp=xpStrings[language()]||xpStrings[1];
        const summary=el('section',null,'mvHpXp');
        const awards=xpResult?.awards||[];
        summary.append(el('strong',xp[0]+' · +'+awards.reduce((sum,row)=>sum+row.earned,0)+' XP'));
        if(xpResult?.reason)summary.append(el('p',xp[2]));
        else if(!awards.length)summary.append(el('p',xp[1]));
        for(const row of awards)summary.append(el('p',row.name+' · +'+row.earned+' XP · Lv '+row.level+' · '+row.step+'/100'));
        arena.append(el('h3',state.winner==='ally'?l[7]:l[8],'duelResult'),summary,button(l[9],reset,'duelGo'));
      }else{
        const own=state.ally[state.active[0]];
        const controls=el('div',null,'mvHpControls');
        for(const [i,move] of ['attack','guard','special'].entries()){
          const node=el('button',l[4+i]+(i===2?' '+(own?.energy||0)+'/2':''));
          node.type='button';node.dataset.hpMove=move;
          node.disabled=busy||(i===2&&own?.energy<2);
          node.onclick=()=>{if(node.isConnected&&!node.disabled)act(move);};
          controls.append(node);
        }
        arena.append(controls,el('p',l[15]));
      }
      arena.append(button(l[10],stop));
      return arena;
    }
    return {start,stop,render,active:()=>!!state,inMatch:()=>!!state&&!state.winner,label:()=>labels()[0]};
  }
  window.MUSHIVERSEHPStage=Object.freeze({create});
})();
