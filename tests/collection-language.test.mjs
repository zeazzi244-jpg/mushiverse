import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const html = readFileSync('www/index.html', 'utf8');
const moduleSource = readFileSync('www/js/collection-language.js', 'utf8');
const collectionScript = html.match(/<script id="mv90-collection-script">([\s\S]*?)<\/script>/)[1];
const paginationScript = html.slice(
  html.indexOf('window.mushiverseCataloguePage='),
  html.indexOf("(()=>{'use strict';\nconst PREFIX='mushiverse-v77-game:'")
);

test('changing the collection language updates real controls while keeping search and filters', () => {
  let locale = 'ko';
  const events = new Map();
  const section = {hidden: true};
  const tabs = {setAttribute(key, value) { this[key] = value; }};
  const controls = {};
  const select = (...values) => ({
    value: values[0], options: values.map(value => ({value})), addEventListener() {}
  });
  const tab = () => ({parentElement: tabs, classList: {toggle() {}}, addEventListener() {}, setAttribute(key, value) { this[key] = value; }});
  const elements = {
    mv90WildTab: tab(), mv90GachaTab: tab(), mv90Wild: {hidden: false}, mv90Gacha: section,
    mv90Search: {value: '002', closest: () => controls, addEventListener() {}},
    mv90Sort: select('rarity', 'number', 'copies', 'copiesAsc'),
    mv90Filter: select('owned', 'all', 'missing', 'favorite'),
    mv90Page: select('2'), mv90CardNotice: {}
  };
  const labels = new Map();
  const window = {addEventListener() {}};
  const document = {
    readyState: 'complete',
    getElementById: id => elements[id],
    querySelector(selector) {
      if (!labels.has(selector)) labels.set(selector, {});
      return labels.get(selector);
    },
    addEventListener: (name, listener) => events.set(name, listener)
  };
  runInNewContext(moduleSource + collectionScript, {document, window, globalPreferredLanguage: () => locale});

  assert.equal(tabs['aria-label'], '도감 종류');
  assert.equal(elements.mv90Wild.hidden, true);
  assert.equal(elements.mv90Gacha.hidden, false);
  assert.equal(elements.mv90WildTab['aria-selected'], 'false');
  assert.equal(elements.mv90GachaTab['aria-selected'], 'true');
  assert.equal(controls.lang, 'ko');
  assert.equal(elements.mv90Sort.options[0].textContent, '희귀도');
  assert.equal(elements.mv90Sort.options[2].textContent, '보유 수량 많은 순');
  assert.equal(elements.mv90Sort.options[3].textContent, '보유 수량 적은 순');
  for (const [language, title] of [['zh-Hans', '搜索卡片'], ['zh-Hant', '搜尋卡片'],
    ['es', 'Buscar cartas'], ['en', 'Search cards'], ['ja', 'カード検索'], ['fr', 'Rechercher des cartes'],
    ['de', 'Karten suchen'], ['it', 'Search cards']]) {
    locale = language;
    events.get('mushiverse:language-changed')();
    assert.equal(labels.get('label[for="mv90Search"]').textContent, title);
    assert.equal(controls.lang, language === 'it' ? 'en' : language);
    assert.equal(elements.mv90Search.value, '002');
    assert.equal(elements.mv90Sort.value, 'rarity');
    assert.equal(elements.mv90Filter.value, 'owned');
    assert.equal(elements.mv90Page.value, '2');
  }
});

test('pagination retains the current range and updates empty copy when locale changes', () => {
  const window = {};
  runInNewContext(moduleSource + paginationScript, {window, document: {createElement: () => ({})}});
  const {forLocale} = window.mushiverseCollectionLanguage;
  const select = {value: '1', dataset: {}, replaceChildren(...children) { this.options = children; }};
  const page = (total, locale) => window.mushiverseCataloguePage(select, total, forLocale(locale));
  assert.equal(page(50, 'ja').start, 24);
  assert.equal(page(50, 'es').start, 24);
  assert.equal(select.options[1].textContent, '25–48 / 50');
  assert.equal(page(0, 'es').start, 0);
  assert.equal(select.options[0].textContent, 'Resultados: 0');
  page(0, 'fr');
  assert.equal(select.options[0].textContent, 'Résultats: 0');
  page(0, 'de');
  assert.equal(select.options[0].textContent, 'Ergebnisse: 0');
  page(0, 'zh-Hans');
  assert.equal(select.options[0].textContent, '结果: 0');
});

test('catalogue copy sorting is accurate, stable and does not mutate ownership',()=>{
 const window={};runInNewContext(readFileSync('www/js/collection-tools.js','utf8'),{window});
 const cards=[{name:'甲',rarity:'R',number:1,count:3},{name:'乙',rarity:'N',number:2,count:50},{name:'丙',rarity:'SSR',number:3,count:1},{name:'丁',rarity:'SR',number:4,count:0}];
 const before=JSON.stringify(cards);const select=window.mushiverseCollectionTools.select;
 assert.deepEqual(Array.from(select(cards,{filter:'all',sort:'copies'}),c=>c.number),[2,1,3,4]);
 assert.deepEqual(Array.from(select(cards,{filter:'owned',sort:'copiesAsc'}),c=>c.number),[3,1,2]);
 assert.equal(JSON.stringify(cards),before);
 assert.match(html,/<option value="copiesAsc">枚数が少ない順<\/option>/);
});
