import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
const window={};
for(const name of ['collection-tools','collection-language']){
  runInNewContext(readFileSync('www/js/'+name+'.js','utf8'),{window});
}
const {collectorProgress}=window.mushiverseCollectionTools;
const {forLocale}=window.mushiverseCollectionLanguage;
test('collector XP derives from unique catalogue counts and follows milestone boundaries',()=>{
  for(const [owned,total,level,rank,xp,nextXp] of [
    [-1,400,1,'rankBeginner',0,100],[9,400,1,'rankBeginner',90,100],
    [10,400,2,'rankBeginner',100,250],[25,400,3,'rankExplorer',250,500],
    [100,400,5,'rankResearcher',1000,2000],[300,400,7,'rankResearcher',3000,4000],
    [900,400,8,'rankMaster',4000,null],[12,12,3,'rankMaster',120,null],[25,25,3,'rankMaster',250,null]
  ]){
    const progress=collectorProgress(owned,total);
    assert.deepEqual([progress.level,progress.rank,progress.xp,progress.nextXp],[level,rank,xp,nextXp]);
  }
  assert.equal(collectorProgress(7,0),null);
  assert.equal(collectorProgress(Infinity,400).xp,0);
  assert.match(readFileSync('www/index.html','utf8'),/collectorProgress\(owned,species\.length\)/);
});
test('collector summary is localized in eight languages and omits a target after completion',()=>{
  const ongoing=collectorProgress(100,400);
  const done=collectorProgress(400,400);
  for(const [lang,prefix] of [['ja','採集家 Lv.5'],['en','Collector Lv. 5'],['ko','수집가 Lv. 5'],
    ['zh-Hans','收藏家 Lv.5'],['zh-Hant','收藏家 Lv.5'],['es','Coleccionista Nv. 5'],
    ['fr','Collectionneur niv. 5'],['de','Sammler Stufe 5']]){
    const locale=forLocale(lang);
    const summary=locale.collectorSummary(ongoing);
    assert.ok(summary.startsWith(prefix+' · '),summary);
    assert.ok(summary.endsWith(locale.format(1000)+' / '+locale.format(2000)+' XP'),summary);
    assert.equal(locale.collectorSummary(done).includes(' / '),false);
    assert.equal(locale.collectorSummary(null),'');
  }
  assert.equal(forLocale('it').collectorSummary(done),forLocale('en').collectorSummary(done));
});

test('a draw queues a level-up only for the owner who crossed a threshold',()=>{
  const html=readFileSync('www/index.html','utf8');
  const source=html.slice(html.indexOf('let previousCollector;'),html.indexOf('function emojiFor',html.indexOf('let previousCollector;')));
  let count=9;
  const species=Array.from({length:40},(_,i)=>['species-'+i]);
  const player={user:{id:'first'},mushiverseCollectionTools:{collectorProgress}};
  const ctx={window:player,species,$:()=>({}),readCards:()=>species.slice(0,count).map(([name])=>({name}))};
  runInNewContext(source,ctx);
  const update=draw=>runInNewContext('updateProfileRate('+draw+'); levelCelebration',ctx);
  assert.ok(!update(false));
  count=10;
  assert.equal(update(true).level,2);
  player.user={id:'second'};
  count=25;
  assert.equal(update(true),null);
  assert.equal(update(true),null);
});
