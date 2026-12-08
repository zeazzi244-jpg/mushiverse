import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const originals = readFileSync('www/js/gacha-original-cards.js', 'utf8');
const lore = readFileSync('www/js/original-card-lore.js', 'utf8');

function fixture() {
  const window = {};
  const document = {
    currentScript: {src:'capacitor://localhost/js/gacha-original-cards.js'},
    createElement(tag) {return {tag,children:[],append(...children){this.children.push(...children)}}}
  };
  const context = {window, document, URL};
  runInNewContext(originals,context);
  runInNewContext(lore,context);
  return window;
}

test('all 200 bundled originals have complete English lore and eight localized habitat labels',()=>{
  const api=fixture();
  assert.equal(api.mushiverseOriginalCards.length,200);
  const seen=new Set();
  for(const card of api.mushiverseOriginalCards){
    seen.add(card.habitat);
    const ja=api.mushiverseOriginalLore.create(card.name,'ja');
    assert.equal(ja.lang,'ja');
    assert.equal(ja.children.length,2);
    const rows=ja.children[1].children;
    assert.equal(rows[1].textContent,card.habitat);
    assert.equal(rows[3].textContent+(rows[5]?.textContent??''),card.description);
    assert.equal(rows.length,card.rarity==='SR'?4:6);
    for(const locale of ['en','ko','zh-Hans','zh-Hant','es','fr','de']){
      const translated=api.mushiverseOriginalLore.create(card.name,locale);
      const pairs=translated.children[1].children;
      assert.equal(translated.lang,locale);
      assert.equal(pairs[1].lang,locale,card.habitat);
      assert.ok(pairs[1].textContent);
      if(locale==='en'){
        assert.equal(translated.children.length,2);
        assert.equal(pairs.length,rows.length);
        for(const index of [3,...(pairs.length===6?[5]:[])]){
          assert.equal(pairs[index].lang,'en');
          assert.match(pairs[index].textContent, /^[A-Z][^\p{Script=Han}]+\.$/u);
        }
        continue;
      }
      assert.equal(pairs[3].lang,'ja');
      if(pairs[5])assert.equal(pairs[5].lang,'ja');
      assert.equal(pairs[3].textContent+(pairs[5]?.textContent??''),card.description);
      assert.equal(translated.children[2].tag,'small');
    }
  }
  assert.equal(seen.size,18);
  assert.equal(api.mushiverseOriginalLore.create('未収録の名前','ja'),null);
});

test('unrecognized source text stays literal and is not passed off as another locale',()=>{
  const api=fixture();
  api.mushiverseOriginalCard=()=>({id:'mv-original-fixture',habitat:'新しい架空地名',
    description:'<em>原文の形を変えない</em>'});
  const panel=api.mushiverseOriginalLore.create('fixture','unsupported');
  assert.equal(panel.lang,'en');
  const rows=panel.children[1].children;
  assert.equal(rows.length,4);
  assert.equal(rows[1].lang,'ja');
  assert.equal(rows[1].textContent,'新しい架空地名');
  assert.equal(rows[3].textContent,'<em>原文の形を変えない</em>');
  assert.equal(rows[3].innerHTML,undefined);
});
