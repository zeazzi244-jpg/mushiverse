import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {soloCardStats} from '../js/solo-battle.mjs';
const w={mushiverseGachaCatalogue:[['紅稜双翅ロクサ','N'],['深泥球ドゥル','R'],['黒皇クワガタ','SSR']]};
runInNewContext(readFileSync(new URL('../js/battle-card-strength.js',import.meta.url),'utf8'),{window:w});
test('fixed species rarity controls capped combat power independently from historical receipt tier',()=>{
 const basic={name:'紅稜双翅ロクサ',rarity:'N',copies:45,stats:[8,4,6]};
 const acquired={...basic,rarity:'SSR'};
 const projected=w.mushiverseCollectionCombatCard(basic,acquired);
 assert.equal(w.mushiverseCardDisplayRarity(projected),'N');
 assert.equal(projected.rarity,'SSR');
 assert.equal(soloCardStats(projected).power,145);
 assert.deepEqual(soloCardStats(projected),soloCardStats(basic));
 assert.equal(projected.baseRarity,'N');
 assert.equal(basic.rarity,'N');assert.equal(acquired.rarity,'SSR');
 assert.equal(w.mushiverseCardDisplayRarity({id:'深泥球ドゥル',rarity:'SSR'}),'R');
 assert.equal(w.mushiverseCardDisplayRarity({name:'黒皇クワガタ',rarity:'N'}),'SSR');
});
test('unverified and wrong species cannot alter collection combat budget; LR stays LR',()=>{
 const c={name:'紅稜双翅ロクサ',rarity:'N',copies:1,stats:[8,4,6]};
 assert.equal(w.mushiverseCollectionCombatCard(c,null).rarity,'N');
 assert.equal(w.mushiverseCollectionCombatCard(c,{...c,name:'other',rarity:'SSR'}).rarity,'N');
 assert.equal(w.mushiverseCollectionCombatCard(c,{...c,rarity:'SSR',copies:0}).rarity,'N');
 assert.equal(w.mushiverseCardDisplayRarity({name:'創世の白蝶・アルバセラフ',rarity:'LR'}),'LR');
});
