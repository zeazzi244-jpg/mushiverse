// MUSHIVERSE 3D battle foundation. Pure logic; no purchases, coins or user records touched.
export const CHOICES = Object.freeze(["rock", "scissors", "paper"]);
export const TURN_SECONDS = 30;
const beats = { rock: "scissors", scissors: "paper", paper: "rock" };
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function normalizeCard(card) {
  if (!card || !Number.isFinite(card.maxHp) || card.maxHp <= 0) throw new Error("Invalid card HP");
  return { ...card, maxHp: Math.round(card.maxHp), hp: clamp(Math.round(card.hp ?? card.maxHp), 0, Math.round(card.maxHp)), attack: clamp(Number(card.attack) || 1, 1, 100000) };
}
export function createBattle(playerCards, enemyCards, now = Date.now()) {
  if (![playerCards, enemyCards].every(cards => Array.isArray(cards) && cards.length === 3)) throw new Error("Exactly three cards per side required");
  return { player: playerCards.map(normalizeCard), enemy: enemyCards.map(normalizeCard), playerActive: 0, enemyActive: 0, turn: 1, deadline: now + TURN_SECONDS * 1000, phase: "choose", events: [], winner: null };
}
export function remainingSeconds(state, now = Date.now()) { return Math.max(0, Math.ceil((state.deadline - now) / 1000)); }
export function hpDisplay(card) { return { current: card.hp, max: card.maxHp, ratio: card.hp / card.maxHp, color: card.hp / card.maxHp <= .25 ? "red" : card.hp / card.maxHp <= .5 ? "yellow" : "green" }; }
export function resolveTurn(state, playerChoice, enemyChoice, now = Date.now()) {
  if (state.phase !== "choose") throw new Error("Battle is not accepting choices");
  if (!CHOICES.includes(enemyChoice) || (playerChoice !== null && !CHOICES.includes(playerChoice))) throw new Error("Invalid choice");
  if (remainingSeconds(state, now) === 0) playerChoice = null;
  const player = state.player.map(c => ({ ...c })), enemy = state.enemy.map(c => ({ ...c }));
  const events = []; let winner = null;
  const attacker = playerChoice === null ? "enemy" : playerChoice === enemyChoice ? null : beats[playerChoice] === enemyChoice ? "player" : "enemy";
  if (attacker) {
    const attacking = attacker === "player" ? player[state.playerActive] : enemy[state.enemyActive];
    const defending = attacker === "player" ? enemy[state.enemyActive] : player[state.playerActive];
    const damage = Math.max(1, Math.round(attacking.attack));
    defending.hp = Math.max(0, defending.hp - damage);
    events.push({ type: "damage", side: attacker === "player" ? "enemy" : "player", amount: damage, remainingHp: defending.hp, animation: "impact" });
  } else events.push({ type: "draw", animation: "clash" });
  const next = { ...state, player, enemy, events, turn: state.turn + 1, deadline: now + TURN_SECONDS * 1000 };
  for (const side of ["player", "enemy"]) {
    const activeKey = side + "Active", cards = next[side];
    if (cards[next[activeKey]].hp === 0) {
      const replacement = cards.findIndex(c => c.hp > 0);
      if (replacement >= 0) { next[activeKey] = replacement; events.push({ type: "switch", side, index: replacement, animation: "entrance" }); }
      else winner = side === "player" ? "enemy" : "player";
    }
  }
  next.winner = winner; next.phase = winner ? "finished" : "choose";
  return next;
}
