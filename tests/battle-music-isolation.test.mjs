import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle soundtrack ignores gacha and tap sound preferences',()=>{
 for(const source of [battle,audio]){
  assert.doesNotMatch(source,/getItem\(['"]mushiverse-gacha-mute['"]\)/);
  assert.doesNotMatch(source,/getItem\(['"]mushiverse-tap-sounds-enabled['"]\)/);
  assert.match(source,/getItem\(['"]mushiverse-battle-volume['"]\)/);
  assert.match(source,/getItem\(['"]mushiverse-battle-mute['"]\)/);
 }
});
test('player start gesture unlocks audio and starts battle music',()=>{
 assert.ok(battle.includes("playCue('battle-start',true);syncMusic()"));
 assert.ok(battle.includes('startBattleMusic,stopBattleMusic'));
});
test('finish and exit stop music',()=>{
 assert.ok(battle.includes("function finish(msg){clearEffects();window.mushiverseBattleV2Sfx?.stopMusic?.()"));
 assert.ok(battle.includes('function stopSound(){window.mushiverseBattleV2Sfx?.stop()}'));
 assert.ok(audio.includes('export function stopBattleMusic()'));
});
