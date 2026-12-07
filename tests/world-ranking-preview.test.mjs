import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import test from 'node:test';
import {previewWorldRanking} from '../scripts/world-ranking-preview.mjs';

const post=(countryCode,authorId,index,patch={})=>({id:countryCode+':'+authorId+':'+index,
  countryCode,authorId,visibility:'public',countryShared:true,...patch});
const group=(code,prefix,n)=>Array.from({length:n},(_,i)=>post(code,prefix+i,i));

test('isolated world rankings suppress small cohorts, private or blocked entries, and unpublished countries',()=>{
  const rows=[...group('JP','a',3),...group('BR','b',2),...group('ZZ','z',3),...group('QQ','q',3),
    post('BR','c',1,{countryShared:false}),post('BR','d',2,{visibility:'private'}),
    post('BR','e',3,{visibility:undefined}),post('BR','f',4),post('BR','g',5),
    post('JP','original',1,{id:'conflict',coordinates:[43,144],notes:'private'}),
    post('JP','different',1,{id:'conflict'})];
  assert.deepEqual(previewWorldRanking(rows,{hidden:new Set(['BR:f:4']),blocked:new Set(['g'])}),
    [{code:'JP',score:3,rank:1}]);
  assert.equal(existsSync('www/scripts/world-ranking-preview.mjs'),false,'isolated logic must not ship in the app');
});

test('ranking uses disjoint public rows, caps each author and assigns ties without leaking identity',()=>{
  const burst=Array.from({length:20},(_,i)=>post('JP','same',i));
  const rows=[...burst,burst[0],...group('JP','other',2),...group('CA','c',7),...group('ES','e',3)];
  const result=previewWorldRanking(rows);
  assert.deepEqual(result,[
    {code:'CA',score:7,rank:1},{code:'JP',score:7,rank:1},{code:'ES',score:3,rank:3}
  ]);
  assert.ok(result.every(row=>Object.keys(row).length===3));
  assert.deepEqual(previewWorldRanking(rows.toReversed()),result);
});
