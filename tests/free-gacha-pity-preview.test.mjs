import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createPityPreview,SR_PREVIEW_LIMIT,SSR_PREVIEW_LIMIT,PREVIEW_SOURCE} from './fixtures/free-gacha-pity-preview.mjs';

const n = count => Array(count).fill('N');
function fixture(){
  const preview=createPityPreview();
  let id=0;
  const draw=(baseTiers,extra={})=>preview.draw({source:PREVIEW_SOURCE,drawId:'draw-'+ ++id,baseTiers,...extra});
  const misses=count=>{for(let i=0;i<count;i++)draw(n(1));};
  return {preview,draw,misses};
}
test('30 non-SR-or-better inputs award an SR, without resetting SSR progress',()=>{
  const {preview,draw,misses}=fixture();
  misses(SR_PREVIEW_LIMIT-1);
  assert.deepEqual(preview.progress(),{srMisses:29,ssrMisses:29,untilSr:1,untilSsr:71});
  assert.deepEqual(draw(['R']).cards,[{baseTier:'R',tier:'SR',ceiling:'SR'}]);
  assert.deepEqual(preview.progress(),{srMisses:0,ssrMisses:30,untilSr:30,untilSsr:70});
});

test('100 never-SSR inputs as ten 10-draws award three SR ceilings and one SSR',()=>{
  const {preview,draw}=fixture();
  const results=Array.from({length:10},()=>draw(n(10))).flatMap(r=>r.cards);
  assert.deepEqual(results.flatMap((c,i)=>c.ceiling?[[i+1,c.ceiling]]:[]),
    [[30,'SR'],[60,'SR'],[90,'SR'],[100,'SSR']]);
  assert.deepEqual(preview.progress(),{srMisses:0,ssrMisses:0,untilSr:30,untilSsr:100});
});

test('the SSR ceiling has priority when both counters expire on card 100',()=>{
  const {preview,draw,misses}=fixture();
  misses(69);
  assert.deepEqual(draw(['SR']).cards,[{baseTier:'SR',tier:'SR',ceiling:null}]);
  misses(29);
  assert.equal(preview.progress().untilSr,1);
  assert.equal(preview.progress().untilSsr,1);
  assert.deepEqual(draw(['N']).cards,[{baseTier:'N',tier:'SSR',ceiling:'SSR'}]);
  assert.equal(preview.progress().ssrMisses,0);
  assert.equal(preview.progress().srMisses,0);
});

test('natural SSR resets both counters, including when the SSR ceiling is due',()=>{
  const {preview,draw,misses}=fixture();
  misses(98);
  assert.deepEqual(draw(['SR']).cards,[{baseTier:'SR',tier:'SR',ceiling:null}]);
  assert.equal(preview.progress().ssrMisses,99);
  assert.deepEqual(draw(['SSR']).cards,[{baseTier:'SSR',tier:'SSR',ceiling:null}]);
  assert.equal(preview.progress().ssrMisses,0);
  assert.equal(preview.progress().srMisses,0);
});

test('threshold crossings and natural SSR within 10-draws use card order',()=>{
  const {preview,draw,misses}=fixture();
  misses(97);
  const result=draw([...n(6),'SSR',...n(3)]);
  assert.equal(result.cards.filter(c=>c.ceiling).length,1);
  assert.equal(result.cards[2].ceiling,'SSR');
  assert.deepEqual(result.cards[6],{baseTier:'SSR',tier:'SSR',ceiling:null});
  assert.equal(preview.progress().ssrMisses,3);
});

test('replay cannot advance or reset either counter again',()=>{
  const {preview,draw,misses}=fixture();
  misses(99);
  const first=draw(['N'],{drawId:'retry'});
  draw(n(10));
  const replay=draw(['N'],{drawId:'retry'});
  assert.equal(first.replayed,false);
  assert.equal(replay.replayed,true);
  assert.deepEqual(first.cards,replay.cards);
  assert.throws(()=>draw(['R'],{drawId:'retry'}),/different input/);
  assert.equal(preview.progress().srMisses,10);
  assert.equal(preview.progress().ssrMisses,10);
});

