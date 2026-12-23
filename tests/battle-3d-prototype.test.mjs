import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');

test('3D battle demo stays isolated from wallet and production purchases',()=>{
 assert.match(html,/insectPortrait/);
 assert.match(html,/animateStrike/);
 assert.doesNotMatch(html,/coin_balance|purchase\(|wallet_update|supabase\.from/);
});
test('one-on-one ten second RPS with HP zero KO',()=>{
 assert.match(html,/let hp=\[100,100\]/);
 assert.match(html,/seconds=10/);
 assert.match(html,/const beats=\{rock:'scissors',scissors:'paper',paper:'rock'\}/);
 assert.match(html,/hp\.some\(v=>v===0\)/);
});
test('impact, animation and audio can be toggled without auto playing',()=>{
 assert.match(html,/id="impact"/);
 assert.match(html,/id="sound" aria-pressed="false"/);
 assert.match(html,/startBattleMusic/);
 assert.match(html,/stopBattleSfx/);
 assert.match(html,/roundToken\+\+/);
 assert.match(html,/if\(audioOn\)startBattleMusic/);
});
test('background cancels active battle and audio',()=>{
 assert.match(html,/visibilitychange/);
 assert.match(html,/if\(document\.hidden\)\{roundToken\+\+;stopBattleSfx\(\)/);
});
