import test from 'node:test';
import assert from 'node:assert/strict';
import {battleHandArt,battleSoundArt} from '../js/battle-hand-art.js';
import {readFileSync} from 'node:fs';
const doc={createElementNS:(ns,tag)=>({ns,tag,attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v;},append(...c){this.children.push(...c);}})};
test('all three hand illustrations contain distinct original vector silhouettes and accessible decoration',()=>{
 const hands=['rock','scissors','paper'].map(h=>battleHandArt(h,doc));
 const walk=(node)=>[node,...node.children.flatMap(walk)];
 const part=(h,p)=>walk(h).find(n=>n.attrs['data-part']===p);
 assert.equal(new Set(hands.map(h=>part(h,'gesture').attrs.d)).size,3);
 assert.equal(new Set(hands.map(h=>part(h,'core').attrs['data-color'])).size,3);
 const extra=battleHandArt('rock',doc);
 const ids=[...hands,extra].flatMap(h=>walk(h).flatMap(n=>n.attrs.id?[n.attrs.id]:[]));
 assert.equal(new Set(ids).size,ids.length);
 for(const h of [...hands,extra]){
  assert.equal(h.tag,'svg');assert.equal(h.attrs['aria-hidden'],'true');
  const ownIds=new Set(walk(h).flatMap(n=>n.attrs.id?[n.attrs.id]:[]));
  for(const n of walk(h))for(const value of Object.values(n.attrs)){
   const match=/^url\(#([^)]*)\)$/.exec(value);if(match)assert.ok(ownIds.has(match[1]),'local paint ref');
  }
 }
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
