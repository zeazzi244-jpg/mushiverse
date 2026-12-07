import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source = readFileSync('www/js/world-observations.js', 'utf8');
const html = readFileSync('www/index.html', 'utf8');

test('world counts omit blocked and hidden records and never infer an unpublished location', () => {
  const window = {};
  runInNewContext(source, {window});
  const world = window.mushiverseWorldObservations;
  const rows = [
    {id: 1, user_id: 'a', country_code: ' es ', region: 'ignored'},
    {id: 2, user_id: 'b', country_code: 'JP'},
    {id: 3, user_id: 'b', prefecture: '北海道'},
    {id: 4, user_id: 'blocked', country_code: 'ES'},
    {id: 5, user_id: 'c', country_code: 'ES'},
    {id: 6, user_id: 'a', region: 'local draft'},
    {id: 7, user_id: 'a', country_code: '__proto__'}
  ];
  const counts = world.summarize(rows, new Set(['5']), new Set(['blocked']), prefecture => prefecture === '北海道');
  assert.deepEqual(Array.from(counts, ([code, count]) => [code, count]), [['ES', 1], ['JP', 2]]);
  assert.equal(world.localized('es').region('JP'), 'Japón');
  assert.equal(world.localized('ko').region('JP'), '일본');
});

test('the world preview lazily builds one map and never sends individual records to its markers', () => {
  const start = html.indexOf('const COUNTRY_CENTERS_V28=');
  const setup = html.slice(start, html.indexOf('function globalCompatV28(', start));
  const render = html.slice(html.indexOf('function renderWorldPreview('), html.indexOf('function renderCreatorGateV31('));
  const node = () => ({
    children: [], classList: {toggle() {}}, setAttribute() {},
    append(...values) { this.children.push(...values); },
    replaceChildren(...values) { this.children = values; }
  });
  const panel = node();
  const body = {dataset: {screen: 'home'}, classList: {contains: () => false}};
  const labels = [];
  let mapCount = 0, tileCount = 0;
  const L = {
    map() { mapCount++; return {setView() { return this; }, remove() {}, invalidateSize() {}}; },
    tileLayer() { tileCount++; return {addTo() {}}; },
    circleMarker() { return {bindPopup(label) { labels.push(label.textContent); return this; }, addTo() {}}; }
  };
  const window = {L};
  const context = {window, L, document: {body, createElement: node}, $: () => panel,
    hiddenPosts: new Set(['2']), blockedUsers: new Set(), prefCoords: {},
    records: [{id: 1, user_id: 'a', country_code: 'JP', insect_name: 'Private detail'}, {id: 2, country_code: 'JP'}],
    globalPreferredLanguage: () => 'es', gsiStandardTiles: 'fixture-tiles', gsiMapAttribution: 'fixture'
  };
  runInNewContext(source + setup + render + '\nrenderWorldPreview()', context);
  assert.equal(tileCount, 0);
  body.dataset.screen = 'map';
  runInNewContext('renderWorldPreview();renderWorldPreview()', context);
  assert.equal(tileCount, 1);
  assert.equal(mapCount, 1);
  assert.deepEqual(labels, ['Japón · 1']);
});

test('region rankings share ranks on ties and use the selected language', () => {
  const window = {};
  runInNewContext(source, {window});
  const world = window.mushiverseWorldObservations;
  for (const lang of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']) {
    const copy = world.localized(lang);
    assert.equal(copy.lang, lang);
    assert.ok(copy.rankingTitle);
    const counts = new Map([['JP',2],['ES',1],['DE',2]]);
    const rows = world.rankedRegions(counts,copy);
    assert.deepEqual(Array.from(rows, r => r.rank), [1,1,3]);
    assert.equal(rows[2].code, 'ES');
    assert.equal(rows[2].name, copy.region('ES'));
    assert.equal(counts.get('JP'), 2);
  }
});
