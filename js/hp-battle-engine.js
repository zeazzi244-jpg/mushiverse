/* MUSHIVERSE HP battle prototype: isolated from inventory, IAP and ranked scores. */
(() => {
  'use strict';
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  function fighter(card) {
    if (!card || typeof card.name !== 'string' || !Array.isArray(card.stats) ||
        card.stats.length !== 3 || !card.stats.every(n => Number.isFinite(n) && n >= 0 && n <= 100)) {
      throw Error('invalid fighter');
    }
    const [attack, defense, speed] = card.stats;
    return { name: card.name, rarity: card.rarity, trait: card.trait, growth: card.growth || 0, stats: [attack, defense, speed], hp: 50 + defense * 5,
      maxHp: 50 + defense * 5, guard: false, counter: false, energy: 0 };
  }
  function createBattle(allyCards, enemyCards) {
    if (!Array.isArray(allyCards) || !Array.isArray(enemyCards) ||
        allyCards.length !== 3 || enemyCards.length !== 3) throw Error('3 vs 3 required');
    return { ally: allyCards.map(fighter), enemy: enemyCards.map(fighter),
      active: [0, 0], turn: 0, winner: null, log: [] };
  }
  function act(state, side, move) {
    if (!state || state.winner || !['ally','enemy'].includes(side) ||
        !['attack','guard','special'].includes(move) || state.turn % 2 !== (side === 'ally' ? 0 : 1)) return false;
    const own = state[side][state.active[side === 'ally' ? 0 : 1]];
    const otherSide = side === 'ally' ? 'enemy' : 'ally';
    const otherIndex = side === 'ally' ? 1 : 0;
    const opponent = state[otherSide][state.active[otherIndex]];
    if (!own || !opponent || own.hp <= 0 || opponent.hp <= 0 || (move === 'special' && own.energy < 2)) return false;
    let damage = 0;
    let counter = false;
    if (move === 'guard') own.guard = true;
    else {
      counter = own.counter;
      own.counter = false;
      const base = Math.max(7, Math.round(own.stats[0] * 3 - opponent.stats[1] + Math.trunc((own.stats[2] - opponent.stats[2])/4)));
      damage = clamp(Math.round(base * (move === 'special' ? 1.8 : 1) * (opponent.guard ? 0.5 : 1) * (counter ? 1.25 : 1)), 1, opponent.hp);
      opponent.hp = clamp(opponent.hp - damage, 0, opponent.maxHp);
      if (opponent.guard && opponent.hp) opponent.counter = true;
      opponent.guard = false;
      if (move === 'special') own.energy -= 2;
      else own.energy = clamp(own.energy + 1, 0, 2);
    }
    state.log.push({side, move, attacker: own.name, defender: opponent.name, damage, counter, knockout: opponent.hp === 0, remaining: opponent.hp});
    if (opponent.hp === 0) {
      state.active[otherIndex]++;
      if (state.active[otherIndex] === 3) state.winner = side;
    }
    state.turn++;
    return true;
  }
  function cpuMove(state, difficulty=1) {
    const foe=state.enemy[state.active[1]], player=state.ally[state.active[0]];
    if(!foe || !player || state.winner)return null;
    if(foe.energy>=2 && (!player.guard || player.hp<=10))return 'special';
    const last=state.log[state.log.length-1];
    const previous=state.log[state.log.length-2];
    if(difficulty>=1 && foe.hp>10 && player.energy===2 && !player.guard &&
       !foe.guard && last?.move==='attack' && previous?.move!=='guard')return 'guard';
    return 'attack';
  }
  window.MUSHIVERSEHPBattle = Object.freeze({ createBattle, act, cpuMove });
})();
