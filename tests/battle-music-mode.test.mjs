import test from 'node:test';
import assert from 'node:assert/strict';
import {battleMusicMode} from '../js/battle-music-mode.mjs';
const game=(a,b,winner=null)=>({player:[{hp:a,maxHp:100}],cpu:[{hp:b,maxHp:100}],winner});
test('card preparation selects preparation music',()=>assert.equal(battleMusicMode(null,'prep'),'prep'));
test('normal battle uses battle music',()=>assert.equal(battleMusicMode(game(100,90),'play'),'battle'));
test('either fighter at exactly 30 percent triggers crisis',()=>{
 assert.equal(battleMusicMode(game(30,100),'play'),'crisis');
 assert.equal(battleMusicMode(game(100,30),'play'),'crisis');
});
test('above threshold stays normal',()=>assert.equal(battleMusicMode(game(31,31),'play'),'battle'));
test('KO and result silence music',()=>{
 assert.equal(battleMusicMode(game(0,50,'cpu'),'impact'),'silent');
 assert.equal(battleMusicMode(game(50,0,'player'),'result'),'silent');
});
test('invalid HP values cannot cause a false crisis',()=>{
 assert.equal(battleMusicMode({player:[{hp:5,maxHp:0}],cpu:[{hp:80,maxHp:100}]},'play'),'battle');
});
