(() => {
  'use strict';
  const tiers=Object.freeze(Object.fromEntries(Object.entries({
    N:{hp:100,atk:20,def:8}, R:{hp:125,atk:26,def:10}, SR:{hp:155,atk:34,def:13},
    SSR:{hp:190,atk:44,def:17}, LR:{hp:260,atk:65,def:25}
  }).map(([rarity,stats])=>[rarity,Object.freeze(stats)])));
  function level(card){return card.rarity==='LR'?1:Math.min(100,Math.max(1,Number.isSafeInteger(card.copies)?card.copies:1))}
  function fighter(card){
    const base=tiers[card.rarity]??tiers.N,lv=level(card),ratio=(lv-1)/99;
    return {name:card.name,rarity:card.rarity,level:lv,hp:base.hp+Math.round(base.hp*.30*ratio),atk:base.atk+Math.round(base.atk*.25*ratio),def:base.def+Math.round(base.def*.20*ratio)};
  }
  // Display-only power scale: N Lv.1 = 130, SSR Lv.100 = 300. No combat stats change.
  function strengthFromStats(s){
    const points=s.hp+s.atk+s.def;
    return Math.max(0,Math.min(300,Math.round((130+(points-128)*170/194)/5)*5));
  }
  function strength(card){return strengthFromStats(fighter(card));}
  function assist(card){return card.name==='創世の白蝶・アルバセラフ'&&card.rarity==='LR'}
  // A species' catalogue rarity is identity, not its acquired combat budget.
  // Never mutate the server receipt, combat rarity, stats, growth or probability.
  function displayRarity(card){
    const key=card?.name??card?.id;
    const classic=window.mushiverseClassicCard?.(key);
    const catalogue=window.mushiverseGachaCatalogue;
    const baseRarity=classic?.rarity??(Array.isArray(catalogue)?catalogue.find(row=>Array.isArray(row)&&row[0]===key)?.[1]:undefined);
    const valid=t=>Object.prototype.hasOwnProperty.call(tiers,t);
    if(key==='創世の白蝶・アルバセラフ'&&card?.rarity==='LR')return 'LR';
    return valid(baseRarity)?baseRarity:valid(card?.rarity)?card.rarity:'N';
  }
  function collectionCombatCard(card,owned){
    if(!owned||owned.name!==card.name||!Object.prototype.hasOwnProperty.call(tiers,owned.rarity)||!Number.isSafeInteger(owned.copies)||owned.copies<1)return {...card};
    return {...card,rarity:owned.rarity,copies:owned.copies,stats:Array.isArray(owned.stats)?owned.stats.slice():card.stats};
  }
  window.mushiverseCardDisplayRarity=displayRarity;
  window.mushiverseCollectionCombatCard=collectionCombatCard;
  window.mushiverseCardStrength=Object.freeze({tiers,level,fighter,strength,strengthFromStats,assist});
})();

window.mushiversePowerPanel=(card,locale,base=false)=>{
 const score=window.mushiverseCardStrength, t=window.mushiverseCollectionLanguage?.forLocale(locale), text=(key,fallback)=>t?.text(key)??fallback;
 const panel=document.createElement('span');panel.className='mv90PowerPanel';
 const totals=document.createElement('span');totals.className='mv90Abilities';
 const badge=document.createElement('strong');badge.className='mv90Strength';
 const add=(label,value)=>{const row=document.createElement('span');row.className='mv90Ability';const key=document.createElement('span');key.textContent=label;const val=document.createElement('b');val.textContent=String(value);row.append(key,val);totals.append(row)};
 if(score.assist(card)){panel.dataset.assist='true';badge.textContent=text('assistOnly','助っ人専用');add(text('attackPower','攻撃'),'×2');add(text('defensePower','防御'),'×3');panel.append(badge,totals);return panel}
 const fighter=score.fighter(card);add('HP',fighter.hp);add(text('attackPower','攻撃'),fighter.atk);add(text('defensePower','防御'),fighter.def);
 const caption=document.createElement('small');caption.textContent=text(base?'baseStrength':'strength',base?'基本の強さ':'強さ');
 const number=document.createElement('b');number.textContent=String(score.strength(card));badge.append(caption,number);panel.append(totals,badge);return panel;
};

// Read-only identity for all battle HUDs. Preferred hand is the card's public
// trait, never the player's or opponent's current selected hand. Online values
// come only from the server's public fighter snapshot, not locally guessed stats.
window.mushiverseBattleHudIdentity=(card,locale='ja',showRarity=true)=>{
 const ja=locale==='ja',box=document.createElement('span');box.className='mvBattleIdentity';
 const power=document.createElement('span');power.className='mvBattlePowerValue';
 const n=Number.isSafeInteger(card?.power)&&card.power>=0?String(card.power):'—';
 power.dataset.battlePower=n;power.textContent=(showRarity?(card?window.mushiverseCardDisplayRarity(card):'—')+' · ':'')+(ja?'つよさ ':'Power ')+n;
 const keys=['rock','scissors','paper'],icons=['✊','✌','✋'],names=ja?['グー','チョキ','パー']:['Rock','Scissors','Paper'];
 const trait=Number.isInteger(card?.trait)&&card.trait>=0&&card.trait<3?card.trait:-1;
 const preferred=document.createElement('span');preferred.className='mvBattlePreferredValue';preferred.dataset.battlePreferredHand=keys[trait]??'unknown';
 preferred.textContent=(ja?'得意な手：':'Preferred: ')+(trait<0?'—':icons[trait]+' '+names[trait]);
 box.append(power,preferred);return box;
};
