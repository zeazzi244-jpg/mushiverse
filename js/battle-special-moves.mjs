// Deterministic, original special-move identity for every battle insect.
// Presentation only: combat damage, rarity odds, inventory and IAP stay unchanged.
const MOVES=Object.freeze([
  ['翠嵐ブレイク','森の力をまとった突進','Verdant Break'],
  ['雷光スパイラル','稲妻をまとった連続攻撃','Thunder Spiral'],
  ['紅蓮クラッシュ','炎のような衝撃波','Crimson Crash'],
  ['白金セラフィック・ノヴァ','白金の光が広がる神話級の一撃','Platinum Seraphic Nova']
]);
const VARIANTS=Object.freeze([
  ['ホーン','Horn'],['ファング','Fang'],['ウイング','Wing'],
  ['ストライク','Strike'],['バースト','Burst'],['インパクト','Impact']
]);
export function specialMoveFor(card){
  const id=String(card?.id??card?.name??'');
  const trait=card?.trait===3?3:Math.max(0,Math.min(2,Number.isInteger(card?.trait)?card.trait:0));
  const hash=Array.from(id).reduce((n,c)=>(Math.imul(n,33)+c.codePointAt(0))>>>0,5381);
  const variant=VARIANTS[hash%VARIANTS.length];
  const identity=String(card?.species??'')+' '+id;
  const species=/クワ|鍬形|stag/i.test(identity)?'stag':/カブト|兜|rhinoceros/i.test(identity)?'rhino':/蝶|蛾|butterfly|moth|セラフ/i.test(identity)?'wing':/カマキリ|mantis/i.test(identity)?'mantis':/トンボ|dragonfly/i.test(identity)?'wing':'insect';
  const [base,description,english]=MOVES[trait];
  const isSeraph=trait===3&&card?.rarity==='LR';
  const choreography=species==='insect'?'charge':species;
  return Object.freeze({
    key:trait,
    name:isSeraph?base:id+'・'+base+'・'+variant[0],
    en:isSeraph?english:english+' '+variant[1]+' · '+id,
    description,
    // Distinguishes insects within the same element without stat inflation.
    signature:hash,
    species,
    choreography
  });
}
