import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('formal battle has synchronized HP and hit feedback',()=>{
 assert.match(battle,/transition:width \.95s cubic-bezier/);
 assert.match(battle,/@keyframes mvHpImpact/);
 assert.match(battle,/@keyframes mvImpactJolt/);
 assert.match(battle,/@keyframes mvSpecialPulse/);
 assert.match(battle,/effectTimer=setTimeout\(clearEffects,special\?1180:1000\)/);
});
test('impact feedback respects reduced motion',()=>{
 assert.match(battle,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(battle,/#arena\.special-effect\{animation:none\}/);
});
