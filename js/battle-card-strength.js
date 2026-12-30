(() => {
  'use strict';
  const tiers=Object.freeze(Object.fromEntries(Object.entries({
    N:{hp:100,atk:20,def:8}, R:{hp:125,atk:26,def:10}, SR:{hp:155,atk:34,def:13},
    SSR:{hp:190,atk:44,def:17}, LR:{hp:260,atk:65,def:25}
  }).map(([rarity,stats])=>[rarity,Object.freeze(stats)])));
  const maxGain=Object.freeze({N:28,R:35,SR:45,SSR:71,LR:0});
  function level(card){return displayRarity(card)==='LR'?1:Math.min(100,Math.max(1,Number.isSafeInteger(card.copies)?card.copies:1))}
  function fighter(card){
    const tier=displayRarity(card),lv=level(card);
    const actual=window.mushiverseSoloStats?.(card);
    if(actual)return {name:card.name,rarity:tier,level:actual.level,hp:actual.hp,atk:actual.attack,def:actual.defense};
    const base=tiers[tier],values=[base.hp,base.atk,base.def],ratio=(lv-1)/99;
    const gain=Math.round(maxGain[tier]*(1-Math.pow(1-ratio,1.35)));
    const weights=[Math.round(values[0]*.30),Math.round(values[1]*.25),Math.round(values[2]*.20)],total=weights.reduce((a,b)=>a+b,0),added=[0,0,0];
    for(let i=1;i<=gain;i++){let k=0;for(let j=1;j<3;j++)if(weights[j]*i-added[j]*total>weights[k]*i-added[k]*total)k=j;added[k]++}
    return {name:card.name,rarity:tier,level:lv,hp:values[0]+added[0],atk:values[1]+added[1],def:values[2]+added[2]};
  }
  // Shared power scale: immutable species tier with owner-approved growth caps.
  function strengthFromStats(s){
    const points=s.hp+s.atk+s.def;
    return Math.max(0,Math.min(300,Math.round((130+(points-128)*170/194)/5)*5));
  }
  function strength(card){return strengthFromStats(fighter(card));}
  function assist(card){return card.name==='創世の白蝶・アルバセラフ'&&card.rarity==='LR'}
  // Catalogue identity now sets the authorized combat cap as well.
  // Historical receipts remain unchanged, including acquired rarity and copies.
  function displayRarity(card){
    const key=card?.name??card?.id;
    const classic=window.mushiverseClassicCard?.(key)??window.mushiverseArchivedCard?.(key)??window.mushiverseOriginalCard?.(key)??window.mushiverseOriginalCardById?.(key);
    const catalogue=window.mushiverseGachaCatalogue;
    const baseRarity=classic?.rarity??(Array.isArray(catalogue)?catalogue.find(row=>Array.isArray(row)&&row[0]===key)?.[1]:undefined);
    const valid=t=>Object.prototype.hasOwnProperty.call(tiers,t);
    if(key==='創世の白蝶・アルバセラフ'&&card?.rarity==='LR')return 'LR';
    return valid(baseRarity)?baseRarity:valid(card?.baseRarity)?card.baseRarity:valid(card?.rarity)?card.rarity:'N';
  }
  function collectionCombatCard(card,owned){
    if(!owned||owned.name!==card.name||!Object.prototype.hasOwnProperty.call(tiers,owned.rarity)||!Number.isSafeInteger(owned.copies)||owned.copies<1)return {...card};
    return {...card,baseRarity:displayRarity(card),rarity:owned.rarity,copies:owned.copies,stats:Array.isArray(owned.stats)?owned.stats.slice():card.stats};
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
