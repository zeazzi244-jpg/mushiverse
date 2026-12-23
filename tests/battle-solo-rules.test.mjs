import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {soloCardStats,soloMove,createSoloBattle,resolveSoloRound,lockSoloHand,SOLO_TURN_MS,READY_MS,BATTLE_MS,SERAPH} from '../js/solo-battle.mjs';
import {speciesStrikeFrames} from '../js/battle-motion.js';
const card=(name,rarity='N',copies=1)=>({name,rarity,copies,stats:[7,4,3]});
test('one insect per side, one KO, wins damage only loser, ties deal no damage',()=>{
 let game=createSoloBattle(card('甲'),card('乙','SSR'));
 assert.equal(game.player.length,1);assert.equal(game.cpu.length,1);
 assert.equal(SOLO_TURN_MS,20_000);assert.equal(READY_MS+BATTLE_MS,3000);
 const tie=resolveSoloRound(game,'rock','rock');assert.equal(tie.cpu[0].hp,190);assert.equal(tie.player[0].hp,100);
 const win=resolveSoloRound(game,'rock','scissors');assert.equal(win.player[0].hp,100);assert.ok(win.cpu[0].hp<190);
 assert.equal(lockSoloHand(null,'rock'),'rock');assert.equal(lockSoloHand('rock','paper'),'rock');
 for(let i=0;i<50&&!game.winner;i++)game=resolveSoloRound(game,'rock','scissors');
 assert.equal(game.winner,'player');assert.equal(game.cpu[0].hp,0);
 assert.throws(()=>resolveSoloRound(game,'rock','scissors'));
});
test('power max 300, rarity and duplicate levels apply identically to actual solo stats',()=>{
 assert.equal(soloCardStats(card('甲')).power,130);
 const max=soloCardStats(card('甲','SSR',100));assert.equal(max.power,300);assert.equal(max.level,100);
 assert.ok(soloCardStats(card('甲','SSR')).power>soloCardStats(card('甲','N',100)).power);
 const game=createSoloBattle(card('甲','SSR',100),card('乙'),{assist:true});
 assert.equal(game.player[0].hp,max.hp);assert.equal(game.player[0].attack,max.attack*2);assert.equal(game.player[0].defense,max.defense*3);
 assert.equal(game.player[0].power,300);
 assert.throws(()=>createSoloBattle(card(SERAPH,'LR'),card('乙')));
});
test('all 400 catalogue names have unique special moves and finite power',()=>{
 const window={},context={window,URL,document:{baseURI:'https://test.invalid/index.html'}};
 for(const name of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js'])runInNewContext(readFileSync('js/'+name,'utf8'),context);
 const cards=[...window.mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards];
 assert.equal(cards.length,400);
 const names=new Set();
 for(const c of cards){const move=soloMove({...c,stats:[6,6,6]},window);assert.ok(move.name.includes(c.name),c.name);names.add(move.name);assert.ok(soloCardStats(c).power<=300)}
 assert.equal(names.size,400);
});
test('archetypes have distinct motion frames and correct facing direction',()=>{
 const s=['stag','rhino','mantis','wing','charge'].map(type=>JSON.stringify(speciesStrikeFrames(1,true,type)));
 assert.equal(new Set(s).size,5);
 assert.match(speciesStrikeFrames(-1,false,'rhino').attacker[1].transform,/-19px/);
});
