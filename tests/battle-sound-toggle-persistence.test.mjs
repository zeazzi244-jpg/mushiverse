import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('battle sound toggle persists mute and restores audible volume',()=>{
 assert.match(page,/setItem\('mushiverse-battle-mute',String\(!soundEnabled\)\)/);
 assert.match(page,/if\(soundEnabled&&soundVolume\(\)===0\)window\.localStorage\?\.setItem\('mushiverse-battle-volume','0\.75'\)/);
 assert.match(page,/getItem\('mushiverse-battle-mute'\)!=='true'/);
});
test('sound button updates accessibility and unlocks audio on direct tap',()=>{
 assert.match(page,/setAttribute\('aria-label',soundEnabled\?/);
 assert.match(page,/if\(soundEnabled\)\{playCue\('select',true\);syncMusic\(\)\}else stopSound\(\)/);
 assert.match(page,/el\('soundToggle'\)\.onclick=\(\)=>setBattleSound\(!soundEnabled\)/);
});
