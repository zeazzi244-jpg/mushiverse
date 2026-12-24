import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('all six signature families have individually colored impact effects',()=>{
 for(const family of ['thunder','slash','quake','cyclone','flare','starlight']){
  assert.ok(page.includes('#arena.special-effect[data-special-motion='+family+']{--signature-glow:'),family);
 }
});
test('signature overlay is non-interactive and honors reduced motion',()=>{
 assert.match(page,/#arena\.special-effect::before\{[^}]*pointer-events:none/);
 assert.match(page,/#arena\.special-effect::before\{animation:none;opacity:1;scale:1\}/);
});
