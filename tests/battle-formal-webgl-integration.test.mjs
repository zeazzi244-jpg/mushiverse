import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const renderer=readFileSync(new URL('../js/battle-webgl-model.mjs',import.meta.url),'utf8');
test('formal battle uses WebGL models and preserves card-image fallback',()=>{
 assert.ok(html.includes('window.mushiverseCreateBattleModel=createBattleModel'));
 assert.ok(html.includes('const activeBattleModels=new Map()'));
 assert.ok(html.includes('activeBattleModels.set(id,model)'));
 assert.ok(html.includes('if(model){'));
 assert.ok(html.includes('const src=cardImage(card)'));
 assert.ok(html.includes('model.dispose()'));
 assert.ok(renderer.includes('export function createBattleModel('));
});
test('formal battle has WebGL strike, recoil, special launch and canvas sizing',()=>{
 assert.ok(html.includes('.art canvas.rpsInsectModel'));
 for(const move of ["animateAction(special?'toss':'strike'","animateAction('recoil'","animateAction(special?'lifted':'recoil'"]){assert.ok(html.includes(move),move)}
});
