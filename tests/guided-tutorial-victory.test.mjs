import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {HANDS,compareHands} from '../js/battle-modes-engine.mjs';
import {createGuidedTutorialBattle,guidedTutorialStep,guidedTutorialAttempt,resolveGuidedTutorialRound,createSoloBattle,resolveSoloRound,soloCardStats} from '../js/solo-battle.mjs';
const window={},context={window,URL,document:{baseURI:'https://test.invalid/index.html'}};
for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js'])runInNewContext(readFileSync('js/'+file,'utf8'),context);
const cards=[...window.mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards];
test('all 400 real cards, all preferred hands, both level extremes, every wrong hand and timeout: exactly four successful turns, special KO and no player damage',()=>{
 assert.equal(cards.length,400);
 assert.equal(new Set(cards.map(c=>c.name)).size,400);
 for(const [i,c] of cards.entries())for(const copies of [1,100])for(let trait=0;trait<3;trait++){
   const card={...c,copies,stats:[0,1,2].map(n=>n===trait?10:1)},opponent={...cards[(i+37)%400],copies:101-copies,stats:[1,2,3]};
   const original=JSON.stringify([card,opponent]),normal=createSoloBattle(card,opponent),normalStats=soloCardStats(card);
   let game=createGuidedTutorialBattle(card,opponent);
   assert.equal(game.player[0].hp,normal.player[0].hp);
   assert.ok(game.cpu[0].power<normal.cpu[0].power);
   const hp=game.player[0].hp;
   for(let round=0;round<4;round++){
     const step=guidedTutorialStep(game),snapshot=JSON.stringify(game);
     assert.equal(step.hand,[...HANDS,HANDS[trait]][round]);
     assert.equal(compareHands(step.hand,step.cpuHand),1);
     for(const hand of HANDS){
       assert.strictEqual(resolveGuidedTutorialRound(game,hand,{automatic:true,special:true}),game);
       const attempt=guidedTutorialAttempt(game,hand,{special:true});
       assert.equal(attempt.playerHand,hand);
       assert.equal(attempt.cpuHand,step.cpuHand);
       assert.equal(attempt.outcome,compareHands(hand,step.cpuHand));
       assert.equal(attempt.accepted,hand===step.hand);
       if(hand!==step.hand)for(const special of [false,true])assert.strictEqual(resolveGuidedTutorialRound(game,hand,{special}),game);
     }
     assert.strictEqual(resolveGuidedTutorialRound(game,null),game);
     if(round===3){
       assert.equal(game.player[0].gauge,100);
       assert.strictEqual(resolveGuidedTutorialRound(game,step.hand),game);
       assert.deepEqual(guidedTutorialAttempt(game,step.hand),{playerHand:step.hand,cpuHand:step.cpuHand,outcome:1,needsSpecial:true,accepted:false});
     }
     assert.equal(JSON.stringify(game),snapshot);
     game=resolveGuidedTutorialRound(game,step.hand,{special:true});
     assert.equal(game.turn,round+1);
     assert.equal(game.player[0].hp,hp);
     assert.equal(game.damageTaken,0);
     if(round<3){assert.equal(game.winner,null);assert.ok(game.cpu[0].hp>0);assert.equal(game.history.at(-1).skillUsed,false);}
     else{assert.equal(game.winner,'player');assert.equal(game.cpu[0].hp,0);assert.equal(game.history.at(-1).kind,'special');assert.equal(game.history.at(-1).knockout,true);}
   }
   assert.strictEqual(resolveGuidedTutorialRound(game,'rock',{special:true}),game);
   assert.equal(JSON.stringify([card,opponent]),original);
   assert.deepEqual(soloCardStats(card),normalStats);
   assert.deepEqual(createSoloBattle(card,opponent),normal);
 }
});
test('normal battle still deals damage on mistakes and does not have the tutorial marker',()=>{
 const [a,b]=cards.map(c=>({...c,stats:[1,2,3]}));
 const game=createSoloBattle(a,b);
 assert.equal(guidedTutorialStep(game),null);
 assert.equal(guidedTutorialAttempt(game,'rock'),null);
 assert.strictEqual(resolveGuidedTutorialRound(game,'rock'),game);
 assert.ok(resolveSoloRound(game,'rock','paper').player[0].hp<game.player[0].hp);
 assert.equal(game.guidedTutorial,undefined);
});

test('server proof pins final hand of all 40 available starter cards to actual catalogue ratings',()=>{
 const src=readFileSync('js/card-battle.js','utf8');
 const fn=src.slice(src.indexOf('  function ratings(name)'),src.indexOf('  function pool('));
 const rates=runInNewContext(fn+'\nratings;',context);
 const sql=readFileSync('supabase/candidates/first_partner_v1.sql','utf8');
 const hands=sql.match(/when 4 then \(array\[([^\]]+)\]\)/)[1].split(',').map(v=>v.replaceAll("'",""));
 const starter=window.mushiverseClassicCards.slice(0,40);
 assert.equal(hands.length,40);assert.equal(starter.length,40);
 for(const [i,card] of starter.entries()){
  assert.equal(card.rarity,'N');
  const stats=rates(card.name);
  assert.equal(hands[i],HANDS[stats.indexOf(Math.max(...stats))],card.name);
 }
});
