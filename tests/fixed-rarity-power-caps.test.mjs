import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {soloCardStats,fixedCombatRarity,SPECIES_POWER_CAPS,createSoloBattle,chooseSoloOpponent,SERAPH} from '../js/solo-battle.mjs';
import {classicNames,classicRarityForId} from '../supabase/functions/friend-duel/catalogue.mjs';
const w={},context={window:w,URL,document:{baseURI:'https://test.invalid/index.html'}};
for(const name of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js'])runInNewContext(readFileSync('js/'+name,'utf8'),context);
const cards=[...w.mushiverseClassicCards,...w.mushiverseArchivedCards,...w.mushiverseOriginalCards];
w.mushiverseGachaCatalogue=cards.map(c=>[c.name,c.rarity]);
runInNewContext(readFileSync('js/battle-card-strength.js','utf8'),context);
const floors={N:130,R:160,SR:195,SSR:240,LR:300},caps={N:155,R:190,SR:235,SSR:300,LR:300};
test('all 400 species and every level retain identity, capped power, monotonic growth and receipts',()=>{
 assert.equal(cards.length,400);assert.equal(new Set(cards.map(c=>c.name)).size,400);
 assert.deepEqual(SPECIES_POWER_CAPS,caps);
 let verified=0;
 for(const c of cards){
  let previous=0;
  for(let copies=1;copies<=100;copies++){
   const base={name:c.name,rarity:c.rarity,baseRarity:c.rarity,copies};
   const forgedReceipt={...base,rarity:c.rarity==='SSR'?'N':'SSR'};
   const snapshot=JSON.stringify(forgedReceipt),stats=soloCardStats(forgedReceipt);
   assert.equal(w.mushiverseCardDisplayRarity(forgedReceipt),c.rarity);
   assert.equal(fixedCombatRarity(forgedReceipt,w),c.rarity);
   assert.equal(stats.power,soloCardStats(base).power);
   assert.equal(stats.power,w.mushiverseCardStrength.strength(forgedReceipt));
   assert.ok(stats.hp>0&&stats.attack>0&&stats.defense>0);
   assert.ok(stats.power>=previous&&stats.power<=caps[c.rarity]);previous=stats.power;
   if(copies===1)assert.equal(stats.power,floors[c.rarity]);
   if(copies===100)assert.equal(stats.power,caps[c.rarity]);
   assert.equal(JSON.stringify(forgedReceipt),snapshot);verified++;
  }
 }
 assert.equal(verified,40000);
 for(const [lower,upper] of [['N','R'],['R','SR'],['SR','SSR']])assert.ok(caps[lower]<floors[upper]);
});
test('trusted classic ID tier mapping matches all 100 official classic species',()=>{
 assert.equal(classicNames.length,100);
 for(let i=0;i<100;i++){assert.equal(classicNames[i],w.mushiverseClassicCards[i].name);assert.equal(classicRarityForId(i+1),w.mushiverseClassicCards[i].rarity)}
 assert.throws(()=>classicRarityForId(0));assert.throws(()=>classicRarityForId(101));
});
test('Roxa historical SSR cannot exceed fixed N; true SSR remains stronger even at Lv1',()=>{
 const roxa={name:classicNames[26],rarity:'SSR',baseRarity:classicRarityForId(27),copies:45};
 const realSSR={name:classicNames[90],rarity:'N',baseRarity:classicRarityForId(91),copies:1};
 const game=createSoloBattle(roxa,realSSR);
 assert.equal(game.player[0].power,145);assert.equal(game.player[0].level,45);
 assert.equal(game.player[0].rarity,'SSR'); // Keep exact server receipt proof for SQL validation.
 assert.equal(game.cpu[0].power,240);
 assert.equal(game.cpu[0].rarity,'N');
 assert.equal(game.player[0].maxHp,soloCardStats(roxa).hp);
 assert.equal(createSoloBattle({...roxa,copies:100},realSSR).player[0].power,155);
 assert.equal(chooseSoloOpponent(roxa,[realSSR,{name:'R',rarity:'R',copies:1},{name:'N',rarity:'N',copies:1}],{boss:true,random:()=>0}).name,'R');
 assert.throws(()=>createSoloBattle({name:SERAPH,rarity:'LR'},realSSR));
});