test('paid, LR and sparse inputs are rejected before any count changes',()=>{
  const {preview,draw}=fixture();
  for(const source of ['paid','wallet','production',null])assert.throws(()=>draw(['N'],{source}),/Only free preview/);
  for(const values of [['LR'],['N','N'],Array(10),[null]])assert.throws(()=>draw(values));
  assert.throws(()=>draw(['N'],{drawId:'with whitespace'}));
  assert.equal(preview.progress().srMisses,0);
  assert.equal(preview.progress().ssrMisses,0);
});

test('the two isolated progress controls work, and the demo is not shipped',()=>{
  const html=readFileSync('tests/fixtures/free-gacha-pity-preview.html','utf8');
  assert.match(html,/実際の抽選、カード付与、コイン消費はありません/);
  assert.match(html,/role="status"/);
  assert.doesNotMatch(readFileSync('www/index.html','utf8'),/free-gacha-pity-preview/);
  assert.equal(existsSync('www/tests/fixtures/free-gacha-pity-preview.html'),false);
  assert.equal(existsSync('www/tests/fixtures/free-gacha-pity-preview.mjs'),false);
  const script=html.match(/<script type="module">([\s\S]+)<\/script>/)[1].replace(/^import .*$/m,'');
  const button=dataset=>({dataset, addEventListener(_event,fn){this.click=fn;}});
  const ten=button({count:'10'}), naturalSr=button({natural:'SR'}), naturalSsr=button({natural:'SSR'}), reset=button({});
  const elements={'sr-streak':{},'ssr-streak':{},'sr-remaining':{},'ssr-remaining':{},result:{},reset};
  const document={getElementById:id=>elements[id],querySelectorAll:s=>s==='[data-count]'?[ten]:[naturalSr,naturalSsr]};
  runInNewContext(script,{document,createPityPreview,PREVIEW_SOURCE,SR_PREVIEW_LIMIT,SSR_PREVIEW_LIMIT});
  ten.click();ten.click();ten.click();assert.match(elements.result.textContent,/10枚目 SR（天井）/);
  assert.equal(elements['sr-streak'].value,0);
  assert.equal(elements['ssr-streak'].value,30);
  for(let i=0;i<7;i++)ten.click();
  assert.match(elements.result.textContent,/10枚目 SSR（天井）/);
  ten.click();naturalSr.click();assert.equal(elements['sr-streak'].value,0);
  assert.equal(elements['ssr-streak'].value,11);
  naturalSsr.click();assert.equal(elements['ssr-streak'].value,0);
  ten.click();reset.click();assert.equal(elements['sr-streak'].value,0);
  assert.equal(elements['ssr-streak'].value,0);
});

test('restart at draw 99 preserves both ceilings and replay protection across a failed save',()=>{
  let saved=null, fail=false;
  const store={getItem:()=>saved,setItem:(_,value)=>{if(fail)throw Error('quota');saved=value;}};
  let game=createPityPreview(store);
  const draw=(drawId,baseTiers)=>game.draw({source:PREVIEW_SOURCE,drawId,baseTiers});
  for(let i=0;i<9;i++)draw('ten-'+i,n(10));
  for(let i=0;i<9;i++)draw('one-'+i,n(1));
  game=createPityPreview(store);
  assert.equal(game.drawCount(),18);
  assert.equal(game.progress().untilSsr,1);
  fail=true;
  assert.throws(()=>draw('last',['N']),/quota/);
  assert.equal(game.progress().untilSsr,1);
  fail=false;
  assert.equal(draw('last',['N']).cards[0].ceiling,'SSR');
  game=createPityPreview(store);
  assert.equal(draw('last',['N']).replayed,true);
  assert.equal(game.progress().untilSsr,100);
});
