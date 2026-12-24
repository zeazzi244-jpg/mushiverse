import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const model=readFileSync(new URL('../js/battle-webgl-model.mjs',import.meta.url),'utf8');
test('failed shader compilation releases any successful shader',()=>{
 assert.match(model,/if\(!vs\|\|!fs\)\{if\(vs\)gl\.deleteShader\(vs\);if\(fs\)gl\.deleteShader\(fs\);return null;\}/);
});
test('failed program linking releases the incomplete program',()=>{
 assert.ok(model.includes('if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null;}'));
});

test('null GPU program and vertex buffer allocation safely release resources',()=>{
 assert.ok(model.includes('if(!program){gl.deleteShader(vs);gl.deleteShader(fs);return null;}'));
 assert.ok(model.includes('if(!vbo){gl.deleteProgram(program);return null;}'));
});

test('null shader allocation returns safely without calling shaderSource',()=>{
 assert.ok(model.includes('const s=gl.createShader(type);if(!s)return null;gl.shaderSource(s,source)'));
});
