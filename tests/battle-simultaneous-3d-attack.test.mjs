import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('simultaneous damage does not override the player strike with recoil',()=>{
 assert.ok(html.includes("if(dealt>0)activeBattleModels.get('part')?.animateAction(special?'toss':'strike'"));
 assert.ok(html.includes("else if(taken>0)activeBattleModels.get('part')?.animateAction('recoil'"));
 assert.ok(!html.includes("\n if(taken>0)activeBattleModels.get('part')?.animateAction('recoil'"));
});
test('enemy attacks when dealing damage and recoils when only receiving',()=>{
 assert.ok(html.includes("if(taken>0)activeBattleModels.get('eart')?.animateAction('strike'"));
 assert.ok(html.includes("else if(dealt>0)activeBattleModels.get('eart')?.animateAction(special?'lifted':'recoil'"));
});
