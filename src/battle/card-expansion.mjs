// Original MUSHIVERSE expansion candidates; not a migration or gacha activation.
// Names are fictional. Existing player cards, ownership and rarity probabilities are untouched.
export const RARITIES = Object.freeze(["N","SR","SSR","LR"]);
const themes = [
["クロガネ","ビートル","armor"],["アカツキ","スタッグ","power"],["シラヌイ","ホーン","speed"],["ツキカゲ","マンティス","speed"],["ライメイ","スカラベ","armor"],
["ハクエン","ブレード","power"],["ソウテン","クワーツ","speed"],["ゴウライ","タイタン","power"],["ミカヅキ","ファング","speed"],["コクヨウ","シェル","armor"]
];
const forms = ["ゼロ","ノヴァ","ヴァイス","オメガ"];
const roleMods = { armor:{hp:28,attack:-8,defense:18,speed:-8},power:{hp:8,attack:16,defense:0,speed:-5},speed:{hp:-6,attack:3,defense:-5,speed:22} };
export const EXPANSION_CARDS = Object.freeze(themes.flatMap(([prefix,species,role],i)=>forms.map((form,j)=>{
  const rarity = j === 3 ? "SSR" : j === 2 ? "SR" : "N";
  const m=roleMods[role], tier={N:0,SR:12,SSR:24}[rarity];
  return Object.freeze({id:`mv-exp-${String(i*4+j+1).padStart(3,"0")}`,name:`${prefix}${species}・${form}`,rarity,role,
    maxHp:Math.round(130+m.hp+tier*2+(i%3)*5),
    attack:Math.round(30+m.attack+tier+(i%4)*2),
    defense:Math.round(25+m.defense+tier+(i%3)*2),
    speed:Math.round(25+m.speed+tier+(i%5)*2),
    special:`インセクト・${form}`,artStatus:"requires-original-art"});
})));
export function strengthOf(card) {
  const hp=Number(card.maxHp),atk=Number(card.attack),def=Number(card.defense),spd=Number(card.speed);
  if (![hp,atk,def,spd].every(Number.isFinite)||hp<=0||atk<0||def<0||spd<0) throw new Error("Invalid card stats");
  return Math.round(hp*.2+atk*2+def*1.5+spd*1.25);
}
// Pure deterministic compatibility calculation. Does not alter saved cards.
export function statsForExistingCard(card) {
  if (!card || typeof card !== "object") throw new Error("Invalid card");
  const rarity=RARITIES.includes(card.rarity)?card.rarity:"N";
  const base={N:0,SR:12,SSR:24,LR:34}[rarity];
  const key=String(card.id??card.name??"unknown");
  let hash=2166136261;
  for (const ch of key) hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
  const pick=(shift,range)=>(hash>>>shift)%range;
  const maxHp=Number.isFinite(card.maxHp)&&card.maxHp>0?card.maxHp:130+base*2+pick(0,23);
  const attack=Number.isFinite(card.attack)&&card.attack>=0?card.attack:30+base+pick(5,13);
  const defense=Number.isFinite(card.defense)&&card.defense>=0?card.defense:25+base+pick(10,13);
  const speed=Number.isFinite(card.speed)&&card.speed>=0?card.speed:25+base+pick(15,13);
  const stats={maxHp,attack,defense,speed};
  return {...card,...stats,strength:strengthOf(stats)};
}
