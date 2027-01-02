// Shared validation helpers for future server-authoritative online battles.
// No network calls or production state changes.
export const BATTLE_MODES = Object.freeze(['cpu', 'ranked', 'friend']);
export const HANDS = Object.freeze(['rock', 'scissors', 'paper']);
export const ROUND_DURATION_MS = 10_000;
export function normalizePassphrase(input) {
  if (typeof input !== 'string') throw new TypeError('passphrase must be text');
  const value = input.normalize('NFC');
  const length = Array.from(value).length;
  if (length < 1 || length > 64 || new TextEncoder().encode(value).length > 256 ||
      /[\u0000-\u001f\u007f-\u009f]/u.test(value)) {
    throw new RangeError('passphrase must be 1–64 characters without controls');
  }
  return value;
}
export function validateHand(hand) {
  if (!HANDS.includes(hand)) throw new RangeError('invalid hand');
  return hand;
}
export function outcome(a, b) {
  validateHand(a); validateHand(b);
  if (a === b) return 0;
  return (a === 'rock' && b === 'scissors') ||
    (a === 'scissors' && b === 'paper') ||
    (a === 'paper' && b === 'rock') ? 1 : -1;
}
export function createRound({ playerIds, now, durationMs = ROUND_DURATION_MS }) {
  if (!Array.isArray(playerIds) || playerIds.length !== 2 ||
      playerIds.some(x => typeof x !== 'string' || !x) ||
      playerIds[0] === playerIds[1]) throw new RangeError('two distinct players required');
  if (!Number.isFinite(now) || !Number.isFinite(durationMs) || durationMs <= 0) throw new RangeError('invalid deadline');
  return { playerIds: [...playerIds], deadline: now + durationMs, hands: Object.create(null), resolved: false };
}
export function submitHand(round, playerId, hand, now) {
  if (round.resolved) throw new Error('round already resolved');
  if (!round.playerIds.includes(playerId)) throw new Error('not a participant');
  if (!Number.isFinite(now) || now > round.deadline) throw new Error('round expired');
  validateHand(hand);
  if (Object.hasOwn(round.hands, playerId)) throw new Error('hand already committed');
  round.hands[playerId] = hand;
  return round.playerIds.every(id => Object.hasOwn(round.hands, id));
}
export function revealRound(round, now) {
  if (round.resolved) throw new Error('round already resolved');
  const complete = round.playerIds.every(id => Object.hasOwn(round.hands, id));
  if (!complete && now < round.deadline) throw new Error('hands still hidden');
  round.resolved = true;
  const [a,b] = round.playerIds;
  return { hands: { [a]: round.hands[a] ?? null, [b]: round.hands[b] ?? null },
    winner: complete ? outcome(round.hands[a], round.hands[b]) : null,
    timedOut: !complete };
}
