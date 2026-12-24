import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const battle = readFileSync(new URL('../battle-v2.html', import.meta.url), 'utf8');
const audio = readFileSync(new URL('../js/battle-sfx.mjs', import.meta.url), 'utf8');

test('battle soundtrack is not controlled by gacha mute or tap sound settings', () => {
  for (const source of [battle, audio]) {
    assert.doesNotMatch(source, /getItem\(['"]mushiverse-gacha-mute['"]\)/);
    assert.doesNotMatch(source, /getItem\(['"]mushiverse-tap-sounds-enabled['"]\)/);
    assert.match(source, /getItem\(['"]mushiverse-battle-volume['"]\)/);
    assert.match(source, /getItem\(['"]mushiverse-battle-mute['"]\)/);
  }
});

test('battle start calls music sync after a player gesture', () => {
  assert.match(battle, /function beginBattle\\(\\)[\\s\\S]*?playCue\\('battle-start',true\\);syncMusic\\(\\)/);\n  assert.match(battle, /startBattleMusic,stopBattleMusic/);
});

test('battle finish and exit stop battle music', () => {
  assert.match(battle, /function finish\\(msg\\)\\{clearEffects\\(\\);window\\.mushiverseBattleV2Sfx\\?\\.stopMusic\\?\\.\\(\\)/);
  assert.match(battle, /function stopSound\(\)\{window\.mushiverseBattleV2Sfx\?\.stop\(\)\}/);
  assert.match(audio, /export function stopBattleMusic\(\)/);
});
