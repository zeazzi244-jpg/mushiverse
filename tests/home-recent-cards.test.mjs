import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('recent home panel loaded and allowed in game-only UI, no writes',()=>{
 const h=read('index.html'),p=read('js/home-recent-cards.js');
 assert.match(h,/js\/home-recent-cards\.js/);assert.match(h,/value="newest"/);assert.match(h,/#profile > :not\([^)]*#mvHomeRecentCards/);
 assert.match(h,/#profile:not\(.mv86Expanded\)>:not\(:is\([^)]*#mvHomeRecentCards/);
 assert.match(p,/authRestorePending/);assert.match(p,/window\.user\?\.id/);assert.doesNotMatch(p,/localStorage\.setItem|\.invoke\(/);
});
test('newest sorts most recent unique acquisition first; stable catalogue fallback and existing filters',()=>{
 const context={window:{}};vm.runInNewContext(read('js/collection-tools.js'),context);
 const select=context.window.mushiverseCollectionTools.select;
 const data=[{name:'A',count:2,number:1},{name:'B',count:1,number:2},{name:'C',count:0,number:3}];
 const recent=[{name:'A'},{name:'B'},{name:'A'}];
 for(const [sort,filter,names] of [['newest','all','A,B,C'],['newest','owned','A,B'],['newest','missing','C'],['copiesAsc','all','C,B,A']]){
   assert.equal(select(data,{sort,filter,recent}).map(c=>c.name).join(','),names);
 }
 assert.equal(data.map(c=>c.name).join(','),'A,B,C');
});
