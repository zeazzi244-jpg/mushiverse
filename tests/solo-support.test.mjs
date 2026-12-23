import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SOLO_SUPPORTS,soloSupportById,unlockedSoloSupports,canEquipSoloSupport} from '../js/solo-support.mjs';
import {STORY_STAGES} from '../js/story-mode.mjs';
import {createSoloBattle,resolveSoloRound,soloNormalMatchup} from '../js/solo-battle.mjs';
const cards=[{name:'甲虫',rarity:'SR',stats:[7,4,3],copies:12},{name:'乙虫',rarity:'SR',stats:[7,4,3],copies:12}];
const game=id=>createSoloBattle(...cards,{supportId:id});
const result=g=>g.history.at(-1);
const progress=n=>({cleared:STORY_STAGES.slice(0,n).map(c=>c.id)});
test('six separate free support cards and six distinct art files, unlocked by contiguous story clears',()=>{
 assert.deepEqual(SOLO_SUPPORTS.map(c=>c.ja),['ムカデ','オオエンマハンミョウ','リオック','ヒヨケムシ','オオスズメバチ','タランチュラ']);
 assert.equal(new Set(SOLO_SUPPORTS.map(c=>c.effect)).size,6);
 assert.equal(new Set(SOLO_SUPPORTS.map(c=>c.art)).size,6);
 assert.deepEqual(unlockedSoloSupports(progress(0)).map(c=>c.id),['centipede']);
 for(const c of SOLO_SUPPORTS){
  assert.ok(canEquipSoloSupport(c.id,progress(c.unlock)));
  if(c.unlock>0)assert.equal(canEquipSoloSupport(c.id,progress(c.unlock-1)),false);
  assert.match(readFileSync(new URL('../'+c.art,import.meta.url),'utf8'),/<svg\b/);
  assert.match(readFileSync(new URL('../www/'+c.art,import.meta.url),'utf8'),/<svg\b/);
 }
 assert.equal(unlockedSoloSupports(progress(10)).length,6);
 assert.deepEqual(unlockedSoloSupports({cleared:[STORY_STAGES[9].id]}).map(c=>c.id),['centipede']);
 assert.equal(canEquipSoloSupport('not-a-card',progress(100)),false);
 assert.equal(soloSupportById('not-a-card'),null);
});
test('support effects never activate on ties or automated hands; valid cards use the canonical effect only once',()=>{
 for(const c of SOLO_SUPPORTS){
  const original=game(c.id);const tie=resolveSoloRound(original,'rock','rock');
  assert.equal(result(tie).supportEvent,null);assert.equal(tie.support.used,false);
  const auto=resolveSoloRound(original,'rock','scissors',{automatic:true});
  assert.equal(result(auto).supportEvent,null);assert.equal(auto.support.used,false);
  assert.equal(original.support.used,false);
 }
 assert.equal(game('unknown').support,null);
});
test('six support effects work with real HP and gauge, and never activate twice',()=>{
 const win=(g,o={})=>resolveSoloRound(g,'rock','scissors',o);
 const lose=(g,o={})=>resolveSoloRound(g,'scissors','rock',o);
 let base=win(game(null)),g=win(game('centipede'));
 assert.equal(result(g).supportEvent.effect,'poison');assert.equal(result(g).damage,result(base).damage+result(g).supportEvent.amount);
 assert.equal(result(win(g)).supportEvent,null);
 g=win(game('tiger-beetle'));assert.equal(g.player[0].gauge,base.player[0].gauge+30);assert.equal(result(win(g)).supportEvent,null);
 g=lose(game('riock'));assert.ok(result(g).damage<result(lose(game(null))).damage);assert.equal(result(lose(g)).supportEvent,null);
 let h=game('solifuge');assert.equal(result(win(h)).supportEvent,null);h=lose(h);const before=h.player[0].hp;g=win(h);assert.equal(result(g).supportEvent.effect,'heal');assert.ok(g.player[0].hp>before);assert.equal(result(win(g)).supportEvent,null);
 g=win(game('hornet'));assert.ok(g.cpu[0].gauge<base.cpu[0].gauge);assert.equal(result(g).supportEvent.effect,'drain');assert.equal(result(win(g)).supportEvent,null);
 let spider=game('tarantula');assert.equal(result(lose(spider)).supportEvent,null);
 spider.cpu[0].gauge=100;const raw={...spider,support:null};g=lose(spider,{cpuSkill:true});
 assert.equal(result(g).supportEvent.effect,'special-guard');assert.ok(result(g).damage<result(lose(raw,{cpuSkill:true})).damage);
 g.cpu[0].gauge=100;assert.equal(result(lose(g,{cpuSkill:true})).supportEvent,null);
 for(const card of [...g.player,...g.cpu])assert.ok(card.hp>=0&&card.hp<=card.maxHp&&card.gauge>=0&&card.gauge<=100);
 assert.deepEqual(soloNormalMatchup(...cards,{supportId:'centipede'}),soloNormalMatchup(...cards));
});
