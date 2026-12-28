import test from 'node:test';
import assert from 'node:assert/strict';
import {awardSoloProgress,normalizeSoloProgress,practiceLevel,xpToNext,readSoloProgress,playerBattleProgress} from '../js/solo-progress.mjs';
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

test('player HUD uses existing owner battle XP only, correctly crosses levels and never writes',()=>{
 const data=new Map([
  ['mushiverse-solo-growth-v1:user:a',JSON.stringify({xp:90,wins:3,matches:3})],
  ['mushiverse-solo-growth-v1:user:b',JSON.stringify({xp:320})],
  ['mushiverse-v77-game:user:a',JSON.stringify({coins:500,cards:[{name:'A'}]})],
 ]);
 let writes=0;
 const storage={getItem:k=>data.get(k),setItem:()=>{writes++;throw Error('HUD cannot write')}};
 assert.deepEqual(playerBattleProgress(storage,'a'),{owner:'a',xp:90,level:1,nextXp:100,percent:90});
 const awarded=awardSoloProgress(readSoloProgress(storage,'mushiverse-solo-growth-v1:user:a'),{winner:'player',cardName:'A',eligible:true});
 data.set('mushiverse-solo-growth-v1:user:a',JSON.stringify(awarded.next));
 assert.deepEqual(playerBattleProgress(storage,'a'),{owner:'a',xp:120,level:2,nextXp:200,percent:20});
 assert.deepEqual(playerBattleProgress(storage,'b'),{owner:'b',xp:320,level:4,nextXp:400,percent:20});
 assert.deepEqual(playerBattleProgress(storage,null),{owner:null,xp:0,level:1,nextXp:100,percent:0});
 data.set('mushiverse-solo-growth-v1:user:a',JSON.stringify({xp:9900}));
 assert.deepEqual(playerBattleProgress(storage,'a'),{owner:'a',xp:9900,level:100,nextXp:null,percent:100});
 assert.equal(writes,0);
});
