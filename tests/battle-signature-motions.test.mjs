import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signatureFor} from '../js/battle-special-signatures.mjs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('every insect gets a stable original signature name and motion',()=>{
 const cards=['双隆角ヴァルト','鋸弧顎ザグリオ','長弧双顎ラグナス'];
 for(const name of cards){const a=signatureFor({name});assert.ok(a.name&&a.motion&&a.description);assert.deepEqual(a,signatureFor({name}));}
});
test('all six signature motions have an animation',()=>{
 for(const motion of ['thunder','slash','quake','cyclone','flare','starlight'])assert.ok(page.includes('[data-special-motion='+motion+']'));
});
test('special names appear on button and reveal, animations clear on reset',()=>{
 assert.match(page,/signature\(p\)\.name/);
 assert.match(page,/arena\.dataset\.specialMotion=signature\(current\(\)\)\.motion/);
 assert.match(page,/delete el\('arena'\)\.dataset\.specialMotion/);
});
