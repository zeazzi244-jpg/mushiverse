import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle guitar lead uses a decaying plucked envelope',()=>{
 assert.ok(source.includes('music=false,pluck=false'));
 assert.ok(source.includes('if(pluck)gain.gain.exponentialRampToValueAtTime'));
 assert.ok(source.includes("music:true,pluck:true"));
 assert.ok(source.includes('start+Math.min(duration*.62,.12)'));
});
