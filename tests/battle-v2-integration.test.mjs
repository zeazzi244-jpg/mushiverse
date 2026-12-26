import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
// Legacy two-slot prototype assertions test only that isolated fixture.
// The shipped navigation must route to the single-card official implementation.
test('official battle launches the single-only entry; legacy frame is training only',()=>{
 assert.match(app,/mushiverseBattle\?\.mount\([^\n]+\{singleOnly:true\}\)/);
 assert.match(app,/const entry=document\.getElementById\('mvDuelOpen'\);if\(entry\)entry\.click\(\)/);
 assert.match(app,/id="mvTrainingOnlyEntry"/);
 assert.doesNotMatch(app,/frame\.src='battle-v2\.html';/);
 assert.match(app,/frame\.src='battle-v2\.html\?mode=training'/);
 assert.match(battle,/if\(trainingOnly\)view='training'/);
 assert.match(battle,/if\(trainingOnly\|\|state\.ended/);
 assert.match(app,/close\.onclick=closeOverlay/);
});
test('battle v2 has 10 second decision timer and safe restart',()=>{
 assert.match(battle,/seconds:10/);
 assert.match(battle,/state\.seconds=secondsPerRound/);
 assert.match(battle,/id="restart"/);
 assert.doesNotMatch(battle,/seconds:30|state\.seconds=30/);
});
test('battle v2 includes HP, deck, moves and finish handling',()=>{
 for(const id of ['php','ehp','deck','message','special'])assert.match(battle,new RegExp('id="'+id+'"'));
 for(const move of ['rock','paper','scissors'])assert.match(battle,new RegExp('data-move="'+move+'"'));
 assert.match(battle,/function finish\(/);
});

test('countdown warns at five seconds and special requires three wins',()=>{
 assert.match(battle,/state\.seconds<=5/);
 assert.match(battle,/classList\.toggle\('urgent'/);
 assert.match(battle,/special&&state\.wins<3/);
});

test('two-insect default roster and support placeholder',()=>{
 const roster=battle.match(/let species=\[([^\n]+)\]\.map\(battleCard\);/);
 assert.ok(roster,'Roster must be declared');
 assert.equal((roster[1].match(/name:/g)||[]).length,2);
 assert.match(battle,/サポートカードは今後追加予定/);
});

test('two-slot editor uses only owned cards and rejects duplicate species',()=>{
 const cardBattle=readFileSync(new URL('../js/card-battle.js',import.meta.url),'utf8');
 assert.match(cardBattle,/mushiverseOwnedBattleCards/);
 assert.match(cardBattle,/filter\(card=>!card\.loan\)/);
 assert.match(app,/type:'mv-battle-owned-cards'/);
 assert.match(battle,/id="mainCard"/);
 assert.match(battle,/id="reserveCard"/);
 assert.match(battle,/first\.name===second\.name/);
 assert.match(battle,/event\.origin!==location\.origin/);
 assert.match(battle,/species=\[first,second\]/);
});

test('both fighters show live numeric HP and accessible progress bars',()=>{
 for(const id of ['playerHpText','enemyHpText','playerHpBar','enemyHpBar'])assert.match(battle,new RegExp('id="'+id+'"'));
 assert.match(battle,/自分 HP /);
 assert.match(battle,/相手 HP /);
 assert.match(battle,/aria-valuenow/);
 assert.match(battle,/aria-valuemax/);
 assert.match(battle,/ratio>0&&ratio<=\.25/);
});

test('both active and reserve slots show current HP and visual gauges',()=>{
 assert.match(battle,/className='slot-hp'/);
 assert.match(battle,/className='slot-track'/);
 assert.match(battle,/className='slot-fill'/);
 assert.match(battle,/state\.playerHp\[i\]/);
 assert.match(battle,/i===state\.index\?'出撃中':'控え'/);
});

test('render uses offline approved artwork and original reduced-motion card effects',()=>{
 assert.match(battle,/mushiverseOriginalCard/);
 assert.match(battle,/mushiverseClassicCard/);
 assert.match(battle,/mushiverseArchivedCard/);
 assert.match(battle,/assets\/cards\/albaseraph.webp/);
 assert.match(battle,/parsed.protocol===location.protocol&&parsed.host===location.host/);
 assert.match(battle,/renderArt\('part',p\)/);
 assert.match(battle,/renderArt\('eart',enemy\)/);
 assert.match(battle,/prefers-reduced-motion:reduce/);
 assert.doesNotMatch(battle,/icon:'🪲'/);
 assert.match(battle,/Math.min\(state.enemyHp,/);
 assert.match(battle,/parentDoc\.addEventListener\('mushiverse:profile-account',dismissOnAccountChange\)/);
});

test('owned card details retain a read-only strengthening route while duplicate collection launchers are hidden',()=>{
 assert.match(app,/id="mvTrainingOpen" hidden/);
 assert.match(app,/\#collection :is\(\#mvDuelOpen,\#mvTrainingOpen\)\{display:none!important\}/);
 assert.match(app,/if\(count>0&&!window\.mushiverseCardStrength\.assist\(\{name,rarity\}\)\)/);
 assert.match(app,/if\(key!==favoritesKey\(\)\|\|!readCards\(\)\.some\(card=>card\?\.name===name\)\)/);
 assert.match(app,/d\.close\(\);launcher\.click\(\)/);
 assert.match(app,/frame.src='battle-v2.html\?mode=training'/);
 assert.match(battle,/id="trainingScreen"/);
 const cardBattle=readFileSync(new URL('../js/card-battle.js',import.meta.url),'utf8');
 assert.match(cardBattle,/copies:card.rarity==='LR'\?1:Math.max\(1,copies.get\(card.name\)\|\|0\)/);
});

test('battle is one play board, prep collapsed, training return is below battle button and validates its frame',()=>{
 assert.ok(battle.indexOf('class="battle-board"')<battle.indexOf('id="arena"'));
 assert.ok(battle.indexOf('id="arena"')<battle.indexOf('id="message"'));
 assert.ok(battle.indexOf('id="message"')<battle.indexOf('data-move="rock"'));
 assert.match(battle,/<details class="battle-prep" id="battlePrep">/);
 assert.ok(battle.indexOf('id="closeTraining"')<battle.indexOf('id="returnCards"'));
 assert.match(app,/message.source!==frame.contentWindow\|\|message.origin!==location.origin/);
 assert.match(app,/if\(!message\.source\|\|!frame\.contentWindow\)return;\s*if\(message\.source!==frame\.contentWindow\|\|message\.origin!==location\.origin\)return;/);
 assert.match(app,/mv-battle-return-cards'\)\{closeOverlay\(\);document.querySelector/);
 assert.match(app,/close\.onclick=closeOverlay/);
 assert.match(battle,/mushiverseBattleV2Sfx/);
});
