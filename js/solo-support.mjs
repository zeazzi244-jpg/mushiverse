// Free, earned support cards. These are separate from the 400 combat insects
// and never enter the paid gacha, LR inventory, or coin wallet.
import {normalizeStoryProgress} from './story-mode.mjs';
export const SOLO_SUPPORTS=Object.freeze([
 Object.freeze({id:'centipede',ja:'ムカデ',en:'Centipede',effect:'poison',jaEffect:'毒牙',enEffect:'Poison',jaDetail:'最初のじゃんけん勝利で、相手の最大HPの5%を追加ダメージ。',enDetail:'On your first winning hand, deal an extra 5% of the foe’s max HP.',unlock:0,art:'assets/support/centipede.svg',number:'01'}),
 Object.freeze({id:'tiger-beetle',ja:'オオエンマハンミョウ',en:'Giant tiger beetle',effect:'charge',jaEffect:'疾走',enEffect:'Rush',jaDetail:'最初のじゃんけん勝利で、必殺技ゲージを追加で30%ためる。',enDetail:'On your first winning hand, gain 30 extra special gauge points.',unlock:1,art:'assets/support/tiger-beetle.svg',number:'02'}),
 Object.freeze({id:'riock',ja:'リオック',en:'Riock',effect:'guard',jaEffect:'妨害',enEffect:'Disrupt',jaDetail:'最初のじゃんけん敗北で、受けるダメージを25%軽減。',enDetail:'On your first losing hand, reduce incoming damage by 25%.',unlock:3,art:'assets/support/riock.svg',number:'03'}),
 Object.freeze({id:'solifuge',ja:'ヒヨケムシ',en:'Solifuge',effect:'heal',jaEffect:'回復',enEffect:'Recover',jaDetail:'HPが減った状態での最初のじゃんけん勝利時、自分の最大HPの8%を回復。',enDetail:'On your first winning hand while injured, heal 8% of your max HP.',unlock:5,art:'assets/support/solifuge.svg',number:'04'}),
 Object.freeze({id:'hornet',ja:'オオスズメバチ',en:'Giant hornet',effect:'drain',jaEffect:'刺撃',enEffect:'Sting',jaDetail:'最初のじゃんけん勝利で、相手の必殺技ゲージを最大25%減らす。',enDetail:'On your first winning hand, remove up to 25 points from the opponent’s special gauge.',unlock:7,art:'assets/support/hornet.svg',number:'05'}),
 Object.freeze({id:'tarantula',ja:'タランチュラ',en:'Tarantula',effect:'special-guard',jaEffect:'糸の盾',enEffect:'Web guard',jaDetail:'相手の必殺技を受けた最初の1回、そのダメージを40%軽減。',enDetail:'Reduce the damage of the first enemy special that hits you by 40%.',unlock:10,art:'assets/support/tarantula.svg',number:'06'})
]);
export const soloSupportById=id=>SOLO_SUPPORTS.find(card=>card.id===id)??null;
export function unlockedSoloSupports(progress){
 const count=normalizeStoryProgress(progress).cleared.length;
 return SOLO_SUPPORTS.filter(card=>count>=card.unlock);
}
export function canEquipSoloSupport(id,progress){
 return id===null||id===undefined||unlockedSoloSupports(progress).some(card=>card.id===id);
}
