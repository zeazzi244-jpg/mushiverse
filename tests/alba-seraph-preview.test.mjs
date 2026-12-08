import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

test('the offline Alba preview creates only isolated 1/10 fixtures and supports each serial',()=>{
  const buttons=[1,10].map(count=>({dataset:{lrCount:String(count)},addEventListener(_,fn){this.click=fn;}}));
  const serial={value:'1'}, mode={checked:false}, status={}, calls=[];
  let quiet=false;
  const document={querySelectorAll:()=>buttons,getElementById:id=>({
    'lr-fixture-serial':serial,'lr-fixture-reduce':mode,'lr-fixture-status':status
  })[id],body:{classList:{toggle(_,value){quiet=value;}}}};
  const window={mushiverseShowAlbaSeraph:(receipt,owner)=>{calls.push({receipt,owner,quiet});return true;}};
  runInNewContext(readFileSync('tests/fixtures/alba-seraph-reveal-preview.js','utf8'),{window,document});
  for(const edition of [1,2,3])for(const [i,btn] of buttons.entries()){
    serial.value=String(edition);mode.checked=i===1;btn.click();
    const {receipt,owner,quiet:reduced}=calls.at(-1);
    assert.equal(owner,window.user.id);
    assert.equal(reduced,i===1);
    assert.equal(receipt.results.length,i===0?1:10);
    assert.equal(receipt.results.filter(card=>card.rarity==='LR').length,1);
    assert.equal(receipt.results.at(-1).edition,edition);
    assert.equal(receipt.results.at(-1).card_id,101);
  }
  assert.equal(new Set(calls.map(c=>c.receipt.draw_id)).size,6);
  assert.equal(status.textContent,'テスト演出を表示しました。');
  serial.value='4';buttons[0].click();assert.equal(calls.length,6);
});

test('the offline Alba preview cannot contact servers and is absent from the application bundle',()=>{
  const source=readFileSync('tests/fixtures/alba-seraph-reveal-preview.html','utf8');
  assert.match(source,/connect-src 'none'/);
  assert.match(source,/実際の抽選、カード発行、残高変更はありません/);
  assert.match(source,/\.\.\/\.\.\/js\/alba-seraph-reveal\.js/);
  assert.doesNotMatch(readFileSync('www/index.html','utf8'),/alba-seraph-reveal-preview/);
  assert.equal(existsSync('www/tests/fixtures/alba-seraph-reveal-preview.html'),false);
  assert.equal(existsSync('www/tests/fixtures/alba-seraph-reveal-preview.js'),false);
});
