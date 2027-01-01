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
  function pool(species, cards, verifiedSeraph=false, size=3, walletCards=new Map()) {
    if (![3,5].includes(size)) throw Error('deck size');
    const owned = new Set(cards.map(c => c?.name));
    const unique = new Map(species);
    unique.delete(seraph);
    // A species occupies one slot. Keep the best actually owned printing,
    // including when its server tier differs from the legacy catalogue.
    const tiers=['N','R','SR','SSR'];
    for(const [name,rarity] of walletCards){
      if(!unique.has(name) || !tiers.includes(rarity))continue;
      if(!owned.has(name) || tiers.indexOf(rarity)>tiers.indexOf(unique.get(name)))unique.set(name,rarity);
      owned.add(name);
    }
    if(verifiedSeraph) {unique.set(seraph,'LR');owned.add(seraph);}
    const mine=[], loans=[];
    for(const [name,rarity] of unique){
      const loan=!owned.has(name);
      if(loan && (rarity!=='N' || loans.length===size)) continue;
      (loan?loans:mine).push({name,rarity,stats:ratings(name),loan});
    }
    return mine.concat(loans.slice(0,Math.max(0,size-mine.length)));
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
  const seraph='創世の白蝶・アルバセラフ';
  function attributes(card) {
    const [attack,defense,speed]=card.stats;
    const trait=card.name===seraph && card.rarity==='LR'?3:affinity(card);
    return {attack,defense,speed,trait};
  }
  function ability(card,rival,area) {
    const a=attributes(card), b=attributes(rival);
    if(a.trait===3) return area===affinity(card)?2:4;
    const advantage=[a.attack>b.defense,a.defense>b.attack,a.speed>b.speed][a.trait];
    return advantage?4:2;
  }
  function power(card, rival, area, skill) {
    const base = card.stats[area];
    const edge = (affinity(card)+1)%3 === affinity(rival) ? 2 : 0;
    const extra = skill==='ability' ? Math.min(ability(card,rival,area),15-base-edge) : skill==='awaken' ? Math.max(...card.stats)-base : skill ? 3 : 0;
    return {base, edge, extra, total:base+edge+extra};
  }
  // Local practice progress is cosmetic; never changes power, inventory or currency.
  const maxCardXp=1900;
  const cardLevelLabels=['育成Lv','Training Lv','훈련 Lv','训练等级','訓練等級','Nivel de práctica','Niveau d’entraînement','Trainingsstufe'];
  const localTrainingLabels=['育成はこの端末に保存','Training is saved on this device','훈련은 이 기기에 저장됩니다','训练仅保存在本设备','訓練僅儲存在本裝置','El progreso se guarda en este dispositivo','L’entraînement est enregistré sur cet appareil','Training wird auf diesem Gerät gespeichert'];
  const growthForms=[
    ['進化','覚醒'],['Evolved','Awakened'],['진화','각성'],['进化','觉醒'],
    ['進化','覺醒'],['Evolución','Despertar'],['Évolution','Éveil'],['Entwicklung','Erwachen']
  ];
  function cardProgress(value) {
    const xp=Number.isInteger(value) && value>0 ? Math.min(value,maxCardXp) : 0;
    const level=1+Math.floor(xp/100);
    return {xp,level,step:level===20?100:xp%100,form:level>=20?2:level>=10?1:0};
  }
  function duplicateCounts(names, entries, walletCounts=new Map()) {
    const counts=new Map(), known=new Set(names);
    for(const card of entries){
      const name=card?.name;
      if(known.has(name)&&card?.rarity!=='LR'&&name!==seraph)counts.set(name,(counts.get(name)||0)+1);
    }
    for(const name of known){
      if(name===seraph)continue;
      const wallet=walletCounts.get(name)||0;
      if(Number.isSafeInteger(wallet)&&wallet>0)counts.set(name,(counts.get(name)||0)+wallet);
    }
    return counts;
  }
  function duplicateLevels(names, entries, walletCounts=new Map()) {
    const levels=new Map();
    for(const [name,count] of duplicateCounts(names,entries,walletCounts)){
      if(count>=2)levels.set(name,Math.min(4,Math.floor(Math.log2(count))));
    }
    return levels;
  }
  function hpExperience(previous, participants, winner, owned, catalogue=owned) {
    if(!['ally','enemy'].includes(winner))return {next:previous,awards:[]};
    const next=Object.create(null), awards=[];
    for(const name of catalogue){
      const xp=Object.hasOwn(previous||{},name)?cardProgress(previous[name]).xp:0;
      if(xp)next[name]=xp;
    }
    for(const name of new Set(participants)){
      if(!owned.has(name)||!catalogue.has(name))continue;
      const before=cardProgress(next[name]);
      const after=cardProgress(before.xp+(winner==='ally'?30:10));
      next[name]=after.xp;
      awards.push({name,earned:after.xp-before.xp,...after});
    }
    return {next,awards};
  }
  function addPracticeXp(previous,game,owned,catalogue=owned) {
    const next=Object.create(null);
    for(const name of catalogue) {
      if(typeof name==='string' && Object.hasOwn(previous||{},name)) {
        const {xp}=cardProgress(previous[name]);
        if(xp)next[name]=xp;
      }
    }
    if(game.rounds.length!==game.terrain.length || !game.rounds.length)return next;
    const gained=game.score[0]>game.score[1]?30:game.score[0]===game.score[1]?15:10;
    const seen=new Set();
    for(const {card} of game.rounds){
      if(!card || card.loan || !owned.has(card.name) || seen.has(card.name))continue;
      seen.add(card.name);
      next[card.name]=Math.min(maxCardXp,(next[card.name]||0)+gained);
    }
    return next;
  }
  // Personal bests only. Never persist identity, cards, payment data or rewards.
  function bests(history, points, size=3) {
    const scores = Array.isArray(history) ? history.slice(0,5) : [];
    scores.push(points);
    return scores.filter(n=>Number.isInteger(n)&&n>=100&&n<=size*115).sort((a,b)=>b-a).slice(0,5);
  }
  function duelPoints(game) {
    return game.score[0]*100 + game.rounds.reduce((sum,r)=>sum+r.a,0);
  }
  function pointsFor(game) {
    if (game.support?.used) return null;
    if (game.rounds.length!==game.terrain.length || game.score[0]<=game.score[1]) return null;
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
  function restoreDeck(names, pool, size=3) {
    if (!Array.isArray(names) || ![3,5].includes(size) || names.length!==size || new Set(names).size!==size) return [];
    const byName=new Map(pool.map(card=>[card.name,card]));
    const cards=names.map(name=>byName.get(name));
    return cards.every(Boolean)?cards:[];
  }
  function monthStart(date) {return date.slice(0,7)+'-01';}
  function monthlyMatch(species,date) {
    const first=monthStart(date);
    const game=dailyMatch(species,first);
    // All players face the same three visiting champions throughout the month.
    const champions=Array.from(new Map(species)).filter(([,r])=>r==='SSR')
      .sort(([a],[b])=>a<b?-1:a>b?1:0);
    if(champions.length>=3){
      const offset=(Number(first.slice(0,4))*12+Number(first.slice(5,7)))*3;
      game.cpu=game.hand.map((_,i)=>{
        const [name,rarity]=champions[(offset+i)%champions.length];
        return {name,rarity,stats:ratings(name)};
      });
    }
    return tuneCPU(game,2);
  }
  function weekStart(date) {
    const monday=new Date(date+'T00:00:00Z');
    monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    return monday.toISOString().slice(0,10);
  }
  function weeklyMatch(species,date) {
    const monday=weekStart(date), game=dailyMatch(species,monday);
    const bosses=Array.from(new Map(species)).filter(([,r])=>r==='SSR').sort(([a],[b])=>a<b?-1:a>b?1:0);
    if(!bosses.length) return game;
    const index=Math.floor(Date.parse(monday)/604800000)%bosses.length;
    const [name,rarity]=bosses[index];
    // The same boss returns in each habitat. Both sides have one special.
    game.cpu=game.terrain.map(()=>({name,rarity,stats:ratings(name)}));
    game.boss=name;
    return game;
  }
  function tuneCPU(game,difficulty) {
    if(difficulty===1) return game;
    const original=game.cpu;
    const skills=[true,'awaken','ability'];
    // Precompute slot scores once. Even the 120 possible five-card orders
    // never need to evaluate powers again, and never see the player's future moves.
    const weights=game.terrain.map(area=>original.map(card=>
      difficulty===3 ? [false,...skills].map(skill=>game.hand.reduce((sum,opponent)=>{
        const difference=power(card,opponent,area,skill).total-power(opponent,card,area,false).total;
        return sum+20*Math.sign(difference)+difference;
      },0)) : [card.stats[area]]
    ));
    let best=difficulty===0?Infinity:-Infinity;
    let bestOrder=null,bestTurn=game.cpuBoost,bestSkill=game.cpuSkill;
    const order=[];
    function visit(mask,score){
      const round=order.length;
      if(round<original.length){
        for(let i=0;i<original.length;i++) if(!(mask&(1<<i))){
          order.push(i);
          visit(mask|(1<<i),score+weights[round][i][0]);
          order.pop();
        }
        return;
      }
      if(difficulty===3){
        order.forEach((id,i)=>skills.forEach((skill,j)=>{
          const value=score+weights[i][id][j+1]-weights[i][id][0];
          if(value>best){best=value;bestOrder=order.slice();bestTurn=i;bestSkill=skill;}
        }));
      } else if(difficulty===0?score<best:score>=best){
        best=score;bestOrder=order.slice();
      }
    }
    visit(0,0);
    game.cpu=bestOrder.map(i=>original[i]);
    if(difficulty===3){game.cpuBoost=bestTurn;game.cpuSkill=bestSkill;}
    if(difficulty===2){
      // Commit a single special where it can turn the most matchups into wins or draws.
      let bestGain=-Infinity;
      game.cpu.forEach((card,i)=>{
        const area=game.terrain[i];
        const matchups=game.hand.map(foe=>({
          foe, baseline:power(card,foe,area,false).total, opposing:power(foe,card,area,false).total
        }));
        for(const skill of skills){
          const gain=matchups.reduce((sum,{foe,baseline,opposing})=>{
            const boosted=power(card,foe,area,skill).total;
            return sum+20*(Math.sign(boosted-opposing)-Math.sign(baseline-opposing))+boosted-baseline;
          },0);
          if(gain>bestGain){bestGain=gain;game.cpuBoost=i;game.cpuSkill=skill;}
        }
      });
    }
    return game;
  }
  function recentMatches(record) {
    if(!Array.isArray(record?.recent))return [];
    return record.recent.slice(0,10).filter(row=>Array.isArray(row)&&row.length===3
      && [3,5].includes(row[0]) && row.slice(1).every(n=>Number.isInteger(n)&&n>=0)
      && row[1]+row[2]<=row[0]);
  }
  function recordResult(previous,score) {
    const safe=key=>Number.isSafeInteger(previous?.[key]) && previous[key]>=0?previous[key]:0;
    const won=score[0]>score[1], lost=score[0]<score[1];
    const streak=won?safe('streak')+1:0;
    return {wins:safe('wins')+Number(won),losses:safe('losses')+Number(lost),
      draws:safe('draws')+Number(!won&&!lost),streak,best:Math.max(safe('best'),streak)};
  }
  function readDailyBest(key,date,storage) {
    try {
      const record=JSON.parse((storage??localStorage).getItem(key));
      if(record?.date===date && Number.isInteger(record.points) && record.points>=0 && record.points<=345) return record.points;
    } catch {}
    return null;
  }
  function match(team, random = Math.random) {
    if (![3,5].includes(team.length) || new Set(team.map(c => c.name)).size !== team.length) throw Error('team');
    // Mirror match: CPU commits its order and boost before seeing any move.
    return {hand:team.slice(), cpu:shuffle(team,random), terrain:team.length===3?shuffle([0,1,2],random):shuffle([0,1,2,...shuffle([0,1,2],random).slice(0,2)],random),
      cpuBoost:Math.floor(random()*team.length), boost:true, rounds:[], score:[0,0]};
  }
  // Optional, free CPU practice encounters only. No catalogue or wallet writes.
  const supportIDs = ['tarantula','riock','centipede'];
  function offerPracticeSupport(game,random=Math.random) {
    const roll=random();
    if (!game.rounds.length && roll>=0 && roll<.25) {
      game.support={id:supportIDs[Math.floor(roll*12)],used:false,carry:false};
    }
    return game;
  }

  function play(game, card, boost, assist=false) {
    const i = game.rounds.length;
    if (i >= game.terrain.length || !game.hand.includes(card) || (boost && !game.boost)) return false;
    const support=game.support;
    if (assist && (!support || support.used || assist!==support.id || !supportIDs.includes(assist))) return false;
    const foe = game.cpu[i], area = game.terrain[i];
    const enemyBoost = game.cpuBoost===i &&
      (game.cpuSkill ?? (Math.max(...foe.stats)-foe.stats[area]>3 ? 'awaken' : true));
    const a = power(card,foe,area,boost).total;
    const opposing=power(foe,card,area,enemyBoost);
    const carried=support?.carry===true;
    // Guard absorbs two power; disruption targets the skill bonus; venom
    // applies now and once more next round, including if no special is used.
    const penalty=assist==='tarantula'?2:assist==='riock'?Math.min(3,Math.max(1,opposing.extra)):
      assist==='centipede'||carried?1:0;
    const reduction=Math.min(opposing.total,penalty);
    const b=opposing.total-reduction;
    if(support){
      if(assist) support.used=true;
      support.carry=assist==='centipede' && i+1<game.terrain.length;
    }
    if (a !== b) game.score[a > b ? 0 : 1]++;
    if (boost) game.boost = false;
    game.hand = game.hand.filter(c => c !== card);
    const round={card,foe,a,b,area,boost,enemyBoost};
    if(assist || carried) round.support={id:assist||'centipede',reduction,activated:!!assist};
    game.rounds.push(round);
    return true;
  }
  function roundForms(round) {
    const assist=round.support?.activated===true;
    return {
      player:assist?(round.boost?'fusion':'assist'):round.boost?'skill':null,
      cpu:round.enemyBoost?'skill':null
    };
  }
  const formLabels=[
    ['必殺変身','助っ人変身','合体変身'],['Skill form','Support form','Fusion form'],
    ['필살 변신','지원 변신','합체 변신'],['必杀变身','支援变身','合体变身'],
    ['必殺變身','支援變身','合體變身'],['Forma especial','Forma de apoyo','Fusión'],
    ['Forme spéciale','Forme de soutien','Fusion'],['Spezialform','Hilfeform','Fusionsform']
  ];
  const armorShapes=[
    // Forest: plated jaws and branching shoulder shields.
    ['M50 22 43 12 38 6 31 3 35 17 21 12 8 20 14 39 24 54 20 71 35 90 42 82 32 62 37 48 30 30 43 40Z',
     'M15 21 25 25 33 43 27 55 30 74 36 79 M25 25 40 31 M11 38 21 44 M22 61 31 64'],
    // Sky: swept wings, with the field card still visible through the center.
    ['M50 41 40 25 31 14 12 8 3 15 9 38 20 49 8 53 15 70 33 81 44 73 39 62 47 53Z',
     'M8 16 23 22 39 42 30 50 19 48 M12 56 31 57 39 67 34 76 M23 22 22 39 M31 57 25 72'],
    // Water: layered fins rising around an opaque key art silhouette.
    ['M50 18 43 8 40 17 24 20 17 10 6 14 12 35 24 47 12 61 19 77 38 90 47 80 35 67 40 53 38 37Z',
     'M12 18 25 30 33 38 33 55 25 65 32 78 M18 29 16 35 M20 63 21 70 M26 48 34 45'],
    // LR: layered gilded butterfly wings.
    ['M50 41 42 19 29 8 12 5 4 13 8 32 20 48 6 52 13 73 28 88 44 82 47 66Z',
     'M9 14 25 18 39 39 28 48 19 42 M11 56 29 56 39 66 40 77 29 82 M25 18 24 36 M29 56 25 75']
  ];
  function formArmor(trait) {
    const svgNS='http://www.w3.org/2000/svg';
    const armor=document.createElementNS(svgNS,'svg');
    armor.setAttribute('class','duelMorphArmor');
    armor.setAttribute('viewBox','0 0 100 100');
    armor.setAttribute('aria-hidden','true');
    const shape=armorShapes[trait]||armorShapes[0];
    for(const mirrored of [false,true]){
      const group=document.createElementNS(svgNS,'g');
      if(mirrored)group.setAttribute('transform','translate(100 0) scale(-1 1)');
      for(const [i,d] of shape.entries()){
        const part=document.createElementNS(svgNS,'path');
        part.setAttribute('class',i===0?'duelMorphPlate':'duelMorphInlay');
        part.setAttribute('d',d);
        group.append(part);
      }
      armor.append(group);
    }
    return armor;
  }
  const languages = ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const supportCopy = [
    ['助っ人（練習のみ）','使うとこの対戦は成績・ベスト・育成XPの対象外。各試合で1回だけ。','使う','選択中','毒が継続中：このラウンドのCPU −1','タランチュラ','防御：このラウンドのCPUパワー −2','リオック','妨害：CPUの必殺技加算を最大3減らす。必殺技がなければパワー −1','オオムカデ','毒：このラウンドと次のラウンドのCPUパワー −1ずつ'],
    ['Support (practice only)','Using support excludes this match from results, best scores and training XP. Once per match.','Use','Selected','Poison: CPU −1 this round','Tarantula','Guard: CPU power −2 this round','Riock','Disrupt: reduce the CPU’s skill bonus by up to 3; otherwise CPU power −1','Giant centipede','Poison: CPU power −1 this round and next'],
    ['지원 (연습 전용)','사용 시 전적, 최고 기록 및 육성 XP에 반영되지 않습니다. 경기당 1회.','사용','선택됨','독 지속: 이번 라운드 CPU −1','타란툴라','방어: 이번 라운드 CPU 파워 −2','리오크','방해: CPU 기술 보너스를 최대 3 감소. 기술이 없으면 파워 −1','대형 지네','독: 이번과 다음 라운드 CPU 파워 각각 −1'],
    ['支援（仅练习）','使用后本场不计战绩、最高分和训练经验。每场一次。','使用','已选择','中毒持续：本回合 CPU −1','狼蛛','防御：本回合 CPU 战力 −2','里奥克','干扰：最多降低 CPU 技能加成 3 点；无技能时战力 −1','大蜈蚣','中毒：本回合和下一回合 CPU 战力各 −1'],
    ['支援（僅練習）','使用後本場不計戰績、最高分和訓練經驗。每場一次。','使用','已選擇','中毒持續：本回合 CPU −1','狼蛛','防禦：本回合 CPU 戰力 −2','里奧克','干擾：最多降低 CPU 技能加成 3 點；無技能時戰力 −1','大蜈蚣','中毒：本回合和下一回合 CPU 戰力各 −1'],
    ['Apoyo (solo práctica)','Usarlo excluye la partida de resultados, récords y experiencia. Una vez por partida.','Usar','Elegido','Veneno: CPU −1 esta ronda','Tarántula','Defensa: poder de CPU −2 esta ronda','Riock','Interferencia: resta hasta 3 al bono de habilidad de CPU; sin habilidad, resta 1','Ciempiés gigante','Veneno: poder de CPU −1 esta ronda y la siguiente'],
    ['Soutien (entraînement)','L’utiliser exclut la partie des résultats, records et XP. Une fois par partie.','Utiliser','Sélectionné','Poison : CPU −1 à ce tour','Mygale','Défense : puissance CPU −2 à ce tour','Riock','Perturbation : bonus CPU réduit de 3 au maximum ; sans technique, puissance −1','Scolopendre géante','Poison : puissance CPU −1 à ce tour et au suivant'],
    ['Hilfe (nur Training)','Mit Hilfe zählt das Spiel nicht für Ergebnisse, Bestwerte oder EP. Einmal pro Spiel.','Einsetzen','Ausgewählt','Gift: CPU −1 in dieser Runde','Vogelspinne','Abwehr: CPU-Kraft −2 in dieser Runde','Riock','Störung: CPU-Fähigkeitsbonus um bis zu 3 senken; ohne Fähigkeit Kraft −1','Riesenhundertfüßer','Gift: CPU-Kraft −1 in dieser und der nächsten Runde']
  ];
  const labels = [
    '昆虫カード対戦|3種類を選ぼう|森|空|水辺|練習用|おまかせ|対戦開始|あなた|勝利|敗北|引き分け|次へ|再戦|編成に戻る|戻る|同じ{n}枚でCPUと勝負。各カードは1回だけ。場の数値が高い方が1勝。必殺技は各自1回。{n}戦の勝ち数で決着。カード・コインの消費なし。|前へ|手札から1枚選ぶ',
    'Insect duel|Pick 3 species|Forest|Sky|Pond|Loan|Auto pick|Start|You|Win|Loss|Draw|Next|Rematch|Edit team|Back|The CPU has the same team. Use each card once. Higher habitat score wins a round. Each side gets one skill use. Most wins in {n} rounds wins. No cards or coins spent.|Previous|Play a card',
    '곤충 카드 대전|3종 선택|숲|하늘|물가|대여|자동 선택|시작|나|승리|패배|무승부|다음|재대결|팀 편집|뒤로|CPU도 같은 팀입니다. 카드마다 한 번씩 사용하고 서식지 점수가 높으면 승리합니다. 각자 기술 한 번. {n}판 중 더 많이 이기면 우승합니다. 카드와 코인은 소모되지 않습니다.|이전|카드 한 장 선택',
    '昆虫卡牌对战|选择3种|森林|天空|水边|借用|自动选择|开始|你|胜利|失败|平局|下一步|再战|调整队伍|返回|双方使用相同的{n}张卡，每张限用一次。当前环境分数高者获胜，双方各可使用一次技能。{n}局后胜局多者赢。不消耗卡牌或金币。|上一步|打出一张卡',
    '昆蟲卡牌對戰|選擇3種|森林|天空|水邊|借用|自動選擇|開始|你|勝利|失敗|平手|下一步|再戰|調整隊伍|返回|雙方使用相同的{n}張卡，每張限用一次。當前環境分數高者獲勝，雙方各可使用一次技能。{n}局後勝局多者贏。不消耗卡牌或金幣。|上一步|打出一張卡',
    'Duelo de insectos|Elige 3 especies|Bosque|Cielo|Lago|Préstamo|Al azar|Empezar|Tú|Victoria|Derrota|Empate|Siguiente|Revancha|Editar equipo|Volver|La CPU tiene tu mismo equipo. Usa cada carta una vez. Gana el valor más alto del hábitat. Una habilidad por jugador. Se juegan {n} rondas. Gana quien sume más victorias. No se gastan cartas ni monedas.|Anterior|Juega una carta',
    'Duel d’insectes|Choisis 3 espèces|Forêt|Ciel|Lac|Prêt|Au hasard|Jouer|Toi|Victoire|Défaite|Égalité|Suite|Rejouer|Modifier l’équipe|Retour|Même équipe pour les deux camps. Chaque carte sert une fois. Le meilleur score par habitat gagne. Un pouvoir chacun. Le plus de victoires en {n} manches gagne. Aucune carte ni pièce dépensée.|Précédent|Joue une carte',
    'Insektenduell|Wähle 3 Arten|Wald|Luft|See|Leihkarte|Zufall|Start|Du|Sieg|Niederlage|Unentschieden|Weiter|Revanche|Team ändern|Zurück|Die CPU hat dasselbe Team. Jede Karte und die Spezialfähigkeit sind je einmal nutzbar. Der höhere Habitatwert gewinnt. Wer in {n} Runden öfter gewinnt, siegt. Kein Verbrauch von Karten oder Münzen.|Zurück|Spiele eine Karte'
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
  const journey = [
    'デッキを保存|保存しました|森の遠征|月間王者戦|今月の自己ベスト|倒木を越えて、森の番人に挑もう。|風に消えた羽音を追って、空の門を開こう。|水辺の主を倒し、森に朝を取り戻そう。|全章クリア|次の章へ',
    'Save deck|Deck saved|Forest expedition|Monthly champions|Monthly best|Cross the fallen tree and challenge the forest guard.|Follow the fading wingbeats to open the sky gate.|Defeat the pond guardian to bring dawn back to the forest.|Expedition complete|Next chapter',
    '덱 저장|저장 완료|숲의 원정|월간 챔피언전|이달의 최고 점수|쓰러진 나무를 넘어 숲지기에게 도전하세요.|날갯소리를 따라 하늘의 문을 여세요.|물가의 수호자를 물리쳐 숲의 새벽을 되찾으세요.|전 장 완료|다음 장',
    '保存卡组|已保存|森林远征|月度冠军战|本月最佳|越过倒木，挑战森林守卫。|追随振翅声，打开天空之门。|击败水边守护者，让黎明重返森林。|全章通关|下一章',
    '儲存牌組|已儲存|森林遠征|每月冠軍戰|本月最佳|越過倒木，挑戰森林守衛。|追隨振翅聲，打開天空之門。|擊敗水邊守護者，讓黎明重返森林。|全章通關|下一章',
    'Guardar mazo|Mazo guardado|Expedición forestal|Campeones del mes|Récord mensual|Cruza el tronco caído y desafía al guardián.|Sigue el batir de alas hasta la puerta del cielo.|Vence al guardián del lago para devolver el alba al bosque.|Expedición completa|Siguiente capítulo',
    'Enregistrer le jeu|Jeu enregistré|Expédition en forêt|Champions du mois|Record du mois|Franchis le tronc et affronte le garde forestier.|Suis les battements d’ailes vers la porte du ciel.|Bats le gardien du lac pour ramener l’aube en forêt.|Expédition terminée|Chapitre suivant',
    'Deck speichern|Deck gespeichert|Waldexpedition|Monatsmeister|Monatsrekord|Überquere den Baumstamm und fordere den Waldwächter heraus.|Folge dem Flügelschlag zum Himmelstor.|Besiege den Teichwächter und bringe den Morgen zurück.|Expedition geschafft|Nächstes Kapitel'
  ].map(row=>row.split('|'));
  const advanced = [
    '攻撃|防御|素早さ|突撃|甲殻防御|先制|白金の六翼|初級|標準|上級|週間ボス戦|連勝|最高連勝|対戦ガイド|場と相手の属性を確認しよう。|カードの最終値を比べ、1枚を選ぼう。|必殺技は1回。固有技は条件を満たすと＋4、ほかは＋2。|対戦の音楽と効果音|難易度|今週の記録|自分の攻撃 ＞ 相手の防御|自分の防御 ＞ 相手の攻撃|自分の素早さ ＞ 相手の素早さ|苦手な場・中立の場',
    'Attack|Defense|Speed|Charge|Carapace|Quick strike|Platinum Wings|Easy|Standard|Expert|Weekly boss|Streak|Best streak|Duel guide|Check the habitat and enemy type.|Compare your cards’ final power and pick one.|One special per match. Unique skills grant +4 if their condition holds, otherwise +2.|Battle music and sounds|Difficulty|Weekly best|Your attack > enemy defense|Your defense > enemy attack|Your speed > enemy speed|Outside your favored habitat',
    '공격|방어|속도|돌진|갑각 방어|선제공격|백금의 여섯 날개|초급|보통|고급|주간 보스|연승|최고 연승|대전 안내|환경과 상대 속성을 확인하세요.|최종 점수를 비교하고 한 장을 고르세요.|필살기는 한 번. 고유기는 조건 충족 시 +4, 그 외 +2입니다.|대전 음악 및 효과음|난이도|주간 최고|내 공격 > 상대 방어|내 방어 > 상대 공격|내 속도 > 상대 속도|주 속성 외 환경',
    '攻击|防御|速度|冲锋|甲壳|先制|白金六翼|初级|标准|专家|每周首领|连胜|最高连胜|对战指南|查看场地和敌方属性。|比较最终数值，选一张卡。|每场一次必杀。专属技满足条件时加4，否则加2。|对战音乐与音效|难度|本周最佳|己方攻击 > 敌方防御|己方防御 > 敌方攻击|己方速度 > 敌方速度|非主场地',
    '攻擊|防禦|速度|衝鋒|甲殼|先制|白金六翼|初級|標準|專家|每週首領|連勝|最高連勝|對戰指南|查看場地和敵方屬性。|比較最終數值，選一張卡。|每場一次必殺。專屬技滿足條件時加4，否則加2。|對戰音樂與音效|難度|本週最佳|我方攻擊 > 敵方防禦|我方防禦 > 敵方攻擊|我方速度 > 敵方速度|非主場地',
    'Ataque|Defensa|Velocidad|Carga|Coraza|Golpe rápido|Alas de platino|Fácil|Normal|Experto|Jefe semanal|Racha|Mejor racha|Guía|Comprueba el hábitat y el tipo rival.|Compara el poder final y elige una carta.|Un especial por duelo. La habilidad propia da +4 si cumple su condición y +2 en caso contrario.|Música y efectos|Dificultad|Récord semanal|Tu ataque > defensa rival|Tu defensa > ataque rival|Tu velocidad > velocidad rival|Fuera del hábitat favorito',
    'Attaque|Défense|Vitesse|Charge|Carapace|Frappe rapide|Ailes de platine|Facile|Normal|Expert|Boss hebdomadaire|Série|Meilleure série|Guide|Vérifie le terrain et le type adverse.|Compare les valeurs finales et choisis une carte.|Un spécial par duel. La capacité donne +4 si sa condition est remplie, sinon +2.|Musique et sons|Difficulté|Record hebdomadaire|Attaque > défense adverse|Défense > attaque adverse|Vitesse > vitesse adverse|Hors de son habitat favori',
    'Angriff|Abwehr|Tempo|Ansturm|Panzer|Erstschlag|Platinflügel|Leicht|Normal|Profi|Wochenboss|Siegesserie|Beste Serie|Spielanleitung|Prüfe Gebiet und Gegnertyp.|Vergleiche die Endwerte und spiele eine Karte.|Eine Spezialaktion je Duell. Die Fähigkeit bringt +4 bei erfüllter Bedingung, sonst +2.|Musik und Effekte|Stufe|Wochenrekord|Angriff > gegnerische Abwehr|Abwehr > gegnerischer Angriff|Tempo > gegnerisches Tempo|Außerhalb des bevorzugten Gebiets'
  ].map(line=>line.split('|'));
  const abilityLabel=['固有技','Ability','고유기','专属技','專屬技','Habilidad','Capacité','Fähigkeit'];
  const extras = [
    '覚醒|必殺技は1試合にどちらか1回。＋3か、覚醒で最高値を使う。|相性で有利なら＋2|端末内のベスト5|まだ勝利がありません|勝った試合のみ記録。ラウンド勝利数×100＋自分の全ラウンドの合計値。|保存できませんでした|使用済み|属性|順位',
    'Awaken|Once per match, choose +3 or use your highest stat with Awaken.|Type advantage +2|Local top 5|No wins yet|Winning matches only. 100 per round won plus the sum of your power in every round.|Could not save|Used|Type|Rank',
    '각성|한 경기에서 +3 또는 각성으로 최고 수치 사용 중 하나만 한 번 선택하세요.|상성 우위 +2|기기 내 상위 5개|아직 승리가 없습니다|승리한 경기만 기록. 라운드 승수×100 + 모든 라운드 점수의 합계.|저장 실패|사용 완료|속성|순위',
    '觉醒|每场限一次，选择 +3 或觉醒使用最高数值。|属性克制 +2|本机前五名|暂无胜利|只记录胜场。胜局数×100加所有回合的总分。|无法保存|已使用|属性|排名',
    '覺醒|每場限一次，選擇 +3 或覺醒使用最高數值。|屬性剋制 +2|本機前五名|暫無勝利|只記錄勝場。勝局數×100加所有回合的總分。|無法儲存|已使用|屬性|排名',
    'Despertar|Una vez por duelo, elige +3 o Despertar para usar tu mejor valor.|Ventaja de tipo +2|Top 5 local|Sin victorias|Solo victorias. 100 por ronda ganada más la suma de tus puntos de todas las rondas.|No se pudo guardar|Usado|Tipo|Puesto',
    'Éveil|Une fois par duel, choisis +3 ou Éveil pour utiliser ta meilleure valeur.|Avantage de type +2|Top 5 local|Aucune victoire|Victoires uniquement. 100 par manche gagnée plus le total de tes scores de chaque manche.|Échec de sauvegarde|Utilisé|Type|Rang',
    'Erwachen|Einmal pro Duell +3 oder mit Erwachen den höchsten Wert nutzen.|Typvorteil +2|Lokale Top 5|Noch kein Sieg|Nur Siege. 100 pro gewonnener Runde plus die Summe deiner Werte aus allen Runden.|Speichern fehlgeschlagen|Verbraucht|Typ|Platz'
  ].map(row=>row.split('|'));
  function strongestStat(name,locale) {
    const stats=ratings(name);
    const best=affinity({stats});
    const words=advanced[languages.indexOf(locale)] || advanced[1];
    return words[best]+' '+stats[best];
  }
  const roundLabels = [
    ['ラウンド','次のラウンドへ','最終結果','必殺技は対戦中に1回。「＋3」「覚醒」「固有技」から選び、使うカードをタップ。'],
    ['Round','Next round','Match result','Once per match, pick +3, Awaken or Ability, then tap a card.'],
    ['라운드','다음 라운드','최종 결과','대전당 한 번, +3·각성·고유기 중 하나를 고른 뒤 카드를 누르세요.'],
    ['回合','下一回合','最终结果','每场对战限一次：选择 +3、觉醒或专属技，然后点选卡牌。'],
    ['回合','下一回合','最終結果','每場對戰限一次：選擇 +3、覺醒或專屬技，再點選卡牌。'],
    ['Ronda','Siguiente ronda','Resultado final','Una vez por duelo, elige +3, Despertar o Habilidad y toca una carta.'],
    ['Manche','Manche suivante','Résultat final','Une fois par duel, choisis +3, Éveil ou Capacité puis touche une carte.'],
    ['Runde','Nächste Runde','Endergebnis','Wähle einmal pro Duell +3, Erwachen oder Fähigkeit und tippe dann auf eine Karte.']
  ];
  function scoutingPanel(name,rarity,locale) {
    const index=languages.indexOf(locale), words=advanced[index]||advanced[1];
    const base=labels[index]||labels[1];
    const card={name,rarity,stats:ratings(name)};
    const {attack,defense,speed,trait}=attributes(card);
    const panel=document.createElement('details');
    panel.open=true;
    const header=document.createElement('summary');
    const strength=['強さ（最大能力）','Strength (peak stat)','강함 (최고 능력치)','强度（最高属性）','強度（最高屬性）','Fuerza (mejor atributo)','Force (meilleur attribut)','Stärke (höchster Wert)'];
    header.textContent=(strength[index]||strength[1])+' '+Math.max(attack,defense,speed)+' · '+words[3+trait];
    const numbers=document.createElement('p');
    numbers.textContent=[attack,defense,speed].map((v,i)=>words[i]+' '+v).join(' · ');
    const rule=document.createElement('p');
    rule.textContent=words[20+trait]+' → +4 · '+base[2+affinity(card)];
    panel.append(header,numbers,rule);
    return panel;
  }
  function mount(anchor, species, readCards, locale, {allowFive=true,singleOnly=false}={}) {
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
    let t, list, team, game, page, reveal, charged, owner, selectedSupport=false, lastMorphRound=0;
    const icons = ['▲','◆','●'];
    let x, scores, rank, saveFailed;
    let xpByCard=null, earnedXp=0, duplicates=new Map();
    const trainingCatalogue=new Set([...species.map(([name])=>name),seraph]);
    const progressKey=':practice-xp-v1';
    const scoreKey = ()=>'mv-duel-v2:'+(owner?'user:'+owner:'guest');
    let difficulty=1, weekly=false, music=true, advancedText, guide=0, record;
    const sound=window.mushiverseDuelSound;
    function readRecord() {
      try {return JSON.parse(localStorage.getItem(scoreKey()+':results'))||{};} catch {return {};}
    }
    function musicButton() {
      const toggle=button(advancedText[17],()=>{
        music=!music;
        if(!music)sound?.stop();
        else if((game && game.rounds.length<game.terrain.length) || hpStage?.inMatch())sound?.start();
      });
      toggle.setAttribute('aria-pressed',String(music));
      return toggle;
    }
    function settings() {
      const panel=el('div',null,'duelSettings');
      const level=el('label',advancedText[18]+' ');
      const select=el('select');
      for(let i=0;i<3;i++) select.append(new Option(advancedText[7+i],String(i),false,i===difficulty));
      const master=['達人','Master','달인','大师','大師','Maestro','Maître','Meister'];
      select.append(new Option(master[languages.indexOf(locale())]||master[1],'3',false,difficulty===3));
      select.onchange=()=>{difficulty=Number(select.value)};
      level.append(select);
      const toggle=musicButton();
      const tutorial=el('details');
      tutorial.append(el('summary',advancedText[13]),el('p',(guide+1)+'/3 · '+advancedText[14+guide]));
      const next=button(t[12],()=>{guide=(guide+1)%3;reopenGuide=true});
      tutorial.append(next);tutorial.open=reopenGuide;reopenGuide=false;
      panel.append(level,toggle,tutorial,el('p',t[9]+' '+(record.wins||0)+' · '+t[10]+' '+(record.losses||0)+' · '+t[11]+' '+(record.draws||0)),
        el('p',advancedText[11]+' '+(record.streak||0)+' · '+advancedText[12]+' '+(record.best||0)));
      const history=el('details',null,'duelHistory');
      const historyLabels=['最近の対戦','Recent matches','최근 대전','最近对战','最近對戰','Duelos recientes','Duels récents','Letzte Duelle'];
      const recent=recentMatches(record);
      history.append(el('summary',(historyLabels[languages.indexOf(locale())]||historyLabels[1])+' · '+recent.length));
      for(const [size,player,cpu] of recent){
        history.append(el('p',size+' vs '+size+' · '+t[player>cpu?9:player<cpu?10:11]+' · '+player+' : '+cpu));
      }
      panel.append(history);
      return panel;
    }
    let monthly=false, chapter=null, cleared=0, savedMessage='', j, deckSize=3;
    const deckKey=()=>deckSize===5?':deck5':':deck';
    const boardKey=()=>scoreKey()+(deckSize===5?':best5':'');
    function readLocal(suffix) {
      try{return JSON.parse(localStorage.getItem(scoreKey()+suffix));}catch{return null;}
    }
    function currentPool(size=deckSize,account=owner){
      return pool(species,readCards(),!!account && window.mushiverseHasDuelSeraph?.()===true,
        size,account?window.mushiverseDuelCards?.():undefined);
    }
    // Read-only view for the new two-card editor; never expose wallet mutations.
    window.mushiverseOwnedBattleCards = () => {
      const account=window.user?.id;
      if(!account)return [];
      const cards=currentPool(3,account);
      const copies=duplicateCounts(trainingCatalogue,readCards(),window.mushiverseDuelCardCounts?.()||new Map());
      if(account!==window.user?.id)return [];
      return cards.filter(card=>!card.loan).map(card=>({
        name:card.name,rarity:card.rarity,stats:card.stats.slice(0,3),copies:card.rarity==='LR'?1:Math.max(1,copies.get(card.name)||0)
      }));
    };
    let editingTeam=false;
    function editTeam(next){
      editingTeam=true;
      savedMessage='';
      team=next;
    }
    function savedTeam(){
      const saved=restoreDeck(readLocal(deckKey()),list,deckSize);
      if(saved.length)return saved;
      // Reuse eligible cards in their saved order without rewriting either deck.
      const other=readLocal(deckSize===3?':deck5':':deck');
      const otherSize=deckSize===3?5:3;
      const byName=new Map(list.map(card=>[card.name,card]));
      const reusable=Array.isArray(other)&&other.length===otherSize&&new Set(other).size===otherSize
        ? other.map(name=>byName.get(name)).filter(Boolean) : [];
      return reusable.concat(list.filter(card=>!reusable.includes(card))).slice(0,deckSize);
    }
    function selectDeck(size) {
      deckSize=size;
      editingTeam=false;
      list=currentPool();
      team=savedTeam();
      try {scores=bests(JSON.parse(localStorage.getItem(boardKey())),undefined,size);}
      catch {scores=[];}
      page=0;
      savedMessage='';
    }
    function syncTeam(){
      // An authenticated wallet response can arrive after the player opened
      // the editor. Never replace a live hand or undo an in-progress edit.
      if(!owner || owner!==window.user?.id || game || hpStage?.active())return false;
      const next=currentPool();
      if(next.length===list.length && next.every((c,i)=>c.name===list[i].name &&
          c.loan===list[i].loan && c.rarity===list[i].rarity))return false;
      list=next;
      if(editingTeam){
        const byName=new Map(list.map(c=>[c.name,c]));
        team=team.map(c=>byName.get(c.name)).filter(Boolean);
      }else{
        team=savedTeam();
      }
      page=Math.min(page,Math.max(0,Math.ceil(list.length/9)-1));
      savedMessage='';
      return true;
    }
    function openSavedDeck() {
      // Previously saving a deck could implicitly persist the old five-card default.
      selectDeck(allowFive && readLocal(':preferredTeamSize')===5 ? 5 : 3);
      if(deckSize===5 && team.length<5)selectDeck(3);
    }
    function storyPanel() {
      const panel=el('section',null,'duelDaily');
      const next=Math.min(2,cleared);
      panel.append(el('h3',j[2]+' · '+cleared+'/3'),el('p',cleared===3?j[8]:j[5+next]));
      for(let i=0;i<=next;i++){
        const enter=button(j[2]+' '+(i+1),()=>{chapter=i;start()},'duelChapter');
        enter.disabled=team.length!==deckSize;
        panel.append(enter);
      }
      return panel;
    }
    function storyWin(){
      if(game.score[0]<=game.score[1] || chapter!==cleared)return;
      cleared=Math.min(3,cleared+1);
      try{localStorage.setItem(scoreKey()+':chapters',String(cleared));}catch{saveFailed=true;}
    }
    let reopenGuide=false;
    let dailyDate, dailyBest, dailyText;
    const dailyKey = ()=>scoreKey()+(monthly?':monthly':weekly?':weekly':':daily');
    const period=()=>monthly?monthStart(challengeDate()):weekly?weekStart(challengeDate()):challengeDate();
    function dailyPanel() {
      const day=dailyDate || challengeDate();
      const best=day===dailyDate ? dailyBest : readDailyBest(dailyKey(),day);
      const panel=el('section',null,'duelDaily');
      panel.append(el('h3',(monthly?j[3]:weekly?advancedText[10]:dailyText[0])+' · '+day),el('p',(monthly?j[4]:weekly?advancedText[19]:dailyText[1])+' · '+(best??'—')));
      if (!game) {
        panel.append(el('p',dailyText[2]),button(dailyText[0],()=>{
          monthly=false;weekly=false;dailyDate=period();
          start();
        },'duelDailyStart'),button(advancedText[10],()=>{monthly=false;weekly=true;dailyDate=period();start()},'duelBossStart'),button(j[3],()=>{weekly=false;monthly=true;dailyDate=period();start()},'duelMonthStart'));
      }
      return panel;
    }
    function saveDaily() {
      const points=duelPoints(game);
      dailyBest=Math.max(dailyBest??0,points);
      if (dailyDate!==period()) return;
      try {
        dailyBest=Math.max(dailyBest,readDailyBest(dailyKey(),dailyDate)??0);
        localStorage.setItem(dailyKey(),JSON.stringify({date:dailyDate,points:dailyBest}));
      } catch {saveFailed=true;}
    }
    function saveWin() {
      const points = pointsFor(game);
      if (points===null) return;
      scores = bests(scores,points,deckSize);
      rank = scores.indexOf(points)+1;
      try { localStorage.setItem(boardKey(),JSON.stringify(scores)); }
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
      j=journey[languages.indexOf(lang)]||journey[1];
      advancedText=advanced[languages.indexOf(lang)] || advanced[1];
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
    function tile(c, action, area, bonus, rival, showProgress=false, reduction=0, form=null, animate=false) {
      const node = action ? button('',action,'duelCard') : el('div',null,'duelCard');
      const shownRarity=window.mushiverseCardDisplayRarity?.(c)??c.rarity;
      const art = window.mushiverseCardArt(c.name,shownRarity);
      art.setAttribute('aria-hidden','true');
      const pic = el('div',null,'duelArt');
      pic.append(art);
      node.append(pic,el('small',shownRarity + (c.loan ? ' · '+t[5] : '')),el('strong',c.name));
      if(showProgress && owner && !c.loan){
        const {level,step,form}=cardProgress(Object.hasOwn(xpByCard||{},c.name)?xpByCard[c.name]:0);
        const label=cardLevelLabels[languages.indexOf(locale())]||cardLevelLabels[1];
        if(form){
          const stages=growthForms[languages.indexOf(locale())]||growthForms[1];
          node.append(el('strong',stages[form-1],'duelGrowthForm'));
          node.dataset.growthForm=String(form);
        }
        node.append(el('small',label+' '+level+' · '+step+'/100 XP','duelCardProgress'));
        const duplicate=duplicates.get(c.name)||0;
        const labelDuplicate=['重複強化','Duplicate boost','중복 강화','重复强化','重複強化','Mejora por copias','Bonus doublons','Duplikatbonus'][languages.indexOf(locale())]||'Duplicate boost';
        if(duplicate)node.append(el('small',labelDuplicate+' +'+duplicate,'duelDuplicateBoost'));
      }
      const type = affinity(c);
      node.append(el('span',icons[type]+t[type+2],'habitat'+type));
      const attr=attributes(c);
      if(form){
        const forms=formLabels[languages.indexOf(locale())]||formLabels[1];
        const label=forms[form==='fusion'?2:form==='assist'?1:0];
        node.dataset.duelMorph=form;
        node.dataset.morphTrait=String(attr.trait);
        if(animate)node.classList.add('duelTransforming');
        pic.append(formArmor(attr.trait));
        const badge=el('span',label,'duelMorphBadge');
        node.append(badge);
      }
      const abilityInfo=el('small',advancedText[3+attr.trait]+' · '+advancedText[20+attr.trait]);
      node.append(el('small',[attr.attack,attr.defense,attr.speed].map((v,i)=>advancedText[i]+' '+v).join(' · ')),abilityInfo);
      if(!action && bonus) node.classList.add('duelBurst','burst'+c.rarity);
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
        const summary = el('strong',base+(edge?' +2':'')+(bonus?' +'+extra:'')+(reduction?' −'+reduction:'')+' = '+(total-reduction),'duelPower');
        if (bonus) node.append(el('small',bonus==='ability'?advancedText[3+attr.trait]:bonus==='awaken'?x[0]:'+3'));
        node.append(summary);
      }
      return node;
    }
    function start() {
      rank=0; earnedXp=0; saveFailed=false;
      if (dailyDate) {
        dailyDate=period();
        dailyBest=readDailyBest(dailyKey(),dailyDate);
        game=monthly?monthlyMatch(species,dailyDate):weekly?weeklyMatch(species,dailyDate):dailyMatch(species,dailyDate);
      } else if(chapter!==null){
        game=match(team);
        if(chapter===2){
          const boss=weeklyMatch(species,'2026-01-05');
          if(boss.boss){
            game.cpu=game.terrain.map(()=>boss.cpu[0]);
            game.boss=boss.boss;
          }
        }
        tuneCPU(game,chapter);
      } else game=offerPracticeSupport(tuneCPU(match(team),difficulty));
      if(music)sound?.start();
      selectedSupport=charged=reveal=false;
      lastMorphRound=0;
    }
    const hpStage=window.MUSHIVERSEHPStage?.create({
      el,art:(name,rarity)=>window.mushiverseCardArt(name,rarity),
      armor:formArmor,rerender:()=>render(true),
      valid:()=>dialog.open&&owner===window.user?.id,
      playCue:(win,skill,finished)=>{if(music)sound?.cue(win,skill,finished);},
      stopSound:()=>sound?.stop(),
      onResult:(state)=>{
        if(!owner||owner!==window.user?.id)return {awards:[],reason:0};
        const owned=new Set(currentPool().filter(c=>!c.loan).map(c=>c.name));
        const used=state.log.filter(row=>row.side==='ally').map(row=>row.attacker);
        const {awards,next}=hpExperience(readLocal(progressKey),used,state.winner,owned,trainingCatalogue);
        if(!awards.some(row=>row.earned))return {awards,reason:0};
        try {
          localStorage.setItem(scoreKey()+progressKey,JSON.stringify(next));
          xpByCard=next;
          return {awards,reason:0};
        } catch {return {awards:[],reason:1};}
      },
      difficulty:()=>difficulty,language:()=>languages.indexOf(locale())
    });
    function startHp() {
      if(deckSize!==3 || team.length!==3 || list.length<3 || !window.MUSHIVERSEHPBattle)return;
      duplicates=duplicateLevels(trainingCatalogue,owner?readCards():[],owner?(window.mushiverseDuelCardCounts?.()||new Map()):new Map());
      const fighter=(card,own)=>{
        const {attack,defense,speed,trait}=attributes(card);
        const xp=own&&owner&&!card.loan&&Object.hasOwn(xpByCard||{},card.name)?xpByCard[card.name]:0;
        const {level,form}=cardProgress(xp);
        const training=Math.floor((level-1)/6);
        const duplicate=own&&!card.loan?(duplicates.get(card.name)||0):0;
        return {name:card.name,rarity:card.rarity,trait,growth:form,
          stats:[attack+training+duplicate,defense+form+Math.floor(duplicate/2),speed+form]};
      };
      hpStage.start(team.map(card=>fighter(card,true)),shuffle(list).slice(0,3).map(card=>fighter(card,false)));
      if(music)sound?.start();
    }
    function render(hpTick=false) {
      const title = el('h2',t[0]);
      title.id = 'mvDuelTitle';
      title.tabIndex = -1;
      const header = el('div',null,'duelRow');
      header.append(title,button('‹ '+t[15],()=>dialog.close()));
      dialog.replaceChildren(header);
      const grid = el('div',null,'duelGrid');
      if (hpStage?.active()) {
        dialog.append(hpStage.render(button,startHp));
        if(hpStage.inMatch())dialog.append(musicButton());
      } else if (!game) {
        const actions = el('div',null,'duelRow');
        const modes=el('div',null,'duelModes');
        for(const size of allowFive?[3,5]:[]){
          const mode=button(size+' vs '+size,()=>{if(size!==deckSize)selectDeck(size)});
          mode.setAttribute('aria-pressed',String(size===deckSize));
          modes.append(mode);
        }
        let startStandard=start;
        if(typeof window.mushiverseOpenBattlePreview==='function'){
          const rpsLabels=['じゃんけん対戦','Hand duel','가위바위보 대전','猜拳对战','猜拳對戰','Duelo de manos','Duel de signes','Duell der Zeichen'];
          const launchRps=(quickStart=false)=>{
            const account=owner, key=scoreKey()+progressKey;
            const available=currentPool();
            const owned=available.filter(card=>!card.loan);
            const levels=duplicateLevels(trainingCatalogue,readCards(),
              owner?(window.mushiverseDuelCardCounts?.()||new Map()):new Map());
            const prepared=card=>({...card,duplicateLevel:levels.get(card.name)||0,
              element:['forest','storm','flame'][affinity(card)]});
            const deck=team.map(prepared);
            const ownedAtStart=new Set(deck.filter(c=>!c.loan).map(c=>c.name));
            const finish=(participants,winner)=>{
              if(!account||account!==window.user?.id)return {awards:[]};
              const currentOwned=new Set(currentPool(deck.length,account).filter(c=>!c.loan&&ownedAtStart.has(c.name)).map(c=>c.name));
              try{
                const previous=JSON.parse(localStorage.getItem(key))||{};
                const {awards,next}=hpExperience(previous,participants,winner,currentOwned,trainingCatalogue);
                if(awards.some(row=>row.earned))localStorage.setItem(key,JSON.stringify(next));
                return {awards:awards.map(row=>({...row,previousForm:cardProgress(previous[row.name]).form}))};
              }catch{return {awards:[],failed:true};}
            };
            const returnToDeck=()=>{
              if(account!==window.user?.id)return;
              entry.click();
              if(!dialog.open)return;
              selectDeck(deck.length);
              const previous=restoreDeck(deck.map(c=>c.name),list,deck.length);
              if(previous.length)editTeam(previous);
              render();
            };
            dialog.close();
            window.mushiverseOpenBattlePreview(owned.map(prepared),{
              deck,locale,difficulty,music,finish,returnToDeck,quickStart
            });
          };
          const preview=button(rpsLabels[languages.indexOf(locale())]||rpsLabels[1],()=>launchRps(),'mvBattleV1Launch');
          if(deckSize===3){
            startStandard=()=>launchRps(true);
            const tactical=['能力値対戦','Stat duel','능력치 대전','属性值对战','能力值對戰','Duelo de atributos','Duel de caractéristiques','Werteduell'];
            const legacy=button(tactical[languages.indexOf(locale())]||tactical[1],start);
            legacy.disabled=team.length!==3;
            modes.append(legacy);
          }
          preview.id='mvBattleV1Preview';
          preview.disabled=team.length!==deckSize;
          dialog.append(preview);
        }
        dialog.append(modes);
        const go = button(t[7],startStandard,'duelGo');
        go.disabled = team.length !== deckSize;
        actions.append(button(t[6],()=>editTeam(shuffle(list).slice(0,deckSize))),go);
        if(deckSize===3&&hpStage&&window.MUSHIVERSEHPBattle){
          const hp=button(hpStage.label(),startHp,'duelHpOpen');
          hp.disabled=team.length!==3;
          actions.prepend(hp);
        }
        const count = el('h3',(deckSize===5?'5 vs 5':t[1])+' · '+team.length+'/'+deckSize);
        count.setAttribute('aria-live','polite');
        const save=button(j[0],()=>{
          try {
            localStorage.setItem(scoreKey()+deckKey(),JSON.stringify(team.map(c=>c.name)));
            if(allowFive)localStorage.setItem(scoreKey()+':preferredTeamSize',String(deckSize));
            editingTeam=false;
            savedMessage=j[1];
          }
          catch {savedMessage=x[6];}
        },'duelSaveDeck');
        save.disabled=team.length!==deckSize;
        actions.append(save);
        dialog.append(count,actions);
        if(savedMessage){const status=el('p',savedMessage);status.setAttribute('role','status');dialog.append(status);}
        dialog.append(settings());
        if(owner)dialog.append(el('small',localTrainingLabels[languages.indexOf(locale())]||localTrainingLabels[1]));
        dialog.append(storyPanel(),board(),dailyPanel());
        for (const card of team) dialog.append(button(card.name+' ×',()=>editTeam(team.filter(x=>x!==card)),'duelChip'));
        dialog.append(el('p',t[16].replaceAll('{n}',String(deckSize))));
        dialog.append(el('b',icons.map((v,i)=>v+t[i+2]).join('  ')));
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
          const node = tile(card,()=>editTeam(selected?team.filter(x=>x!==card):team.concat(card)),undefined,undefined,undefined,true);
          node.setAttribute('aria-pressed',String(selected));
          node.disabled = !selected && team.length===deckSize;
          grid.append(node);
        }
        dialog.append(grid);
      } else {
        const i = game.rounds.length;
        const area = game.terrain[reveal?i-1:i];
        const round = roundLabels[languages.indexOf(locale())] || roundLabels[1];
        const help=supportCopy[languages.indexOf(locale())]||supportCopy[1];
        const outcome = (a,b)=>t[a>b?9:a<b?10:11];
        title.textContent = (reveal?i:i+1)+'/'+game.terrain.length+' · '+icons[area]+t[area+2];
        const finished=i===game.terrain.length;
        if(!finished)dialog.append(el('h3',t[8]+'  '+game.score.join('  :  ')+'  CPU'));
        if(chapter!==null) dialog.append(el('p',j[2]+' '+(chapter+1)+' · '+j[5+chapter]+(game.boss?' · '+game.boss:'')));
        if (dailyDate) dialog.append(el('small',(monthly?j[3]:weekly?advancedText[10]+' · '+game.boss:dailyText[0])+' · '+dailyDate));
        if (reveal) {
          const r = game.rounds[i-1];
          const result = el('h3',round[0]+' '+i+'/'+game.terrain.length+' · '+outcome(r.a,r.b)+' · '+r.a+' vs '+r.b,'duelResult');
          grid.classList.add('duelPair');
          const forms=roundForms(r);
          const animate=!!(forms.player||forms.cpu) && lastMorphRound!==i;
          if(animate)lastMorphRound=i;
          grid.append(tile(r.card,null,area,r.boost,r.foe,false,0,forms.player,animate),
            tile(r.foe,null,area,r.enemyBoost,r.card,false,r.support?.reduction,forms.cpu,animate));
          if(r.support){
            const name=help[5+supportIDs.indexOf(r.support.id)*2];
            result.append(el('small',name+' · CPU −'+r.support.reduction,'duelSupportResult'));
          }
          if (finished) {
            const final = el('h2',round[2]+' · '+outcome(...game.score)+' · '+game.score.join(' : '));
            final.setAttribute('role','status');
            const points = pointsFor(game);
            if (points!==null) {
              final.className='duelVictory';
              final.append(el('div',points+(rank?' · '+x[9]+' '+rank:'')));
              if (saveFailed) final.append(el('small',x[6]));
            }
            if (dailyDate && points===null) final.append(el('div',String(duelPoints(game))));
            if (game.support?.used) final.append(el('small',help[1]));
            if (saveFailed && points===null) final.append(el('small',x[6]));
            if(earnedXp)final.append(el('small','+'+earnedXp+' XP','duelEarnedXp'));
            // Keep the match verdict above the last round, even on a small phone.
            dialog.append(final,button(t[13],start,'duelGo'),button(t[14],()=>{
              game=null;dailyDate=null;weekly=false;monthly=false;chapter=null;savedMessage='';
              sound?.stop();
              syncTeam();
            }));
            if(chapter!==null && chapter<2 && cleared>chapter) dialog.append(button(j[9],()=>{chapter++;start()},'duelNextChapter'));
            if(chapter===2 && cleared===3)dialog.append(el('strong',j[8]));
            dialog.append(result,grid);
            if(dailyDate)dialog.append(dailyPanel());
            else dialog.append(board());
          } else {
            dialog.append(result,button(round[1],()=>{reveal=false},'duelGo'),grid);
          }
        } else {
          dialog.append(el('p',game.terrain.map((v,j)=>(j===i?'▶ ':'')+icons[v]+t[v+2]).join(' → ')));
          const foe = game.cpu[i], type = affinity(foe);
          const skills = el('div',null,'duelSkills');
          for (const skill of [true,'awaken','ability']) {
            const btn=button(skill===true?'+3':skill==='awaken'?x[0]:abilityLabel[languages.indexOf(locale())] || abilityLabel[1],()=>{charged=charged===skill?false:skill});
            btn.disabled = !game.boost;
            btn.setAttribute('aria-pressed',String(charged===skill));
            skills.append(btn);
          }
          dialog.append(el('b','CPU · '+x[8]+' '+icons[type]+t[type+2]),
            el('p',x[2]+'   ▲ → ◆ → ● → ▲'),
            el('p',game.boost?round[3]:x[7]),skills,el('p',t[18]),grid);
          if (game.support && !game.support.used) {
            const index=supportIDs.indexOf(game.support.id);
            const support=el('section',null,'duelSupport');
            const info=el('div');
            const art=el('img');
            art.src='assets/support/'+game.support.id+'.svg';art.alt='';
            art.width=64;art.height=91;
            const use=button(help[selectedSupport?3:2],()=>{selectedSupport=!selectedSupport},'duelSupportUse');
            use.setAttribute('aria-pressed',String(selectedSupport));
            use.setAttribute('aria-label',help[selectedSupport?3:2]+' · '+help[5+index*2]);
            info.append(el('small',help[0]),el('strong',help[5+index*2]),el('p',help[6+index*2]),el('small',help[1]),use);
            support.append(art,info);
            dialog.insertBefore(support,grid);
          } else if(game.support?.carry) dialog.insertBefore(el('p',help[4],'duelSupport'),grid);
          for (const c of game.hand) grid.append(tile(c,()=>{
            reveal = play(game,c,charged,selectedSupport && game.support?.id);
            if(reveal && music)sound?.cue(game.rounds.length===game.terrain.length && game.score[0]>game.score[1],charged,game.rounds.length===game.terrain.length);
            if (reveal && game.rounds.length===game.terrain.length && !game.support?.used) {
              const previousResult=readRecord();
              record=recordResult(previousResult,game.score);
              record.recent=[[game.terrain.length,...game.score],...recentMatches(previousResult)].slice(0,10);
              try {localStorage.setItem(scoreKey()+':results',JSON.stringify(record));} catch {saveFailed=true;}
              if(owner && !dailyDate && chapter===null){
                const owned=new Set(currentPool().filter(c=>!c.loan).map(c=>c.name));
                const previous=readLocal(progressKey);
                const next=addPracticeXp(previous,game,owned,trainingCatalogue);
                try{
                  localStorage.setItem(scoreKey()+progressKey,JSON.stringify(next));xpByCard=next;
                  earnedXp=Object.keys(next).reduce((sum,name)=>sum+Math.max(0,next[name]-
                    (Object.hasOwn(previous||{},name)?cardProgress(previous[name]).xp:0)),0);
                }
                catch{saveFailed=true;}
              }
              if(chapter!==null) storyWin();
              if (dailyDate) saveDaily();
              else saveWin();
            }
            selectedSupport=charged=false;
          },area,charged,foe));
        }
      }
      if(game && game.rounds.length<game.terrain.length) dialog.append(musicButton());
      if(!hpTick){
        dialog.scrollTop=0;
        if (dialog.open) title.focus({preventScroll:true});
      }
    }
    let soloOpening=false;
    async function openSolo(storyStageId=null,firstPartnerOwner=null){
      if(soloOpening)return;
      soloOpening=true;
      const account=window.user?.id??null;
      const firstRecord=firstPartnerOwner&&firstPartnerOwner===account&&!storyStageId?window.mushiverseFirstPartnerState?.(account):null;
      if(firstPartnerOwner&&firstRecord?.status!=='pending'){soloOpening=false;return false;}
      entry.disabled=true;
      try{
        if(typeof window.mushiverseOpenBattlePreview!=='function'){
          const module=await import('./battle-v1-preview.mjs');
          module.mountBattleV1Preview();
        }
        if((window.user?.id??null)!==account)return;
        if(typeof window.mushiverseOpenBattlePreview!=='function')throw Error('Battle unavailable');
        const raw=readCards(), localCounts=new Map();
        for(const card of raw)if(card?.name)localCounts.set(card.name,(localCounts.get(card.name)||0)+1);
        const wallet=account?(window.mushiverseDuelCards?.()||new Map()):new Map();
        const walletCounts=account?(window.mushiverseDuelCardCounts?.()||new Map()):new Map();
        const hasSeraph=!!account&&window.mushiverseHasDuelSeraph?.()===true;
        const roster=pool(species,raw,hasSeraph,3,wallet).filter(c=>!c.loan&&c.name!==seraph)
          .map(c=>({...c,copies:(localCounts.get(c.name)||0)+(walletCounts.get(c.name)||0)}));
        const valzenoxName='蝕月甲帝ヴァルゼノクス';
        let valzenoxEdition;
        if(account && !firstRecord && window.db?.from){
          try {
            const {data,error}=await window.db.from('valzenox_editions').select('edition').eq('user_id',account).order('edition').limit(1);
            if(!error && [1,2,3].includes(data?.[0]?.edition))valzenoxEdition=data[0].edition;
          } catch { /* Ordinary offline battles still use the available roster. */ }
          if(window.user?.id!==account)return false;
        }
        if(valzenoxEdition)roster.push({name:valzenoxName,rarity:'LR',stats:[8,10,7],trait:1,copies:1,edition:valzenoxEdition,species:'stag'});
        const opponents=species.filter(([name,rarity])=>name!==seraph&&rarity!=='LR')
          .map(([name,rarity])=>({name,rarity,stats:ratings(name),copies:1,loan:true}));
        if(!opponents.length)throw Error('Battle catalogue unavailable');
        const stillOwned=name=>{
          if((window.user?.id??null)!==account)return false;
          if(name===valzenoxName)return !!valzenoxEdition;
          return readCards().some(card=>card?.name===name)||(!!account&&window.mushiverseDuelCards?.()?.has(name)===true);
        };
        let firstPartner=firstRecord?{owner:account,name:firstRecord.card.name,legacy:firstRecord.source==='legacy-device',finish:status=>window.mushiverseFirstPartnerBattleFinish?.(account,status)}:null;
        if(firstPartner&&!firstPartner.legacy){
          const proof=await window.mushiverseBeginFirstPartnerProof?.(account);
          if(!proof||(window.user?.id??null)!==account)return false;
          firstPartner={...firstPartner,finalHand:proof.finalHand,recordStep:(turn,hand,special)=>window.mushiverseRecordFirstPartnerStep?.(account,proof.attempt,turn,hand,special)};
        }
        return window.mushiverseOpenBattlePreview(roster,{opponents,assistOwned:hasSeraph,stillOwned,firstPartner,
          storyStageId,canAssist:()=>!!account&&(window.user?.id??null)===account&&window.mushiverseHasDuelSeraph?.()===true,
           resolveAssist:account&&!firstPartner&&typeof window.mushiverseResolveDuelSeraph==='function'?()=>window.mushiverseResolveDuelSeraph():null,locale,music,difficulty,
          returnToDeck:()=>{if((window.user?.id??null)===account)openSolo();}});
      }catch{
        entry.textContent=locale()==='ja'?'バトルを開けませんでした。もう一度押してね。':'Could not open battle. Tap to try again.';
      }finally{entry.disabled=false;soloOpening=false;}
    }
    if(singleOnly){window.mushiverseOpenStoryBattle=stageId=>openSolo(stageId);window.mushiverseStartFirstPartnerBattle=owner=>openSolo(null,owner);}
    entry.onclick=()=>{
      if(singleOnly){openSolo();return;}
      if (dialog.open) return;
      dailyDate=null;
      owner=window.user?.id; weekly=false;guide=0;reopenGuide=false;record=readRecord();
      monthly=false; chapter=null;
      xpByCard=owner?readLocal(progressKey):null;
      duplicates=duplicateLevels(trainingCatalogue,owner?readCards():[],owner?(window.mushiverseDuelCardCounts?.()||new Map()):new Map());
      const progress=readLocal(':chapters');
      cleared=Number.isInteger(progress)&&progress>=0&&progress<=3?progress:0;
      openSavedDeck();
      game=null;
      render();
      dialog.showModal();
    };
    dialog.onclose=()=>{
      if (dialog.open) return;
      sound?.stop();
      hpStage?.stop();
      dialog.replaceChildren();
      list=team=game=owner=scores=xpByCard=null;
      entry.focus({preventScroll:true});
    };
    document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open)dialog.close()});
    window.addEventListener?.('mushiverse:duel-inventory',()=>{
      if(!dialog.open)return;
      const scroll=dialog.scrollTop;
      if(syncTeam()){
        render();
        dialog.scrollTop=scroll;
      }
    });
    document.addEventListener('mushiverse:language-changed',translate);
    translate();
  }
  window.mushiverseBattle = Object.freeze({mount,ratings,pool,match,play,power,offerPracticeSupport,roundForms,strongestStat,scoutingPanel,pointsFor,bests,challengeDate,dailyMatch,readDailyBest,restoreDeck,monthlyMatch,monthStart,weeklyMatch,weekStart,tuneCPU,recordResult,recentMatches,attributes,ability,cardProgress,addPracticeXp,duplicateCounts,duplicateLevels,hpExperience});
})();
