import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const originals = readFileSync('www/js/gacha-original-cards.js', 'utf8');
const heritageFiles=['gacha-classic-cards','gacha-archived-cards']
  .map(path=>readFileSync(`www/js/${path}.js`,'utf8'));
const lore = readFileSync('www/js/original-card-lore.js', 'utf8');

function fixture() {
  const window = {};
  const document = {
    currentScript: {src:'capacitor://localhost/js/gacha-original-cards.js'},
    createElement(tag) {return {tag,children:[],append(...children){this.children.push(...children)}}}
  };
  const context = {window, document, URL};
  runInNewContext(originals,context);
  for(const script of heritageFiles) runInNewContext(script,context);
  runInNewContext(lore,context);
  return window;
}

test('all all 200 bundled originals have complete lore in eight languages',()=>{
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
      assert.equal(translated.children.length,2);
      assert.equal(pairs.length,rows.length);
      for(const index of [3,...(pairs.length===6?[5]:[])]){
        assert.equal(pairs[index].lang,locale);
        assert.notEqual(pairs[index].textContent,rows[index].textContent);
        const script=locale==='ko'?/\p{Script=Hangul}/u:
          locale.startsWith('zh')?/\p{Script=Han}/u:/\p{Script=Latin}/u;
        assert.match(pairs[index].textContent,script);
        assert.doesNotMatch(pairs[index].textContent,/[\p{Script=Hiragana}\p{Script=Katakana}]/u);
      }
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

test('traditionally and simply written Chinese remain distinct, and partial lore keeps accurate language tags',()=>{
  const api=fixture();
  const card=api.mushiverseOriginalCards[0];
  const get=(locale,index)=>api.mushiverseOriginalLore.create(card.name,locale).children[1].children[index].textContent;
  assert.match(get('zh-Hans',3),/甲壳/);
  assert.match(get('zh-Hant',3),/甲殼/);
  api.mushiverseOriginalCard=()=>({...card,description:'苔の光を翅や甲殻に宿す。まだ翻訳されていない。'});
  const panel=api.mushiverseOriginalLore.create(card.name,'fr');
  const rows=panel.children[1].children;
  assert.equal(rows[3].lang,'fr');
  assert.match(rows[3].textContent,/carapace/);
  assert.equal(rows[5].lang,'ja');
  assert.equal(rows[5].textContent,'まだ翻訳されていない。');
  assert.equal(panel.children[2].tag,'small');
});

test('classic and restored series extend the Museum to 400 distinct cards and eight locales',()=>{
  const api=fixture();
  const all=[...api.mushiverseClassicCards,...api.mushiverseArchivedCards];
  assert.equal(all.length,200);
  assert.equal(new Set([...all,...api.mushiverseOriginalCards].map(card=>card.id)).size,400);
  const snapshot=JSON.stringify(all);
  const habitats=new Set(), features=new Set();
  for(const card of all){
    assert.ok(api.mushiverseHeritageLore(card.id),card.id);
    for(const locale of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
      const panel=api.mushiverseOriginalLore.create(card.name,locale);
      assert.equal(panel?.lang,locale,card.id);
      assert.equal(panel.children.length,2,card.id);
      const facts=panel.children[1].children;
      assert.equal(facts.length,6,card.id);
      for(const i of [1,3,5]){
        assert.equal(facts[i].lang,locale,card.id);
        assert.ok(facts[i].textContent.trim(),card.id);
      }
      if(locale==='ja'){habitats.add(facts[1].textContent);features.add(facts[3].textContent);}
      if(card.legacyName) assert.ok(facts.every(item=>!item.textContent.includes(card.legacyName)),card.id);
    }
  }
  assert.ok(habitats.size>=15);
  assert.ok(features.size>=13);
  assert.equal(JSON.stringify(all),snapshot);
  assert.match(api.mushiverseOriginalLore.create('AI-085','en').children[1].children[5].textContent,/moon/);
  const html=readFileSync('www/index.html','utf8');
  assert.match(html, /<script src="js\/original-card-lore\.js"><\/script>/);
  assert.match(html, /mushiverseOriginalLore\?\.create\(name,lang\)/);
});
