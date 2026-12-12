(() => {
  'use strict';
  // Each species has the same budget across all habitats. No rarity bonus.
  function ratings(name) {
    let hash = 2166136261;
    for (const ch of name) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619) >>> 0;
    const spread = 2 + (hash % 3);
    const values = [6 - spread, 6, 6 + spread];
    if (hash & 8) values.reverse();
    const shift = (hash >>> 4) % 3;
    return values.slice(shift).concat(values.slice(0, shift));
  }
  function pool(species, cards) {
    const owned = new Set(cards.map(c => c?.name));
    const unique = new Map(species);
    const list = Array.from(unique, ([name, rarity]) => ({
      name, rarity, stats: ratings(name), loan: !owned.has(name)
    }));
    const mine = list.filter(c => !c.loan);
    const loans = list.filter(c => c.loan && c.rarity === 'N');
    return mine.concat(loans.slice(0, Math.max(0, 3 - mine.length)));
  }
  function shuffle(input, random = Math.random) {
    const out = input.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  const affinity = card => card.stats.indexOf(Math.max(...card.stats));
  function power(card, rival, area, skill) {
    const base = card.stats[area];
    const edge = (affinity(card)+1)%3 === affinity(rival) ? 2 : 0;
    const extra = skill==='awaken' ? Math.max(...card.stats)-base : skill ? 3 : 0;
    return {base, edge, extra, total:base+edge+extra};
  }
  // Personal bests only. Never persist identity, cards, payment data or rewards.
  function bests(history, points) {
    const scores = Array.isArray(history) ? history.slice(0,5) : [];
    scores.push(points);
    return scores.filter(n=>Number.isInteger(n)&&n>=100&&n<=345).sort((a,b)=>b-a).slice(0,5);
  }
  function duelPoints(game) {
    return game.score[0]*100 + game.rounds.reduce((sum,r)=>sum+r.a,0);
  }
  function pointsFor(game) {
    if (game.rounds.length!==3 || game.score[0]<=game.score[1]) return null;
    return duelPoints(game);
  }
  function challengeDate(now = Date.now()) {
    return new Date(now + 9*60*60*1000).toISOString().slice(0,10);
  }
  function dailyMatch(species, date) {
    let seed = Number(date.replaceAll('-', ''));
    function random() {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const common = Array.from(new Map(species)).filter(([,rarity])=>rarity==='N')
      .sort(([a],[b])=>a<b?-1:a>b?1:0);
    const cards = shuffle(common,random).slice(0,3).map(([name,rarity])=>({
      name, rarity, stats:ratings(name), loan:true
    }));
    return match(cards,random);
  }
  function readDailyBest(key,date,storage) {
    try {
      const record=JSON.parse((storage??localStorage).getItem(key));
      if(record?.date===date && Number.isInteger(record.points) && record.points>=0 && record.points<=345) return record.points;
    } catch {}
    return null;
  }
  function match(team, random = Math.random) {
    if (team.length !== 3 || new Set(team.map(c => c.name)).size !== 3) throw Error('team');
    // Mirror match: CPU commits its order and boost before seeing any move.
    return {hand:team.slice(), cpu:shuffle(team,random), terrain:shuffle([0,1,2],random),
      cpuBoost:Math.floor(random()*3), boost:true, rounds:[], score:[0,0]};
  }
  function play(game, card, boost) {
    const i = game.rounds.length;
    if (i >= 3 || !game.hand.includes(card) || (boost && !game.boost)) return false;
    const foe = game.cpu[i], area = game.terrain[i];
    const enemyBoost = game.cpuBoost===i &&
      (Math.max(...foe.stats)-foe.stats[area]>3 ? 'awaken' : true);
    const a = power(card,foe,area,boost).total;
    const b = power(foe,card,area,enemyBoost).total;
    if (a !== b) game.score[a > b ? 0 : 1]++;
    if (boost) game.boost = false;
    game.hand = game.hand.filter(c => c !== card);
    game.rounds.push({card, foe, a, b, area, boost, enemyBoost});
    return true;
  }
  const languages = ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const labels = [
    '昆虫カード対戦|3種類を選ぼう|森|空|水辺|練習用|おまかせ|対戦開始|あなた|勝利|敗北|引き分け|次へ|再戦|編成に戻る|戻る|同じ3枚でCPUと勝負。各カードは1回だけ。場の数値が高い方が1勝。必殺技は各自1回。3戦の勝ち数で決着。カード・コインの消費なし。|前へ|手札から1枚選ぶ',
    'Insect duel|Pick 3 species|Forest|Sky|Pond|Loan|Auto pick|Start|You|Win|Loss|Draw|Next|Rematch|Edit team|Back|The CPU has the same team. Use each card once. Higher habitat score wins a round. Each side gets one skill use. Most wins in 3 rounds wins. No cards or coins spent.|Previous|Play a card',
    '곤충 카드 대전|3종 선택|숲|하늘|물가|대여|자동 선택|시작|나|승리|패배|무승부|다음|재대결|팀 편집|뒤로|CPU도 같은 팀입니다. 카드마다 한 번씩 사용하고 서식지 점수가 높으면 승리합니다. 각자 기술 한 번. 3판 중 더 많이 이기면 우승합니다. 카드와 코인은 소모되지 않습니다.|이전|카드 한 장 선택',
    '昆虫卡牌对战|选择3种|森林|天空|水边|借用|自动选择|开始|你|胜利|失败|平局|下一步|再战|调整队伍|返回|双方使用相同的3张卡，每张限用一次。当前环境分数高者获胜，双方各可使用一次技能。3局后胜局多者赢。不消耗卡牌或金币。|上一步|打出一张卡',
    '昆蟲卡牌對戰|選擇3種|森林|天空|水邊|借用|自動選擇|開始|你|勝利|失敗|平手|下一步|再戰|調整隊伍|返回|雙方使用相同的3張卡，每張限用一次。當前環境分數高者獲勝，雙方各可使用一次技能。3局後勝局多者贏。不消耗卡牌或金幣。|上一步|打出一張卡',
    'Duelo de insectos|Elige 3 especies|Bosque|Cielo|Lago|Préstamo|Al azar|Empezar|Tú|Victoria|Derrota|Empate|Siguiente|Revancha|Editar equipo|Volver|La CPU tiene tu mismo equipo. Usa cada carta una vez. Gana el valor más alto del hábitat. Una habilidad por jugador. Gana quien más rondas gane de tres. No se gastan cartas ni monedas.|Anterior|Juega una carta',
    'Duel d’insectes|Choisis 3 espèces|Forêt|Ciel|Lac|Prêt|Au hasard|Jouer|Toi|Victoire|Défaite|Égalité|Suite|Rejouer|Modifier l’équipe|Retour|Même équipe pour les deux camps. Chaque carte sert une fois. Le meilleur score par habitat gagne. Un pouvoir chacun. Le plus de victoires en trois manches gagne. Aucune carte ni pièce dépensée.|Précédent|Joue une carte',
    'Insektenduell|Wähle 3 Arten|Wald|Luft|See|Leihkarte|Zufall|Start|Du|Sieg|Niederlage|Unentschieden|Weiter|Revanche|Team ändern|Zurück|Die CPU hat dasselbe Team. Jede Karte und die Spezialfähigkeit sind je einmal nutzbar. Der höhere Habitatwert gewinnt. Wer in drei Runden öfter gewinnt, siegt. Kein Verbrauch von Karten oder Münzen.|Zurück|Spiele eine Karte'
  ].map(row => row.split('|'));
  const dailyLabels = [
    '今日のチャレンジ|本日の自己ベスト|毎日、日本時間0時に練習用の3枚と対戦順が替わります。',
    'Daily challenge|Daily best|The three loan cards and battle order change at midnight in Japan.',
    '오늘의 도전|오늘의 최고 점수|매일 일본 시간 자정에 대여 카드 3장과 대전 순서가 바뀝니다.',
    '每日挑战|今日最高分|日本时间每天零点更新三张借用卡和对战顺序。',
    '每日挑戰|今日最高分|日本時間每天零點更新三張借用卡和對戰順序。',
    'Desafío diario|Récord del día|Las tres cartas prestadas y el orden cambian a medianoche en Japón.',
    'Défi du jour|Record du jour|Les trois cartes prêtées et l’ordre changent à minuit au Japon.',
    'Tagesaufgabe|Tagesrekord|Die drei Leihkarten und die Reihenfolge wechseln um Mitternacht in Japan.'
  ].map(line=>line.split('|'));
  const extras = [
    '覚醒|必殺技は1試合にどちらか1回。＋3か、覚醒で最高値を使う。|相性で有利なら＋2|端末内のベスト5|まだ勝利がありません|勝った試合のみ記録。ラウンド勝利数×100＋自分の3戦の合計値。|保存できませんでした|使用済み|属性|順位',
    'Awaken|Once per match, choose +3 or use your highest stat with Awaken.|Type advantage +2|Local top 5|No wins yet|Winning matches only. 100 per round won plus your three power totals.|Could not save|Used|Type|Rank',
    '각성|한 경기에서 +3 또는 각성으로 최고 수치 사용 중 하나만 한 번 선택하세요.|상성 우위 +2|기기 내 상위 5개|아직 승리가 없습니다|승리한 경기만 기록. 라운드 승수×100 + 세 라운드 점수 합계.|저장 실패|사용 완료|속성|순위',
    '觉醒|每场限一次，选择 +3 或觉醒使用最高数值。|属性克制 +2|本机前五名|暂无胜利|只记录胜场。胜局数×100加三局总分。|无法保存|已使用|属性|排名',
    '覺醒|每場限一次，選擇 +3 或覺醒使用最高數值。|屬性剋制 +2|本機前五名|暫無勝利|只記錄勝場。勝局數×100加三局總分。|無法儲存|已使用|屬性|排名',
    'Despertar|Una vez por duelo, elige +3 o Despertar para usar tu mejor valor.|Ventaja de tipo +2|Top 5 local|Sin victorias|Solo victorias. 100 por ronda ganada más la suma de tus tres valores finales.|No se pudo guardar|Usado|Tipo|Puesto',
    'Éveil|Une fois par duel, choisis +3 ou Éveil pour utiliser ta meilleure valeur.|Avantage de type +2|Top 5 local|Aucune victoire|Victoires uniquement. 100 par manche gagnée plus le total de tes trois scores.|Échec de sauvegarde|Utilisé|Type|Rang',
    'Erwachen|Einmal pro Duell +3 oder mit Erwachen den höchsten Wert nutzen.|Typvorteil +2|Lokale Top 5|Noch kein Sieg|Nur Siege. 100 pro gewonnener Runde plus die Summe deiner drei Endwerte.|Speichern fehlgeschlagen|Verbraucht|Typ|Platz'
  ].map(row=>row.split('|'));
  function mount(anchor, species, readCards, locale) {
    if (!anchor || species.length < 3 || document.getElementById('mvDuelOpen')) return;
    const el = (tag, text, cls) => {
      const node = document.createElement(tag);
      if (text != null) node.textContent = text;
      if (cls) node.className = cls;
      return node;
    };
    const entry = el('button');
    entry.type = 'button';
    entry.id = 'mvDuelOpen';
    anchor.after(entry);
    const dialog = el('dialog');
    dialog.id = 'mvDuel';
    dialog.setAttribute('aria-labelledby','mvDuelTitle');
    document.body.append(dialog);
    let t, list, team, game, page, reveal, charged, owner;
    const icons = ['▲','◆','●'];
    let x, scores, rank, saveFailed;
    const scoreKey = ()=>'mv-duel-v2:'+(owner?'user:'+owner:'guest');
    let dailyDate, dailyBest, dailyText;
    const dailyKey = ()=>scoreKey()+':daily';
    function dailyPanel() {
      const day=dailyDate || challengeDate();
      const best=day===dailyDate ? dailyBest : readDailyBest(dailyKey(),day);
      const panel=el('section',null,'duelDaily');
      panel.append(el('h3',dailyText[0]+' · '+day),el('p',dailyText[1]+' · '+(best??'—')));
      if (!game) {
        panel.append(el('p',dailyText[2]),button(dailyText[0],()=>{
          dailyDate=challengeDate();
          start();
        },'duelDailyStart'));
      }
      return panel;
    }
    function saveDaily() {
      const points=duelPoints(game);
      dailyBest=Math.max(dailyBest??0,points);
      if (dailyDate!==challengeDate()) return;
      try {
        dailyBest=Math.max(dailyBest,readDailyBest(dailyKey(),dailyDate)??0);
        localStorage.setItem(dailyKey(),JSON.stringify({date:dailyDate,points:dailyBest}));
      } catch {saveFailed=true;}
    }
    function saveWin() {
      const points = pointsFor(game);
      if (points===null) return;
      scores = bests(scores,points);
      rank = scores.indexOf(points)+1;
      try { localStorage.setItem(scoreKey(),JSON.stringify(scores)); }
      catch { saveFailed=true; }
    }
    function board() {
      const panel = el('details',null,'duelBoard');
      panel.append(el('summary',x[3]+(scores.length?' · '+scores[0]:'')));
      panel.append(el('p',scores.length?x[5]:x[4]));
      scores.forEach((score,i)=>panel.append(el('div','#'+(i+1)+'   ·   '+score)));
      return panel;
    }
    function translate() {
      const lang = locale();
      t = labels[languages.indexOf(lang)] || labels[1];
      dailyText=dailyLabels[languages.indexOf(lang)] || dailyLabels[1];
      x = extras[languages.indexOf(lang)] || extras[1];
      entry.lang = dialog.lang = lang;
      entry.textContent = t[0] + '  ·  CPU';
      if (dialog.open) render();
    }
    function button(text, action, cls) {
      const node = el('button',text,cls);
      node.type = 'button';
      node.onclick = () => {
        if (!node.isConnected) return;
        if (owner !== window.user?.id) return dialog.close();
        action();
        if (dialog.open) render();
      };
      return node;
    }
    function tile(c, action, area, bonus, rival) {
      const node = action ? button('',action,'duelCard') : el('div',null,'duelCard');
      const art = window.mushiverseCardArt(c.name,c.rarity);
      art.setAttribute('aria-hidden','true');
      const pic = el('div',null,'duelArt');
      pic.append(art);
      node.append(pic,el('small',c.rarity + (c.loan ? ' · '+t[5] : '')),el('strong',c.name));
      const type = affinity(c);
      node.append(el('span',icons[type]+t[type+2],'habitat'+type));
      const stats = el('div',null,'duelStats');
      c.stats.forEach((v,i) => {
        const value = el(i===area?'mark':'span',icons[i]+v);
        value.className='habitat'+i;
        value.setAttribute('aria-label',t[i+2]+' '+v);
        stats.append(value);
      });
      node.append(stats);
      if (rival) {
        const {base,edge,extra,total} = power(c,rival,area,bonus);
        const summary = el('strong',base+(edge?' +2':'')+(bonus?' +'+extra:'')+' = '+total,'duelPower');
        if (bonus) node.append(el('small',bonus==='awaken'?x[0]:'+3'));
        node.append(summary);
      }
      return node;
    }
    function start() {
      rank=0; saveFailed=false;
      if (dailyDate) {
        dailyDate=challengeDate();
        dailyBest=readDailyBest(dailyKey(),dailyDate);
        game=dailyMatch(species,dailyDate);
      } else game=match(team);
      charged = reveal = false;
    }
    function render() {
      const title = el('h2',t[0]);
      title.id = 'mvDuelTitle';
      title.tabIndex = -1;
      const header = el('div',null,'duelRow');
      header.append(title,button('‹ '+t[15],()=>dialog.close()));
      dialog.replaceChildren(header);
      const grid = el('div',null,'duelGrid');
      if (!game) {
        const actions = el('div',null,'duelRow');
        const go = button(t[7],start,'duelGo');
        go.disabled = team.length !== 3;
        actions.append(button(t[6],()=>{team=shuffle(list).slice(0,3)}),go);
        const count = el('h3',t[1]+' · '+team.length+'/3');
        count.setAttribute('aria-live','polite');
        dialog.append(count,actions,board(),dailyPanel());
        for (const card of team) dialog.append(button(card.name+' ×',()=>{team=team.filter(x=>x!==card)},'duelChip'));
        dialog.append(el('p',t[16]),el('b',icons.map((v,i)=>v+t[i+2]).join('  ')));
        const pages = Math.ceil(list.length/9);
        if (pages>1) {
          const nav = el('div',null,'duelRow');
          const prev = button(t[17],()=>page--), next = button(t[12],()=>page++);
          prev.disabled = !page;
          next.disabled = page+1===pages;
          nav.append(prev,el('span',(page+1)+' / '+pages),next);
          dialog.append(nav);
        }
        for (const card of list.slice(page*9,page*9+9)) {
          const selected = team.includes(card);
          const node = tile(card,()=>{team=selected?team.filter(x=>x!==card):team.concat(card)});
          node.setAttribute('aria-pressed',String(selected));
          node.disabled = !selected && team.length===3;
          grid.append(node);
        }
        dialog.append(grid);
      } else {
        const i = game.rounds.length;
        const area = game.terrain[reveal?i-1:i];
        const outcome = (a,b)=>t[a>b?9:a<b?10:11];
        title.textContent = (reveal?i:i+1)+'/3 · '+icons[area]+t[area+2];
        dialog.append(el('h3',t[8]+'  '+game.score.join('  :  ')+'  CPU'));
        if (dailyDate) dialog.append(el('small',dailyText[0]+' · '+dailyDate));
        if (reveal) {
          const r = game.rounds[i-1];
          const result = el('h3',r.a+' vs '+r.b+' · '+outcome(r.a,r.b),'duelResult');
          grid.classList.add('duelPair');
          grid.append(tile(r.card,null,area,r.boost,r.foe),tile(r.foe,null,area,r.enemyBoost,r.card));
          dialog.append(grid,result);
          if (i===3) {
            const final = el('h2',outcome(...game.score)+' · '+game.score.join(' : '));
            final.setAttribute('role','status');
            const points = pointsFor(game);
            if (points!==null) {
              final.className='duelVictory';
              final.append(el('div',points+(rank?' · '+x[9]+' '+rank:'')));
              if (saveFailed) final.append(el('small',x[6]));
            }
            if (dailyDate && points===null) final.append(el('div',String(duelPoints(game))));
            if (dailyDate && saveFailed && points===null) final.append(el('small',x[6]));
            dialog.append(final,dailyDate?dailyPanel():board(),button(t[13],start,'duelGo'),button(t[14],()=>{game=null;dailyDate=null}));
          } else dialog.append(button(t[12],()=>{reveal=false},'duelGo'));
        } else {
          dialog.append(el('p',game.terrain.map((v,j)=>(j===i?'▶ ':'')+icons[v]+t[v+2]).join(' → ')));
          const foe = game.cpu[i], type = affinity(foe);
          const skills = el('div',null,'duelSkills');
          for (const skill of [true,'awaken']) {
            const btn=button(skill===true?'+3':x[0],()=>{charged=charged===skill?false:skill});
            btn.disabled = !game.boost;
            btn.setAttribute('aria-pressed',String(charged===skill));
            skills.append(btn);
          }
          dialog.append(el('b','CPU · '+x[8]+' '+icons[type]+t[type+2]),
            el('p',x[2]+'   ▲ → ◆ → ● → ▲'),
            el('p',game.boost?x[1]:x[7]),skills,el('p',t[18]),grid);
          for (const c of game.hand) grid.append(tile(c,()=>{
            reveal = play(game,c,charged);
            if (reveal && game.rounds.length===3) {
              if (dailyDate) saveDaily();
              else saveWin();
            }
            charged = false;
          },area,charged,foe));
        }
      }
      dialog.scrollTop=0;
      if (dialog.open) title.focus({preventScroll:true});
    }
    entry.onclick=()=>{
      if (dialog.open) return;
      dailyDate=null;
      owner=window.user?.id;
      try { scores=bests(JSON.parse(localStorage.getItem(scoreKey()))); }
      catch { scores=[]; }
      list=pool(species,readCards());
      team=list.length===3?list.slice():[];
      page=0;
      game=null;
      render();
      dialog.showModal();
    };
    dialog.onclose=()=>{
      if (dialog.open) return;
      dialog.replaceChildren();
      list=team=game=owner=scores=null;
      entry.focus({preventScroll:true});
    };
    document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open)dialog.close()});
    document.addEventListener('mushiverse:language-changed',translate);
    translate();
  }
  window.mushiverseBattle = Object.freeze({mount,ratings,pool,match,play,power,pointsFor,bests,challengeDate,dailyMatch,readDailyBest});
})();
