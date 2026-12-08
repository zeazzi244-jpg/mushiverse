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

const sample = [
  {name:'月影チョウ',number:12,rarity:'SSR',count:0},
  {name:'星影チョウ',number:18,rarity:'SSR',count:1,favorite:true},
  {name:'虹影チョウ',number:22,rarity:'SR',count:0},
  {name:'アルバセラフ',number:401,rarity:'LR',count:0},
  {name:'R Slate',number:402,rarity:'R',count:1}
];

test('rarity plus name supports full-width input, kana folding and ownership filters', () => {
  const {select} = search();
  assert.equal(select(sample,{...options('ｓｓｒ　ちょう'),filter:'missing'})[0],sample[0]);
  assert.equal(select(sample,{...options('ssr ﾁｮｳ'),filter:'favorite'})[0],sample[1]);
  assert.equal(select(sample,{...options('SSR チョウ'),sort:'copies'})[0],sample[1]);
  assert.equal(select(sample,options('SR チョウ')).length,1);
  assert.equal(select(sample,options('SSR アルバセラフ')).length,0);
  assert.equal(select(sample,options('R Slate'))[0],sample[4]);
});

test('rarity plus number uses the exact number and leaves standalone searches unchanged', () => {
  const {select} = search();
  assert.equal(select(sample,options('SSR No. ０１２'))[0],sample[0]);
  assert.equal(select(sample,options('SR #12')).length,0);
  assert.equal(select(sample,options('SSR 1 2')).length,0);
  assert.equal(select(sample,options('SSR')).length,2);
  assert.equal(select(sample,options('チョウ')).length,3);
  assert.equal(select(sample,options('#12'))[0],sample[0]);
});
