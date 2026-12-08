import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync('www/js/collection-tools.js','utf8');
function search(){
  const context=createContext({window:{},calls:{names:0}});
  runInContext(`
    const normalize=String.prototype.normalize;
    String.prototype.normalize=function(...args){
      if(String(this).startsWith('種'))calls.names++;
      return Reflect.apply(normalize,this,args);
    };
  `+source,context);
  return {select:context.window.mushiverseCollectionTools.select,calls:context.calls};
}
const cards=(count)=>Array.from({length:count},(_,i)=>({name:'種'+i+'ノクティア',number:i+1,rarity:'N',count:0}));
const options=query=>({query,filter:'all',sort:'number'});

test('name search normalizes the 400 species only once, even when account changes rebuild catalogue rows',()=>{
  const {select,calls}=search();
  for(const query of ['の','ノク','のくて','ﾉｸﾃｨｱ']){
    assert.equal(select(cards(400),options(query)).length,400);
    assert.equal(calls.names,400);
  }
  assert.equal(select(cards(400),options('No.2'))[0].number,2);
  assert.equal(select(cards(400),options('N')).length,400);
  assert.equal(calls.names,400);
});

test('name cache is bounded and never caches ownership or result rows',()=>{
  const {select,calls}=search();
  const rows=cards(513);
  select(rows,options('の'));
  assert.equal(calls.names,513);
  const owned={...rows[0],count:1};
  assert.equal(select([owned],{...options('の'),filter:'owned'})[0],owned);
  assert.equal(calls.names,514,'oldest name was evicted');
  assert.equal(select([rows[0]],{...options('の'),filter:'owned'}).length,0);
  assert.equal(calls.names,514);
});
