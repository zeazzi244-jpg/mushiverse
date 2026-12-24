import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('WebGL context loss replaces the invisible 3D model with a card image or label',()=>{
 assert.ok(battle.includes("model.canvas.addEventListener('webglcontextlost'"));
 assert.ok(battle.includes("if(activeBattleModels.get(id)!==model)return"));
 assert.ok(battle.includes('try{model.dispose()}catch{}finally{activeBattleModels.delete(id)}'));
 assert.ok(battle.includes('const imgSrc=cardImage(card)'));
 const lossHandler=battle.split("model.canvas.addEventListener('webglcontextlost',()=>{")[1]?.split('},{once:true})')[0];
 assert.ok(lossHandler,'context-loss handler exists');
 assert.ok(!lossHandler.includes('delete node.dataset.card'),'do not trigger endless WebGL recreation');
 assert.ok(lossHandler.includes("img.addEventListener('error'"),'broken fallback images must show text');
 assert.ok(battle.includes("label.className='art-fallback'"));
});

test('WebGL context-loss fallback survives driver errors during cleanup',()=>{
 const handler=battle.split("model.canvas.addEventListener('webglcontextlost',()=>{")[1]?.split('},{once:true})')[0];
 assert.ok(handler?.includes('try{model.dispose()}catch{}finally{activeBattleModels.delete(id)}'));
 assert.ok(handler.includes('const imgSrc=cardImage(card)'));
});
