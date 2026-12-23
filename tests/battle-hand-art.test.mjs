import test from 'node:test';
import assert from 'node:assert/strict';
import {battleHandArt,battleSoundArt} from '../js/battle-hand-art.js';
import {readFileSync} from 'node:fs';
const doc={createElementNS:(ns,tag)=>({ns,tag,attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v;},append(...c){this.children.push(...c);}})};
test('all three hand illustrations contain distinct original vector silhouettes and accessible decoration',()=>{
 const hands=['rock','scissors','paper'].map(h=>battleHandArt(h,doc));
 assert.equal(new Set(hands.map(h=>h.children[1].attrs.d)).size,3);
 assert.equal(new Set(hands.map(h=>h.children[0].attrs.fill)).size,3);
 for(const h of hands){assert.equal(h.tag,'svg');assert.equal(h.attrs['aria-hidden'],'true');assert.equal(h.children.length,3);}
 assert.equal(battleHandArt('unknown',doc),null);
 assert.notEqual(battleSoundArt(true,doc).children[0].attrs.d,battleSoundArt(false,doc).children[0].attrs.d);
});
test('compact arena uses local forest artwork, auto height, and vector hand selectors',()=>{
 const css=readFileSync('css/battle-v1-preview.css','utf8');
 assert.match(css,/\.mvBattleV1Body\.mvBattleV1Playing\{height:auto;min-height:0;grid-template-rows:none/);
 assert.match(css,/url\("battle\/forest-arena\.svg"\)/);
 assert.match(readFileSync('css/battle/forest-arena.svg','utf8'),/<title>Original woodland clearing/);
 for(const h of ['rock','scissors','paper'])assert.ok(css.includes('[data-hand='+h+']'));
});
