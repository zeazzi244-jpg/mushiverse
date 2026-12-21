// Pure two-mode battle rules. No purchases, inventory, or persistence side effects.
export const BATTLE_MODES = Object.freeze({ CLASSIC: 'classic', STRATEGY: 'strategy' });
export const HANDS = Object.freeze(['rock', 'scissors', 'paper']);
const WINS = Object.freeze({ rock: 'scissors', scissors: 'paper', paper: 'rock' });
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
// Identical competitive stat budgets regardless of rarity. Rarity is visual/collectible.
export const BALANCE = Object.freeze({ statBudget: 120, minAttack: 8, maxAttack: 24, minHp: 48, maxHp: 96, minDamage: 1, maxDamageRatio: 0.35, elementMin: 0.85, elementMax: 1.15 });
export function balancedStats(card) {
  if (!card || !Number.isFinite(card.attack) || !Number.isFinite(card.hp) || card.attack < 0 || card.hp <= 0) throw new Error('Invalid card stats');
  const rawAttack = clamp(card.attack, BALANCE.minAttack, BALANCE.maxAttack);
  const attack = Math.round(rawAttack);
  // Both sides receive exactly the same budget; no rarity-based combat boost.
  const hp = clamp(BALANCE.statBudget - attack * 3, BALANCE.minHp, BALANCE.maxHp);
  return { attack, hp };
}
// Cyclic elemental matchup: forest > storm > flame > forest.
// Unknown or matching elements remain neutral; no rarity modifier.
export const ELEMENTS = Object.freeze(['forest', 'storm', 'flame']);
export function elementMultiplier(attackerElement, defenderElement) {
  if (!ELEMENTS.includes(attackerElement) || !ELEMENTS.includes(defenderElement) || attackerElement === defenderElement) return 1;
  const wins = { forest: 'storm', storm: 'flame', flame: 'forest' };
  return wins[attackerElement] === defenderElement ? BALANCE.elementMax : BALANCE.elementMin;
}
export function compareHands(a, b) {
  if (!HANDS.includes(a) || !HANDS.includes(b)) throw new Error('Invalid hand');
  return a === b ? 0 : WINS[a] === b ? 1 : -1;
}
function normalizeTeam(cards) {
  return cards.map((card, index) => {
    if (!card || !Number.isFinite(card.hp) || card.hp <= 0 || !Number.isFinite(card.attack) || card.attack < 0) throw new Error('Invalid card stats');
    const stats = balancedStats(card);
    const id=String(card.id ?? index);
    return { id, hp:stats.hp, maxHp:stats.hp, attack:stats.attack,
      defense:Number.isFinite(card.defense)?clamp(card.defense,0,24):0,
      speed:Number.isFinite(card.speed)?clamp(card.speed,0,24):0,
      trait:card.trait??0, rarity:card.rarity??'N', element:card.element??null,
      species:typeof card.species==='string'?card.species:'',
      gauge:0, turns:0 };
  });
}
export function createBattle(playerCards, cpuCards, mode = BATTLE_MODES.CLASSIC) {
  if (!Object.values(BATTLE_MODES).includes(mode)) throw new Error('Invalid mode');
  if (!Array.isArray(playerCards) || !Array.isArray(cpuCards) ||
      ![3, 5].includes(playerCards.length) || cpuCards.length !== playerCards.length) {
    throw new Error('Both teams must have three or five cards of equal size');
  }
  return { mode, player: normalizeTeam(playerCards), cpu: normalizeTeam(cpuCards), turn: 0, winner: null, history: [] };
}
// Duplicate boosts apply only to single-card practice.
export function createSingleBattle(playerCard, cpuCard, mode = BATTLE_MODES.CLASSIC, level=0) {
  if (!Object.values(BATTLE_MODES).includes(mode)) throw new Error('Invalid mode');
  const player=normalizeTeam([playerCard]), cpu=normalizeTeam([cpuCard]);
  const boost=playerCard.rarity==='LR'||playerCard.loan||!Number.isInteger(level)?0:clamp(level,0,4);
  player[0].attack=clamp(player[0].attack+boost,BALANCE.minAttack,BALANCE.maxAttack);
  player[0].hp=player[0].maxHp=clamp(player[0].hp+Math.floor(boost/2)*2,BALANCE.minHp,BALANCE.maxHp);
  return {mode,player,cpu,turn:0,winner:null,history:[]};
}
function activeIndex(team) { return team.findIndex(card => card.hp > 0); }
export function resolveTurn(state, playerHand, cpuHand, options = {}) {
  if (state.winner) throw new Error('Battle already finished');
  const outcome = compareHands(playerHand, cpuHand);
  const player = state.player.map(card => ({ ...card }));
  const cpu = state.cpu.map(card => ({ ...card }));
  const p = activeIndex(player), c = activeIndex(cpu);
  if (p < 0 || c < 0) throw new Error('Invalid battle state');
  player[p].turns++; cpu[c].turns++;
  const attacker = outcome === 1 ? player[p] : outcome === -1 ? cpu[c] : null;
  const defender = outcome === 1 ? cpu[c] : outcome === -1 ? player[p] : null;
  let damage = 0;
  let skillUsed = false;
  let kind='tie';
  const before=defender?.hp??0;
  if (attacker) {
    const rawMultiplier = options.elementMultiplier === undefined
      ? elementMultiplier(attacker.element, defender.element)
      : Number(options.elementMultiplier);
    const multiplier = state.mode === BATTLE_MODES.STRATEGY && Number.isFinite(rawMultiplier)
      ? clamp(rawMultiplier, BALANCE.elementMin, BALANCE.elementMax) : 1;
    const skillRequested = state.mode === BATTLE_MODES.STRATEGY &&
      (outcome === 1 ? options.playerSkill : options.cpuSkill) === true;
    const skillReady = skillRequested && attacker.gauge >= 100;
    const hand=outcome===1?playerHand:cpuHand;
    const strategy=state.mode===BATTLE_MODES.STRATEGY;
    const guarded=strategy && defender.defense>attacker.attack && hand==='rock';
    const critical=strategy && attacker.speed>defender.speed && hand==='scissors';
    kind=skillReady?'special':guarded?'guard':critical?'critical':'attack';
    const platinum=attacker.trait===3 && attacker.rarity==='LR';
    const specialty=platinum?attacker.hp<=attacker.maxHp/2:hand===HANDS[attacker.trait];
    const bonus=skillReady?(specialty?1.25:1.2):guarded?0.85:critical?1.12:1;
    const cap=Math.min(before,Math.max(1,Math.floor(defender.maxHp*BALANCE.maxDamageRatio)));
    damage=clamp(Math.floor(attacker.attack*multiplier*bonus),BALANCE.minDamage,cap);
    if (skillReady) { attacker.gauge = 0; skillUsed = true; }
    defender.hp = Math.max(0, defender.hp - damage);
    attacker.gauge = clamp(attacker.gauge + (skillReady ? 0 : 20), 0, 100);
    defender.gauge=clamp(defender.gauge+10,0,100);
  } else {
    player[p].gauge = clamp(player[p].gauge + 10, 0, 100);
    cpu[c].gauge = clamp(cpu[c].gauge + 10, 0, 100);
  }
  // Three-card matches end at two knockouts (best of three); legacy five-card and solo practice keep their own rules.
  const knockoutLimit=state.player.length===3&&state.cpu.length===3?2:state.player.length;
  const playerOut=player.filter(card=>card.hp<=0).length;
  const cpuOut=cpu.filter(card=>card.hp<=0).length;
  const winner=cpuOut>=knockoutLimit?'player':playerOut>=knockoutLimit?'cpu':null;
  const event = {turn:state.turn+1, playerHand,cpuHand, outcome,damage,skillUsed,kind,winner,
    playerIndex:p,cpuIndex:c, before, after:defender?.hp??0, knockout:!!defender && defender.hp===0,
    automatic:options.automatic===true};
  return { ...state, player, cpu, turn:state.turn+1, winner, history:[...state.history.slice(-79),event] };
}
export function damageTotals(state) {
  const lost=team=>team.reduce((sum,card)=>sum+card.maxHp-card.hp,0);
  return {dealt:lost(state.cpu),taken:lost(state.player)};
}
