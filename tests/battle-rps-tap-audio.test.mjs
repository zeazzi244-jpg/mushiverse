import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sfx=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
const demo=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
test('each RPS gesture has its own synthesised sound',()=>{
 for(const name of ['rock','scissors','paper'])assert.match(sfx,new RegExp("kind==='rps-"+name+"'"));
});
test('RPS sound fires only for an active battle selection',()=>{
 assert.match(demo,/if\(!running\|\|busy\)return;sound\('rps-'\+k\);round\(k\)/);
});
test('mute switch controls the battle audio preference',()=>{
 assert.match(demo,/setBattleAudioEnabled\(true\)/);
 assert.match(demo,/setBattleAudioEnabled\(false\)/);
});
