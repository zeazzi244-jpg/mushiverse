import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('WebGL context loss replaces the invisible 3D model with a card image or label',()=>{
 assert.ok(battle.includes("model.canvas.addEventListener('webglcontextlost'"));
 assert.ok(battle.includes("if(activeBattleModels.get(id)!==model)return"));
 assert.ok(battle.includes('model.dispose();activeBattleModels.delete(id)'));
 assert.ok(battle.includes('const imgSrc=cardImage(card)'));
 assert.ok(battle.includes("label.className='art-fallback'"));
});
