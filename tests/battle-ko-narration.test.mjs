import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const narrator=readFileSync(new URL('../js/battle-ko-narration.mjs',import.meta.url),'utf8');
const battle=readFileSync(new URL('../js/battle-v1-preview.mjs',import.meta.url),'utf8');
test('approved high-rise V2 audio paths are used for both KO modes',()=>{
 assert.match(narrator,/\.\.\/assets\/audio\/mushiverse_ko_narrator_high_rise_v2\.wav/);
 assert.match(narrator,/\.\.\/assets\/audio\/mushiverse_boss_ko_narrator_high_rise_v2\.wav/);
});
test('KO voice only plays on final knockout and respects audio setting',()=>{
 assert.match(battle,/if\(impact\.knockout\)/);
 assert.match(battle,/if\(game\.winner\)playKoNarration\(\{boss,enabled:audio\}\)/);
});
test('narrator supports cleanup and missing-asset fallback',()=>{
 assert.match(narrator,/export function stopKoNarration/);
 assert.match(narrator,/audio\.addEventListener\('error',fallback/);
});

test('muting or closing battle cancels narration',()=>{
 assert.match(battle,/function stopAudio\(suspend=true\)\{stopKoNarration\(\);stopBattleSfx\(\{suspend\}\);\}/);
 assert.match(battle,/function cleanup\(suspendAudio=true\)/);
});
