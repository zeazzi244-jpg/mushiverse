import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../js/battle-v1-preview.mjs',import.meta.url),'utf8');
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle UI routes HP music and KO silence',()=>{
 assert.match(battle,/battleMusicMode\(game,phase\)/);
 assert.match(battle,/if\(game\.winner\)stopBattleMusic\(\);else updateMusicMode\(\);/);
 assert.match(battle,/if\(audio&&phase!=='result'\)updateMusicMode\(\)/);
});
test('music engine supports preparation, battle and crisis without touching gacha',()=>{
 assert.match(audio,/\['prep','battle','crisis'\]/);
 assert.match(audio,/musicMode==='crisis'/);
 assert.doesNotMatch(audio,/mushiverse-gacha-mute/);
});
