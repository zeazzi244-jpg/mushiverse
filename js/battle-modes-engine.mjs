// Pure two-mode battle rules. No purchases, inventory, or persistence side effects.
export const BATTLE_MODES = Object.freeze({ CLASSIC: 'classic', STRATEGY: 'strategy' });
export const HANDS = Object.freeze(['rock', 'scissors', 'paper']);
const WINS = Object.freeze({ rock: 'scissors', scissors: 'paper', paper: 'rock' });
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export function compareHands(a, b) {
  if (!HANDS.includes(a) || !HANDS.includes(b)) throw new Error('Invalid hand');
  return a === b ? 0 : WINS[a] === b ? 1 : -1;
}
function normalizeTeam(cards) {
  if (!Array.isArray(cards) || cards.length !== 5) throw new Error('Exactly five cards required');
  return cards.map((card, index) => {
    if (!card || !Number.isFinite(card.hp) || card.hp <= 0 || !Number.isFinite(card.attack) || card.attack < 0) throw new Error('Invalid card stats');
    return { id: String(card.id ?? index), hp: Math.ceil(card.hp), maxHp: Math.ceil(card.hp), attack: card.attack, element: card.element ?? null, gauge: 0 };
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
  if (attacker) {
    const multiplier = state.mode === BATTLE_MODES.STRATEGY ? clamp(Number(options.elementMultiplier ?? 1), 0.5, 1.5) : 1;
    damage = Math.max(1, Math.floor(attacker.attack * multiplier));
    defender.hp = Math.max(0, defender.hp - damage);
    attacker.gauge = clamp(attacker.gauge + 20, 0, 100);
  } else {
    player[p].gauge = clamp(player[p].gauge + 10, 0, 100);
    cpu[c].gauge = clamp(cpu[c].gauge + 10, 0, 100);
  }
  const winner = activeIndex(cpu) === -1 ? 'player' : activeIndex(player) === -1 ? 'cpu' : null;
  const event = { turn: state.turn + 1, playerHand, cpuHand, outcome, damage, winner };
  return { ...state, player, cpu, turn: state.turn + 1, winner, history: [...state.history, event] };
}
