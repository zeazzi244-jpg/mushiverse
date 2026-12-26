import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('original approved music is decoded unchanged, metallic effect voices retain the plucked envelope',()=>{
 assert.ok(source.includes('music=false,pluck=false'));
 assert.ok(source.includes('if(pluck)gain.gain.exponentialRampToValueAtTime'));
 assert.ok(source.includes('rarity:true,pluck:true'));
 assert.ok(source.includes('start+Math.min(duration*.62,.12)'));
 assert.match(source,/decoded=await ctx.decodeAudioData\(bytes\)/);
 assert.match(source,/source.buffer=decoded;source.loop=true/);
 assert.doesNotMatch(source,/music:true,pluck:true/);
});
