import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createPityPreview,PREVIEW_LIMIT,PREVIEW_SOURCE} from './fixtures/free-gacha-pity-preview.mjs';

const n = count => Array(count).fill('N');
function fixture(){
  const preview=createPityPreview();
  let id=0;
  const draw=(baseTiers,extra={})=>preview.draw({source:PREVIEW_SOURCE,drawId:'draw-'+ ++id,baseTiers,...extra});
  const misses=count=>{for(let i=0;i<count;i++)draw(n(1));};
  return {preview,draw,misses};
}

test('exactly the hundredth non-SSR draw becomes SSR and resets',()=>{
  const {preview,draw,misses}=fixture();
  misses(PREVIEW_LIMIT-2);
  const before=draw(['R']);
  assert.deepEqual(before.cards,[{baseTier:'R',tier:'R',guaranteed:false}]);
  assert.equal(preview.progress().untilGuarantee,1);
  assert.deepEqual(draw(['N']).cards,[{baseTier:'N',tier:'SSR',guaranteed:true}]);
  assert.deepEqual(preview.progress(),{misses:0,untilGuarantee:100});
});

test('SR does not reset the streak; natural SSR resets without adding a second SSR',()=>{
  const {preview,draw,misses}=fixture();
  misses(98);
  assert.deepEqual(draw(['SR']).cards,[{baseTier:'SR',tier:'SR',guaranteed:false}]);
  assert.equal(preview.progress().misses,99);
  assert.deepEqual(draw(['SSR']).cards,[{baseTier:'SSR',tier:'SSR',guaranteed:false}]);
  assert.equal(preview.progress().misses,0);
});

test('ten ten-draw batches with no natural SSR yield just one SSR at card 100',()=>{
  const {preview,draw}=fixture();
  for(let i=0;i<9;i++) assert.equal(draw(n(10)).cards.some(x=>x.tier==='SSR'),false);
  const last=draw(n(10));
  assert.deepEqual(last.cards.map(x=>x.tier),[...n(9),'SSR']);
  assert.equal(last.cards[9].guaranteed,true);
  assert.equal(preview.progress().misses,0);
});

test('ten-draw checkpoints occur in order without replacing a later natural SSR',()=>{
  const {preview,draw,misses}=fixture();
  misses(97);
  const result=draw([...n(6),'SSR',...n(3)]);
  assert.equal(result.cards.filter(c=>c.guaranteed).length,1);
  assert.equal(result.cards[2].tier,'SSR');
  assert.equal(result.cards[6].tier,'SSR');
  assert.equal(result.misses,3);
  assert.equal(preview.progress().untilGuarantee,97);
});

test('replays cannot advance the counter or claim a guarantee again',()=>{
  const {preview,draw,misses}=fixture();
  misses(99);
  const first=draw(['N'],{drawId:'retry'});
  draw(n(10));
  const replay=draw(['N'],{drawId:'retry'});
  assert.equal(first.replayed,false);
  assert.equal(replay.replayed,true);
  assert.deepEqual(first.cards,replay.cards);
  assert.throws(()=>draw(['R'],{drawId:'retry'}),/different input/);
  assert.equal(preview.progress().misses,10);
});

test('rejects paid, LR, malformed and sparse input without touching preview state',()=>{
  const {preview,draw}=fixture();
  for(const source of ['paid','wallet','production',null]){
    assert.throws(()=>draw(['N'],{source}),/Only free preview/);
  }
  for(const values of [['LR'],['N','N'],Array(10),[null]])assert.throws(()=>draw(values));
  assert.throws(()=>draw(['N'],{drawId:'with whitespace'}));
  assert.equal(preview.progress().misses,0);
});

test('the fixtures are excluded from shipped web assets and the UI is clearly simulated',()=>{
  const html=readFileSync('tests/fixtures/free-gacha-pity-preview.html','utf8');
  assert.match(html,/実際の抽選、カード付与、コイン消費はありません/);
  assert.match(html,/role="status"/);
  assert.doesNotMatch(readFileSync('www/index.html','utf8'),/free-gacha-pity-preview/);
  assert.equal(existsSync('www/tests/fixtures/free-gacha-pity-preview.html'),false);
  assert.equal(existsSync('www/tests/fixtures/free-gacha-pity-preview.mjs'),false);
});

test('the isolated controls show the ceiling, a natural SSR reset, and a manual reset',()=>{
  const html=readFileSync('tests/fixtures/free-gacha-pity-preview.html','utf8');
  const script=html.match(/<script type="module">([\s\S]+)<\/script>/)[1].replace(/^import .*$/m,'');
  const button=dataset=>({dataset, addEventListener(_event,fn){this.click=fn;}});
  const single=button({count:'1'}), ten=button({count:'10'}), natural=button({}), reset=button({});
  const elements={streak:{},remaining:{},result:{},reset};
  const document={getElementById:id=>elements[id],querySelectorAll:()=>[single,ten],querySelector:()=>natural};
  runInNewContext(script,{document,createPityPreview,PREVIEW_SOURCE,PREVIEW_LIMIT});
  assert.match(elements.remaining.textContent,/100 回/);
  for(let i=0;i<10;i++)ten.click();
  assert.match(elements.result.textContent,/10枚目 SSR（天井）/);
  assert.equal(elements.streak.value,0);
  single.click();assert.equal(elements.streak.value,1);
  natural.click();assert.match(elements.result.textContent,/SSR/);assert.equal(elements.streak.value,0);
  single.click();reset.click();assert.equal(elements.streak.value,0);
});
