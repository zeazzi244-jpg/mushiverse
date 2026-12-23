import test from 'node:test';
import assert from 'node:assert/strict';
import {awardSoloProgress,normalizeSoloProgress,practiceLevel,xpToNext,readSoloProgress} from '../js/solo-progress.mjs';
test('victory, defeat, boss and streak update separate bounded practice XP without coin or inventory fields',()=>{
 let progress=normalizeSoloProgress(null);
 for(let i=0;i<5;i++){
  const r=awardSoloProgress(progress,{winner:'player',cardName:'甲',eligible:true,boss:i===4});
  if(i===2){assert.equal(r.bonus,15);assert.ok(r.newTitles.includes('streak3'))}
  if(i===4){assert.equal(r.bonus,45);assert.ok(r.newTitles.includes('streak5'));assert.ok(r.newTitles.includes('boss'))}
  assert.notEqual(r.next,progress);progress=r.next;
 }
 assert.equal(progress.wins,5);assert.equal(progress.bossWins,1);assert.equal(progress.streak,5);assert.equal(progress.bestStreak,5);
 assert.equal(progress.cards['甲'].xp,110);assert.equal(progress.xp,210);assert.equal(practiceLevel(progress.xp),3);assert.equal(xpToNext(progress.xp),90);
 const loss=awardSoloProgress(progress,{winner:'cpu',cardName:'甲',eligible:true});
 assert.equal(loss.xp,10);assert.equal(loss.next.streak,0);assert.equal(loss.next.bestStreak,5);
 assert.equal(loss.next.coins,undefined);assert.equal(loss.next.inventory,undefined);
 assert.equal(awardSoloProgress(loss.next,{winner:'player',cardName:'甲',eligible:false}).xp,0);
});
test('invalid saves, foreign keys and giant values do not leak, elevate ownership or crash',()=>{
 assert.deepEqual(readSoloProgress({getItem:()=>'{broken'},'fixture').wins,0);
 const x=normalizeSoloProgress(JSON.parse('{"xp":-5,"wins":"10","cards":{"__proto__":{"xp":10}},"titles":["fake","boss"]}'));
 assert.equal(x.xp,0);assert.equal(x.wins,0);assert.deepEqual(x.titles,['boss']);assert.equal(Object.getPrototypeOf(x.cards),null);
 assert.equal(practiceLevel(1_000_000),100);
});
