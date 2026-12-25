import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle UI passes a fixed cue level and audio engine scales by volume once',()=>{
 assert.ok(html.includes('window.mushiverseBattleV2Sfx?.play(kind,0,2.2)'));
 assert.ok(!html.includes('play(kind,0,2.2*volume)'));
 assert.ok(audio.includes('*volume()*2.7'));
});
