import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const model=readFileSync(new URL('../js/battle-webgl-model.mjs',import.meta.url),'utf8');
test('WebGL insect animation resumes when the iOS page becomes visible',()=>{
 assert.ok(model.includes("function onVisibilityChange(){if(!document.hidden)resume()}"));
 assert.ok(model.includes("document.addEventListener('visibilitychange',onVisibilityChange)"));
});
test('WebGL model releases its visibility listener on disposal or context loss',()=>{
 const removals=model.match(/document\.removeEventListener\('visibilitychange',onVisibilityChange\)/g)||[];
 assert.equal(removals.length,2);
 assert.ok(model.includes('function dispose(){active=false'));
});
