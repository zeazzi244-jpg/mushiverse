import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

function load(name) {
  const window = {addEventListener() {}};
  const document = {
    currentScript: {src: 'capacitor://localhost/js/' + name},
    addEventListener() {}
  };
  runInNewContext(readFileSync('www/js/' + name, 'utf8'), {window, document, URL});
  return window;
}
function storage() {
  const map = new Map();
  return {getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value)};
}

test('collection combines favorites and normalized search without sorting the underlying catalogue', () => {
  const tools = load('collection-tools.js').mushiverseCollectionTools;
  const cards = [
    {name:'紫晶ノクティア', rarity:'N', number:2, count:1, favorite:true},
    {name:'蒼雨ルミオン', rarity:'SSR', number:8, count:0, favorite:true},
    {name:'氷輪マルヴィア', rarity:'N', number:9, count:4, favorite:false}
  ];
  const select = (query,filter,sort) => Array.from(tools.select(cards,{query,filter,sort}), item => item.number);
  assert.deepEqual(select('Ｎｏ．００２','favorite','number'),[2]);
  assert.deepEqual(select('のくてぃあ','all','number'),[2]);
  assert.deepEqual(select('', 'all', 'rarity'),[8,2,9]);
  assert.deepEqual(select('', 'owned', 'copies'),[9,2]);
  assert.deepEqual(cards.map(item=>item.number),[2,8,9]);
  const device=storage();
  assert.equal(tools.toggleFavorite(device,'guest',cards[0].name),true);
  assert.equal(tools.readFavorites(device,'user:other').size,0);
  assert.equal(tools.toggleFavorite(device,'guest',cards[0].name),false);
});

test('winter reward is date-bound, idempotent and isolated from the wallet', () => {
  const event = load('winter-field-event.js').mushiverseWinterEvent;
  const device=storage(), key='season:user:someone';
  const from=Date.parse('2026-12-18T00:00:00+09:00');
  const to=Date.parse('2026-12-27T00:00:00+09:00');
  device.setItem('wallet','{"coins":100,"cards":["old"]}');
  assert.equal(event.isOpen(from-1),false);
  assert.equal(event.record(device,key,'cedar',from-1).size,0);
  assert.equal(event.record(device,key,'cedar',from).size,1);
  assert.equal(event.record(device,key,'cedar',from+1).size,1);
  assert.equal(event.record(device,key,'unknown',from+1).size,1);
  event.record(device,key,'frost',to-1);
  assert.equal(event.record(device,key,'bells',to-1).size,3);
  assert.equal(event.record(device,'other','cedar',to).size,0);
  assert.equal(event.progress(device,key).size,3);
  assert.equal(device.getItem('wallet'),'{"coins":100,"cards":["old"]}');
  assert.equal(readFileSync('www/assets/cards/seasonal/bellveil-noctis.webp').toString('ascii',8,12),'WEBP');
});
