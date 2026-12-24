import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
test('special attack charges on successful player hits and consumes charge',()=>{
 assert.match(html,/const special=win&&charge>=3/);
 assert.match(html,/if\(win\)charge=special\?0:Math\.min\(3,charge\+1\)/);
 assert.match(html,/damage=special\?38:24/);
 assert.match(html,/impact\(damage\)/);
});
test('KO overlay, sound and reduced-motion handling exist',()=>{
 assert.match(html,/class="ko-banner"/);
 assert.match(html,/sound\('ko'\)/);
 assert.match(html,/\.arena\.ko \.ko-banner,\.special-meter\.ready\{animation:none\}/);
});
test('restart resets special charge',()=>{
 assert.match(html,/hp=\[100,100\];charge=0;updateSpecial\(\)/);
});
