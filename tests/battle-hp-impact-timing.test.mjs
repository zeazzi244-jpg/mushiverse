import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const start=page.indexOf('function resolve(');
const resolve=page.slice(start,page.indexOf("document.querySelectorAll('[data-move]')",start));
test('HP is updated after reveal, within guarded delayed impact',()=>{
 const reveal=resolve.indexOf("playCue('rps-reveal')");
 const timer=resolve.indexOf('impactTimer=setTimeout');
 const hp=resolve.indexOf('state.enemyHp-=dealt;state.playerHp[state.index]-=taken;');
 const impact=resolve.indexOf('playEffects(dealt,taken,special');
 assert.ok(reveal>=0&&timer>reveal&&hp>timer&&impact>hp);
 assert.match(resolve,/if\(epoch!==battleEpoch\|\|state\.ended\)return/);
});
test('damage popups have their own lifecycle and are cleared on reset',()=>{
 assert.match(page,/pop\.addEventListener\('animationend',\(\)=>pop\.remove\(\),\{once:true\}\)/);
 assert.match(page,/function clearEffects\(\).*?querySelectorAll\('\.mv-damage-pop'\)/);
});
