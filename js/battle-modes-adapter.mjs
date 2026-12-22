import {BATTLE_MODES, HANDS, createBattle, createSingleBattle, resolveTurn} from './battle-modes-engine.mjs';

function adapt(card,index) {
  if(!card || !Array.isArray(card.stats) || card.stats.length!==3 || !card.stats.every(Number.isFinite))throw new Error('Invalid card');
  const [attack,defense,speed]=card.stats;
  const affinity=card.stats.indexOf(Math.max(...card.stats));
  const seraph=card.name==='創世の白蝶・アルバセラフ' && card.rarity==='LR';
  return {id:card.name??String(index),hp:60+defense*2,attack:8+attack,defense:8+defense,speed,
    element:card.element??['forest','storm','flame'][affinity],rarity:card.rarity,loan:card.loan,trait:seraph?3:affinity,
    species:typeof card.species==='string'?card.species:typeof card.slug==='string'?card.slug:''};
}
export function toBattleCards(cards) {
  if(!Array.isArray(cards)||![2,3,5].includes(cards.length))throw new Error('Two-, three- or five-card deck required');
  return cards.map(adapt);
}
export function startTeamBattle(playerCards,cpuCards,mode=BATTLE_MODES.CLASSIC) {
  return createBattle(toBattleCards(playerCards),toBattleCards(cpuCards),mode);
}
export function startFiveCardBattle(playerCards,cpuCards,mode=BATTLE_MODES.CLASSIC) {
  if(playerCards?.length!==5 || cpuCards?.length!==5)throw new Error('Five-card deck required');
  return startTeamBattle(playerCards,cpuCards,mode);
}
export function startSingleCardBattle(card,opponent,mode=BATTLE_MODES.CLASSIC) {
  return createSingleBattle(adapt(card,0),adapt(opponent,0),mode,card.duplicateLevel);
}
export function chooseCpuHand(state,random=Math.random,difficulty=1) {
  const sample=choices=>choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];
  const previous=state.history.slice(-6);
  const chance=[0,0.35,0.52,0.65][difficulty]??0.35;
  if(state.mode!==BATTLE_MODES.STRATEGY||previous.length<3||random()>=chance)return sample(HANDS);
  const counts=HANDS.map(hand=>previous.filter(event=>event.playerHand===hand).length);
  const likely=sample(HANDS.filter((_,i)=>counts[i]===Math.max(...counts)));
  return {rock:'paper',scissors:'rock',paper:'scissors'}[likely];
}
export function playBattleTurn(state,playerHand,random=Math.random,options={}) {
  const cpuHand=chooseCpuHand(state,random,options.difficulty);
  const opponent=state.player.find(card=>card.hp>0), cpu=state.cpu.find(card=>card.hp>0);
  const cpuSkill=cpu?.gauge===100 && (options.difficulty!==0 || opponent?.hp>cpu.attack);
  return resolveTurn(state,playerHand,cpuHand,{...options,cpuSkill:options.cpuSkill??cpuSkill});
}
export {playBattleTurn as playFiveCardTurn};
