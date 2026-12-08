import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync('index.html','utf8');
test('first steps include the card path and its accessible bonus hint',()=>{
  assert.match(html, /<p id="mvFirstGachaHint">[^<]+<\/p>[\s\S]*?<button type="button" id="mvFirstGacha"[^>]*aria-describedby="mvFirstGachaHint"/);
  assert.match(html, /<section id="gacha"[^>]*>[\s\S]*?class="mvSectionIntro"[^>]*>[\s\S]*?<h1>/);
  assert.match(html, /\$\('mvFirstSteps'\)\.hidden=Boolean\(window\.user\?\.id\)/);
});

test('guest card shortcut only opens the existing tab and focuses its heading',()=>{
  const start=html.indexOf(" $('mvFirstGacha').onclick=");
  const handler=html.slice(start,html.indexOf(' const editor=',start));
  assert.ok(start>=0);
  for(const opens of [true,false]){
    const button={},body={dataset:{screen:'profile'}};
    let clicks=0, focuses=0;
    const heading={focus({preventScroll}){assert.equal(preventScroll,true); focuses++}};
    const $=id=>id==='mvFirstGacha'?button:{querySelector(selector){assert.equal(selector,'.mvSectionIntro h1');return heading}};
    const document={body,querySelector(selector){
      assert.equal(selector,'nav [data-tab="gacha"]');
      return {click(){clicks++;if(opens)body.dataset.screen='gacha'}};
    }};
    runInNewContext(handler,{document,$});
    button.onclick();
    assert.equal(clicks,1);
    assert.equal(focuses,Number(opens));
    assert.equal(heading.tabIndex,opens?-1:undefined);
  }
});

test('the button and bonus hint are localized in all eight available languages',()=>{
  const start=html.indexOf("    const gachaButton=$('mvFirstGacha')");
  const translation=html.slice(start,html.indexOf("    firstSteps.setAttribute",start));
  assert.ok(start>=0);
  const labels=['カードを集める','Collect cards','카드 모으기','收集卡牌','收集卡牌','Coleccionar cartas','Collectionner des cartes','Karten sammeln'];
  const messages=new Set();
  for(const [index,label] of labels.entries()){
    const nodes={mvFirstGacha:{},mvFirstGachaHint:{}};
    runInNewContext(translation,{index,$:id=>nodes[id]});
    assert.equal(nodes.mvFirstGacha.textContent,label);
    assert.ok(nodes.mvFirstGachaHint.textContent.length>12);
    messages.add(nodes.mvFirstGachaHint.textContent);
  }
  assert.equal(messages.size,8);
});
