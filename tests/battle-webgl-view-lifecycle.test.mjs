import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('training keeps the parent-owned read-only entry and cannot begin old battle',()=>{
 const begin=html.indexOf('function setView(view){');
 const end=html.indexOf('function setTraining(',begin);
 assert.ok(begin>=0&&end>begin);
 const view=html.slice(begin,end);
 assert.match(view,/if\(trainingOnly\)view='training'/);
 assert.match(view,/if\(trainingOpen\)renderTraining\(\)/);
 assert.match(html,/function choose\(move,special=false\)\{if\(trainingOnly\|\|/);
 assert.match(html,/function resolve\(move,timeout=false,special=false\)\{if\(trainingOnly\|\|/);
 assert.match(app,/frame\.src='battle-v2\.html\?mode=training'/);
 assert.match(app,/message\.source!==frame\.contentWindow\|\|message\.origin!==location\.origin/);
});
test('visibility handling preserves sound cleanup but never resumes removed 3D resources',()=>{
 assert.match(html,/if\(document\.hidden\)\{stopSound\(\);return;\}/);
 assert.doesNotMatch(html,/activeBattleModels|mushiverseCreateBattleModel|battle-webgl-ready/);
});

test('embedded training exposes only the parent return control while standalone source remains navigable',()=>{
 assert.match(app,/close\.textContent='← カードへ戻る'/);
 assert.match(app,/close\.onclick=closeOverlay/);
 assert.match(html,/if\(trainingOnly\)\{[\s\S]*?if\(window\.parent!==window\)\{el\('closeTraining'\)\.hidden=true;el\('returnCards'\)\.hidden=true;\}/);
 assert.match(html,/else el\('closeTraining'\)\.textContent='カードへ戻る'/);
 assert.match(html,/el\('returnCards'\)\.onclick=/);
});
