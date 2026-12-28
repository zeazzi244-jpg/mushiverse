import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {revealTimeline} from '../js/gacha-cinema-v2.mjs';
test('owned cards shorten every tier without moving disclosure outside the capsule',()=>{
 for(const rarity of ['N','R','SR','SSR','UR','LR']){
  const card={rarity,name:'創世の白蝶・アルバセラフ'};
  const fresh=revealTimeline({...card,isNew:true}),owned=revealTimeline({...card,isNew:false});
  assert.ok(owned.duration<fresh.duration);
  assert.ok(owned.freezeAt>=0&&owned.disclose<owned.duration);
  assert.equal(owned.alba,rarity==='LR');
 }
});
test('all ten V5 presentation assets are bundled SVGs without external references',()=>{
 const css=readFileSync(new URL('../css/gacha-cinematic-cues.css',import.meta.url),'utf8');
 const assets=new Set([...css.matchAll(/url\('\.\.\/(assets\/gacha\/v5\/[^']+)'\)/g)].map(match=>match[1]));
 assert.equal(assets.size,10);
 for(const asset of assets){
  const svg=readFileSync(new URL('../'+asset,import.meta.url),'utf8');
  assert.match(svg,/<svg\b/);assert.doesNotMatch(svg,/<script|<foreignObject|(?:href|src)=["']https?:/i);
 }
});
