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
  if (!Array.isArray(cards) || cards.length !== 5) throw new Error('Exactly five cards required');
  return cards.map((card, index) => {
    if (!card || !Number.isFinite(card.hp) || card.hp <= 0 || !Number.isFinite(card.attack) || card.attack < 0) throw new Error('Invalid card stats');
    const stats = balancedStats(card);
    return { id: String(card.id ?? index), hp: stats.hp, maxHp: stats.hp, attack: stats.attack, element: card.element ?? null, gauge: 0 };
  });
}
export function createBattle(playerCards, cpuCards, mode = BATTLE_MODES.CLASSIC) {
  if (!Object.values(BATTLE_MODES).includes(mode)) throw new Error('Invalid mode');
  return { mode, player: normalizeTeam(playerCards), cpu: normalizeTeam(cpuCards), turn: 0, winner: null, history: [] };
}
function activeIndex(team) { return team.findIndex(card => card.hp > 0); }
export function resolveTurn(state, playerHand, cpuHand, options = {}) {
  if (state.winner) throw new Error('Battle already finished');
  const outcome = compareHands(playerHand, cpuHand);
  const player = state.player.map(card => ({ ...card }));
  const cpu = state.cpu.map(card => ({ ...card }));
  const p = activeIndex(player), c = activeIndex(cpu);
  if (p < 0 || c < 0) throw new Error('Invalid battle state');
  const attacker = outcome === 1 ? player[p] : outcome === -1 ? cpu[c] : null;
  const defender = outcome === 1 ? cpu[c] : outcome === -1 ? player[p] : null;
  let damage = 0;
  let skillUsed = false;
  if (attacker) {
    const rawMultiplier = options.elementMultiplier === undefined
      ? elementMultiplier(attacker.element, defender.element)
      : Number(options.elementMultiplier);
    const multiplier = state.mode === BATTLE_MODES.STRATEGY && Number.isFinite(rawMultiplier)
      ? clamp(rawMultiplier, BALANCE.elementMin, BALANCE.elementMax) : 1;
    const skillRequested = state.mode === BATTLE_MODES.STRATEGY &&
      (outcome === 1 ? options.playerSkill : options.cpuSkill) === true;
    const skillReady = skillRequested && attacker.gauge >= 100;
    const skillBonus = skillReady ? 1.2 : 1;
    damage = clamp(Math.floor(attacker.attack * multiplier * skillBonus), BALANCE.minDamage, Math.max(1, Math.floor(defender.maxHp * BALANCE.maxDamageRatio)));
    if (skillReady) { attacker.gauge = 0; skillUsed = true; }
    defender.hp = Math.max(0, defender.hp - damage);
    attacker.gauge = clamp(attacker.gauge + (skillReady ? 0 : 20), 0, 100);
  } else {
    player[p].gauge = clamp(player[p].gauge + 10, 0, 100);
    cpu[c].gauge = clamp(cpu[c].gauge + 10, 0, 100);
  }
  const winner = activeIndex(cpu) === -1 ? 'player' : activeIndex(player) === -1 ? 'cpu' : null;
  const event = { turn: state.turn + 1, playerHand, cpuHand, outcome, damage, skillUsed, winner };
  return { ...state, player, cpu, turn: state.turn + 1, winner, history: [...state.history, event] };
}
