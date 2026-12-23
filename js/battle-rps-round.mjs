// Independent simultaneous rock-paper-scissors round logic.
// No coin, IAP, inventory, or combat stat mutations.
export const CHOICE_WINDOW_MS = 20_000;
export const HANDS = Object.freeze(['rock', 'scissors', 'paper']);
export function createRound(startedAt) {
  if (!Number.isFinite(startedAt)) throw new TypeError('Invalid start time');
  return { startedAt, deadline: startedAt + CHOICE_WINDOW_MS, choices: { player: null, opponent: null }, resolved: false };
}
export function remainingMs(round, now) {
  return Math.max(0, round.deadline - now);
}
export function submitHand(round, side, hand, now) {
  if (!['player','opponent'].includes(side)) throw new Error('Invalid side');
  if (!HANDS.includes(hand)) throw new Error('Invalid hand');
  if (!Number.isFinite(now) || now < round.startedAt || now >= round.deadline) return { round, accepted: false, reason: 'outside_window' };
  if (round.resolved || round.choices[side] !== null) return { round, accepted: false, reason: 'already_locked' };
  return { round: { ...round, choices: { ...round.choices, [side]: hand } }, accepted: true };
}
export function resolveRound(round, now) {
  if (round.resolved) return { status: 'already_resolved' };
  const { player, opponent } = round.choices;
  if ((!player || !opponent) && now < round.deadline) return { status: 'waiting', remainingMs: remainingMs(round, now) };
  if (!player || !opponent) return { status: 'timeout', player, opponent };
  if (player === opponent) return { status: 'resolved', winner: 'draw', player, opponent };
  const wins = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
  return { status: 'resolved', winner: wins[player] === opponent ? 'player' : 'opponent', player, opponent };
}
