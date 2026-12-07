import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const sheet=readFileSync('www/css/winter-collection.css','utf8');
const rules=sheet.slice(sheet.indexOf('/* Foil is display-only.'));
test('the dedicated foil layer assigns a distinct highlight to each tier without taking the rarity badge',()=>{
  const colors=[...rules.matchAll(/data-card-rarity="(N|R|SR|SSR|LR)"\](?:, \.mvAlbaGuideArt)? \{ --mvFoil: (#[0-9a-f]{6});/g)];
  assert.deepEqual(colors.map(x=>x[1]),['N','R','SR','SSR','LR']);
  assert.equal(new Set(colors.map(x=>x[2])).size,5);
  assert.match(rules,/pointer-events: none/);
  assert.doesNotMatch(rules,/::after\s*\{/);
  assert.match(rules,/\.mvAlbaGuide\[open\] \.mvAlbaGuideArt::before/);
});

test('the grid is static; one owned detail or one rare result can animate only with full effects enabled',()=>{
  const animation=rules.slice(rules.indexOf('@media (prefers-reduced-motion:no-preference)'),rules.indexOf('@keyframes mvCardFoilPass'));
  assert.match(animation,/not\(\.forceReduce\):not\(\.mvGachaEco\)/);
  assert.match(animation,/data-owned="true"/);
  assert.match(animation,/:nth-child\(1 of :is\(\.mv88Card-SR,\.mv88Card-SSR,\.mv88Card-LR\)\)/);
  assert.match(animation,/not\(\.mvSpectacleSuspended,\.mvSpectacleHidden\)/);
  assert.doesNotMatch(animation,/\.mv90Tile|infinite/);
  assert.doesNotMatch(rules,/data-owned="false"/);
});

test('extra sparkles share a single rare-result layer and its animation changes only transform and opacity',()=>{
  const foil=rules.slice(rules.indexOf('/* The single foil strip'),
    rules.indexOf('@media (prefers-reduced-motion:no-preference)'));
  assert.doesNotMatch(foil,/#mv88Reveal \.mv88Results:not\(\[hidden\]\) \.mvSharedCardArt/);
  assert.match(foil,/\.mv88Card:nth-child\(1 of :is\(\.mv88Card-SR,\.mv88Card-SSR,\.mv88Card-LR\)\) > \.mvSharedCardArt/);
  assert.match(foil,/radial-gradient\(circle at .*?transparent 5px\)/);
  const keyframes=rules.slice(rules.indexOf('@keyframes mvCardFoilPass'),rules.indexOf('@media (forced-colors:active)'));
  assert.deepEqual([...new Set([...keyframes.matchAll(/(\b[\w-]+):\s/g)].map(x=>x[1]))].sort(),['opacity','transform']);
  assert.match(rules,/mvCardFoilPass 900ms ease-out 1;/);
  assert.doesNotMatch(rules,/will-change|infinite|background-position/);
});
