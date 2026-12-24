import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('training and selection views release WebGL resources',()=>{
 const begin=html.indexOf('function setView(view){');
 const end=html.indexOf('function setTraining(',begin);
 assert.ok(begin>=0&&end>begin);
 const view=html.slice(begin,end);
 assert.ok(view.includes('for(const model of activeBattleModels.values())model.dispose()'));
 assert.ok(view.includes('activeBattleModels.clear()'));
 assert.ok(view.includes('if(state)render()'));
});
test('card art only creates 3D models in the battle view',()=>{
 const begin=html.indexOf('function renderArt(id,card){');
 const end=html.indexOf('function clearEffects()',begin);
 assert.ok(begin>=0&&end>begin);
 assert.ok(html.slice(begin,end).includes('!trainingOpen&&!selectionOpen&&window.mushiverseCreateBattleModel'));
});
