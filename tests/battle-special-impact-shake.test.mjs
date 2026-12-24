import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('special camera jolt and launch are only enabled on a confirmed damaging special',()=>{
 assert.match(page,/if\(special&&dealt>0\)\{arena\.classList\.add\('special-effect','mv-special-impact'\)/);
 for(const name of ['mvSpecialCameraJolt','mvSpecialEnemyLaunch','mvSpecialPlayerLaunch'])assert.ok(page.includes('@keyframes '+name));
});
test('temporary special impact is cleared and reduced motion is respected',()=>{
 assert.match(page,/classList\.remove\('mv-special-windup','mv-special-impact'\)/);
 assert.match(page,/@media\(prefers-reduced-motion:reduce\)\{#arena\.mv-special-impact,#arena\.mv-special-impact \.fighter \.art\{animation:none!important\}\}/);
});
