import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const renderer=readFileSync(new URL('../js/battle-webgl-model.mjs',import.meta.url),'utf8');
const page=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
test('WebGL mesh uses actual 3D vertices and depth buffer',()=>{
 assert.match(renderer,/insectMesh\(card,insectSpecies\(card\),pose\)/);
 assert.match(renderer,/gl\.enable\(gl\.DEPTH_TEST\)/);
 assert.match(renderer,/gl\.drawArrays\(gl\.TRIANGLES,0,count\)/);
});
test('battle page uses WebGL and retains fallback',()=>{
 assert.match(page,/createBattleModel\(cards\[index\],side/);
 assert.match(page,/insectPortrait\(cards\[index\],side,pose\)/);
});
test('WebGL animation respects background and reduced motion',()=>{
 assert.match(renderer,/if\(!active\|\|document\.hidden\)return/);
 assert.match(renderer,/if\(active&&!reduceMotion&&actionDuration>0\)raf=requestAnimationFrame\(loop\)/);
 assert.match(page,/model\?\.dispose\(\)/);
});

test('3D attack motion translates model vertices and recoils',()=>{
 assert.match(renderer,/uniform vec3 uOffset;uniform float uScale/);
 assert.match(renderer,/gl\.uniform3f\(uOffset/);
 assert.match(renderer,/function animateAction\(kind,duration=700\)/);
 assert.match(page,/models\[attacker\]\?\.animateAction\(hornAttack\?'toss':'strike',650\)/);
 assert.match(page,/models\[1-attacker\]\?\.animateAction\(hornAttack\?'lifted':'recoil',650\)/);
});

test('horn toss includes a raised defender and landing trajectory',()=>{
 assert.match(renderer,/const toss=actionType==='toss',lift=actionType==='lifted'/);
 assert.match(renderer,/lift\?\.48\*Math\.pow\(motion,\.8\)/);
 assert.match(page,/const hornAttack=attacker===0/);
});
