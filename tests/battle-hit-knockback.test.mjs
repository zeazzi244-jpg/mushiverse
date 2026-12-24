import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('both combatants recoil and land in their own direction',()=>{
 for(const motion of ['mvEnemyKnockback','mvPlayerKnockback','mvEnemyHeavyKnockback','mvPlayerHeavyKnockback'])assert.ok(html.includes('@keyframes '+motion));
 assert.match(html,/#arena\.hit-enemy \.fighter\.enemy \.art\{animation:mvEnemyKnockback/);
 assert.match(html,/#arena\.hit-player \.fighter:not\(\.enemy\) \.art\{animation:mvPlayerKnockback/);
});
test('large damage switches to heavy knockback and cleanup resets it',()=>{
 assert.match(html,/arena\.dataset\.impactStrength=damage>=30\?'heavy':'normal'/);
 assert.match(html,/delete el\('arena'\)\.dataset\.impactStrength/);
});
test('reduced motion preference disables knockback animation',()=>{
 assert.match(html,/@media\(prefers-reduced-motion:reduce\)\{#arena\.hit-enemy \.fighter\.enemy \.art,#arena\.hit-player \.fighter:not\(\.enemy\) \.art\{animation:none\}\}/);
});
