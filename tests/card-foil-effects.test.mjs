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
