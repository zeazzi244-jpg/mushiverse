import { BATTLE_MODES, createBattle, createSingleBattle, resolveTurn } from './battle-modes-engine.mjs';
// Adapt the existing card-battle's {name, rarity, stats:[attack,defense,speed]}
// without changing ownership, IAP, or inventory. CPU uses only public history.
export function toBattleCards(cards) {
  if (!Array.isArray(cards) || cards.length !== 5) throw new Error('Five-card deck required');
  return cards.map((card, index) => {
    if (!card || !Array.isArray(card.stats) || card.stats.length !== 3 || card.stats.some(v => !Number.isFinite(v))) throw new Error('Invalid legacy card');
    const [attack, defense] = card.stats;
    return { id: card.name ?? String(index), hp: 60 + defense * 2, attack: 8 + attack, element: card.element ?? null };
  });
}
export function startFiveCardBattle(playerCards, cpuCards, mode = BATTLE_MODES.CLASSIC) {
  return createBattle(toBattleCards(playerCards), toBattleCards(cpuCards), mode);
}
export function startSingleCardBattle(card, opponent, mode = BATTLE_MODES.CLASSIC) {
  const adapt=(unit)=>{
    const [attack, defense]=unit.stats;
    return {id:unit.name,hp:60+defense*2,attack:8+attack,element:unit.element,rarity:unit.rarity,loan:unit.loan};
  };
  return createSingleBattle(adapt(card),adapt(opponent),mode,card.duplicateLevel);
}
export function chooseCpuHand(state, random = Math.random) {
  const hands = ['rock', 'scissors', 'paper'];
  // No access to the player's pending choice. On hard mode, react only to past habits.
  const previous = state.history.slice(-6).map(event => event.playerHand);
  if (state.mode !== BATTLE_MODES.STRATEGY || previous.length < 3 || random() < 0.5) {
    return hands[Math.min(2, Math.floor(random() * 3))];
  }
  const counts = hands.map(hand => previous.filter(h => h === hand).length);
  const common = hands[counts.indexOf(Math.max(...counts))];
  return { rock: 'paper', scissors: 'rock', paper: 'scissors' }[common];
}
export function playFiveCardTurn(state, playerHand, random = Math.random, options = {}) {
  const cpuHand = chooseCpuHand(state, random);
  return resolveTurn(state, playerHand, cpuHand, options);
}
