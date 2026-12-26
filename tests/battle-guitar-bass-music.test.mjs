import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle soundtrack uses the owner-approved metal/EDM WAV, not a synthesized substitute',()=>{
 assert.ok(audio.includes('mushiverse_battle_dark_metal_edm_v1.wav'));
 assert.ok(audio.includes('mushiverse_last_stand_metal_edm_preview.wav'));
 assert.ok(audio.includes('mushiverse_dark_metal_edm_preview.wav'));
 assert.doesNotMatch(audio,/const battleMelody|const battleBass|selectionSoundtrack/);
});
