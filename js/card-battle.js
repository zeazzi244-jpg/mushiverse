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
  function shuffle(input) {
    const out = input.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  function match(team) {
    if (team.length !== 3 || new Set(team.map(c => c.name)).size !== 3) throw Error('team');
    // Mirror match: CPU commits its order and boost before seeing any move.
    return {hand:team.slice(), cpu:shuffle(team), terrain:shuffle([0,1,2]),
      cpuBoost:Math.floor(Math.random()*3), boost:true, rounds:[], score:[0,0]};
  }
  function play(game, card, boost) {
    const i = game.rounds.length;
    if (i >= 3 || !game.hand.includes(card) || (boost && !game.boost)) return false;
    const foe = game.cpu[i], area = game.terrain[i];
    const a = card.stats[area] + (boost ? 3 : 0);
    const b = foe.stats[area] + (game.cpuBoost === i ? 3 : 0);
    if (a !== b) game.score[a > b ? 0 : 1]++;
    if (boost) game.boost = false;
    game.hand = game.hand.filter(c => c !== card);
    game.rounds.push({card, foe, a, b, area, boost, enemyBoost:game.cpuBoost === i});
    return true;
  }
  const languages = ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const labels = [
    '昆虫カード対戦|3種類を選ぼう|森|空|水辺|練習用|おまかせ|対戦開始|あなた|勝利|敗北|引き分け|次へ|再戦|編成に戻る|戻る|同じ3枚でCPUと勝負。各カードは1回だけ。場の数値が高い方が1勝。＋3は各自1回。3戦の勝ち数で決着。カード・コインの消費なし。|前へ|手札から1枚選ぶ',
    'Insect duel|Pick 3 species|Forest|Sky|Pond|Loan|Auto pick|Start|You|Win|Loss|Draw|Next|Rematch|Edit team|Back|The CPU has the same team. Use each card once. Higher habitat score wins a round. Each side can use +3 once. Most wins in 3 rounds wins. No cards or coins spent.|Previous|Play a card',
    '곤충 카드 대전|3종 선택|숲|하늘|물가|대여|자동 선택|시작|나|승리|패배|무승부|다음|재대결|팀 편집|뒤로|CPU도 같은 팀입니다. 카드마다 한 번씩 사용하고 서식지 점수가 높으면 승리합니다. 각자 +3 한 번. 3판 중 더 많이 이기면 우승합니다. 카드와 코인은 소모되지 않습니다.|이전|카드 한 장 선택',
    '昆虫卡牌对战|选择3种|森林|天空|水边|借用|自动选择|开始|你|胜利|失败|平局|下一步|再战|调整队伍|返回|双方使用相同的3张卡，每张限用一次。当前环境分数高者获胜，双方各可加3分一次。3局后胜局多者赢。不消耗卡牌或金币。|上一步|打出一张卡',
    '昆蟲卡牌對戰|選擇3種|森林|天空|水邊|借用|自動選擇|開始|你|勝利|失敗|平手|下一步|再戰|調整隊伍|返回|雙方使用相同的3張卡，每張限用一次。當前環境分數高者獲勝，雙方各可加3分一次。3局後勝局多者贏。不消耗卡牌或金幣。|上一步|打出一張卡',
    'Duelo de insectos|Elige 3 especies|Bosque|Cielo|Lago|Préstamo|Al azar|Empezar|Tú|Victoria|Derrota|Empate|Siguiente|Revancha|Editar equipo|Volver|La CPU tiene tu mismo equipo. Usa cada carta una vez. Gana el valor más alto del hábitat. Un +3 por jugador. Gana quien más rondas gane de tres. No se gastan cartas ni monedas.|Anterior|Juega una carta',
    'Duel d’insectes|Choisis 3 espèces|Forêt|Ciel|Lac|Prêt|Au hasard|Jouer|Toi|Victoire|Défaite|Égalité|Suite|Rejouer|Modifier l’équipe|Retour|Même équipe pour les deux camps. Chaque carte sert une fois. Le meilleur score par habitat gagne. Un +3 chacun. Le plus de victoires en trois manches gagne. Aucune carte ni pièce dépensée.|Précédent|Joue une carte',
    'Insektenduell|Wähle 3 Arten|Wald|Luft|See|Leihkarte|Zufall|Start|Du|Sieg|Niederlage|Unentschieden|Weiter|Revanche|Team ändern|Zurück|Die CPU hat dasselbe Team. Jede Karte und der Bonus +3 sind je einmal nutzbar. Der höhere Habitatwert gewinnt. Wer in drei Runden öfter gewinnt, siegt. Kein Verbrauch von Karten oder Münzen.|Zurück|Spiele eine Karte'
  ].map(row => row.split('|'));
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
    function translate() {
      const lang = locale();
      t = labels[languages.indexOf(lang)] || labels[1];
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
    function tile(c, action, area, bonus) {
      const node = action ? button('',action,'duelCard') : el('div',null,'duelCard');
      const art = window.mushiverseCardArt(c.name,c.rarity);
      art.setAttribute('aria-hidden','true');
      const pic = el('div',null,'duelArt');
      pic.append(art);
      node.append(pic,el('small',c.rarity + (c.loan ? ' · '+t[5] : '')),el('strong',c.name));
      const stats = el('div',null,'duelStats');
      c.stats.forEach((v,i) => {
        const value = el(i===area?'mark':'span',icons[i]+v+(i===area&&bonus?' +3':''));
        value.className='habitat'+i;
        value.setAttribute('aria-label',t[i+2]+' '+v+(i===area&&bonus?' +3':''));
        stats.append(value);
      });
      node.append(stats);
      return node;
    }
    function start() {
      game = match(team);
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
        dialog.append(count,actions);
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
        if (reveal) {
          const r = game.rounds[i-1];
          const result = el('h3',r.a+' vs '+r.b+' · '+outcome(r.a,r.b),'duelResult');
          grid.classList.add('duelPair');
          grid.append(tile(r.card,null,area,r.boost),tile(r.foe,null,area,r.enemyBoost));
          dialog.append(grid,result);
          if (i===3) {
            const final = el('h2',outcome(...game.score)+' · '+game.score.join(' : '));
            final.setAttribute('role','status');
            dialog.append(final,button(t[13],start,'duelGo'),button(t[14],()=>{game=null}));
          } else dialog.append(button(t[12],()=>{reveal=false},'duelGo'));
        } else {
          dialog.append(el('p',game.terrain.map((v,j)=>(j===i?'▶ ':'')+icons[v]+t[v+2]).join(' → ')));
          const bonus = button(charged?'[ +3 ]':'+3',()=>{charged=!charged});
          bonus.disabled = !game.boost;
          bonus.setAttribute('aria-pressed',String(charged));
          dialog.append(bonus,el('p',t[18]),grid);
          for (const c of game.hand) grid.append(tile(c,()=>{
            reveal = play(game,c,charged);
            charged = false;
          },area,charged));
        }
      }
      dialog.scrollTop=0;
      if (dialog.open) title.focus({preventScroll:true});
    }
    entry.onclick=()=>{
      if (dialog.open) return;
      owner=window.user?.id;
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
      list=team=game=owner=null;
      entry.focus({preventScroll:true});
    };
    document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open)dialog.close()});
    document.addEventListener('mushiverse:language-changed',translate);
    translate();
  }
  window.mushiverseBattle = Object.freeze({mount,ratings,pool,match,play});
})();
