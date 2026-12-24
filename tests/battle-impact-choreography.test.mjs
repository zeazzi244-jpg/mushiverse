import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('RPS reveal precedes hit audio and visual impact',()=>{
 assert.match(page,/playCue\('rps-reveal'\)/);
 assert.match(page,/impactTimer=setTimeout\(\(\)=>\{/);
 assert.match(page,/playEffects\(dealt,taken,special,state\.assist\?'LR':p\.rarity\);showDamagePopup\(dealt,taken\)/);
 assert.match(page,/\},260\)/);
});
test('restarting a battle cancels delayed impacts',()=>{
 assert.match(page,/battleEpoch\+\+;clearInterval\(timer\);clearTimeout\(roundTimer\);clearTimeout\(impactTimer\)/);
 assert.match(page,/if\(epoch!==battleEpoch\|\|state\.ended\)return/);
});
test('damage popups identify target and avoid untrusted markup',()=>{
 assert.match(page,/pop\.textContent='−'\+damage/);
 assert.match(page,/pop\.setAttribute\('aria-hidden','true'\)/);
 assert.match(page,/\.mv-damage-pop\.received/);
 assert.match(page,/\.mv-damage-pop\.dealt/);
});
