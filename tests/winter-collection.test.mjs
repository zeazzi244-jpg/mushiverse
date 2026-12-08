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

test('catalogue numbers match the exact card with or without No. and zero padding', () => {
  const tools = load('collection-tools.js').mushiverseCollectionTools;
  const cards = [
    {name: '紫晶ノクティア', rarity: 'N', number: 2, count: 1},
    {name: '蒼雨ルミオン', rarity: 'SSR', number: 20, count: 0},
    {name: '氷輪マルヴィア', rarity: 'N', number: 102, count: 1}
  ];
  const select = (query, filter = 'all') =>
    Array.from(tools.select(cards, {query, filter, sort: 'number'}), card => card.number);
  for (const query of ['2', '002', 'No.2', 'Ｎｏ．００２', '２０']) {
    assert.deepEqual(select(query), [query === '２０' ? 20 : 2]);
  }
  assert.deepEqual(select('ｎｏ． ２０'), [20]);
  assert.deepEqual(select('#20'), [20]);
  assert.deepEqual(select('２０番'), [20]);
  assert.deepEqual(select('図鑑番号 ００２'), [2]);
  assert.deepEqual(select('２０番', 'owned'), []);
  assert.deepEqual(select('2 0番'), []);
  for (const query of ['2.0', '2 0', '-20', 'No.2-0']) {
    assert.deepEqual(select(query), [], query);
  }
  assert.deepEqual(select('No.20', 'owned'), []);
  assert.deepEqual(select('No.0'), []);
  assert.deepEqual(select('No.', 'owned'), [2, 102]);
});

test('rarity searches match a single tier and retain the ownership filter', () => {
  const tools = load('collection-tools.js').mushiverseCollectionTools;
  const cards = ['N', 'R', 'SR', 'SSR', 'LR'].map((rarity, index) =>
    ({name: 'カード ' + index, rarity, number: index + 1, count: index === 2 ? 0 : 1}));
  const search = (query, filter = 'all') =>
    Array.from(tools.select(cards, {query, filter, sort: 'number'}), card => card.rarity);
  assert.deepEqual(search('Ｒ'), ['R']);
  assert.deepEqual(search('sr'), ['SR']);
  assert.deepEqual(search('sr', 'owned'), []);
  assert.deepEqual(search('ssr'), ['SSR']);
  assert.deepEqual(search('lr'), ['LR']);
  assert.deepEqual(search('カード'), ['N', 'R', 'SR', 'SSR', 'LR']);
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

function winterScreen({earned = false, failWrites = false} = {}) {
  const start = Date.parse('2026-12-18T00:00:00+09:00');
  const end = Date.parse('2026-12-27T00:00:00+09:00');
  let now = start - 10;
  let locale = 'ja';
  let timerId = 0;
  const timers = new Map();
  const listeners = new Map();

  function element(tag) {
    return {
      tag, dataset: {}, children: [],
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      contains(node) { return this.children.some(child => child === node || child.contains(node)); },
      querySelectorAll() { return this.children.flatMap(child =>
        child.tag === 'button' && !child.disabled ? [child] : child.querySelectorAll()); },
      focus() { document.activeElement = this; },
      setAttribute() {},
      addEventListener(name, callback) { this[name] = callback; }
    };
  }

  const mount = element('section');
  const gachaHeading = element('h1');
  const gacha = element('div');
  let shortcut;
  const body = {dataset:{screen:'gacha'}};
  gacha.before = node => { assert.equal(shortcut,undefined); shortcut=node; };
  const siblings = [];
  mount.parentElement = {insertBefore(node) { node.parentElement = this; siblings.push(node); }};
  const window = {
    addEventListener() {},
    setTimeout(callback, delay) {
      timers.set(++timerId, {at: now + delay, callback});
      return timerId;
    },
    clearTimeout(id) { timers.delete(id); }
  };
  const document = {
    currentScript: {src: 'capacitor://localhost/js/winter-field-event.js'},
    getElementById: id => ({mvWinterFieldEvent:mount,mv86GachaMount:gacha}[id]),
    body,
    querySelector(selector) {
      if (selector==='#gacha .mvSectionIntro h1') return gachaHeading;
      if (selector==='nav [data-tab="profile"]') return {click(){body.dataset.screen='profile';}};
    },
    createElement: element,
    addEventListener(name, callback) { listeners.set(name, callback); }
  };
  const localStorage = storage();
  if (earned) localStorage.setItem('mushiverse-winter-field-2026:guest', '["cedar","frost","bells"]');
  if (failWrites) localStorage.setItem = () => { throw new Error('Storage unavailable'); };
  runInNewContext(readFileSync('www/js/winter-field-event.js', 'utf8'), {
    window, document, URL, localStorage, globalPreferredLanguage: () => locale, Date: {now: () => now, parse: Date.parse}
  });

  function fireBoundary(expectedTime) {
    assert.equal(timers.size, 1);
    const [[id, timer]] = timers;
    assert.equal(timer.at, expectedTime);
    timers.delete(id);
    now = timer.at;
    timer.callback();
  }

  return {
    start, end, mount, siblings, fireBoundary, focused: () => document.activeElement,
    shortcut: () => shortcut, body, gachaHeading, localStorage,
    setLocale(value) { locale = value; listeners.get('mushiverse:language-changed')(); },
    redraw: name => listeners.get(name)(),
    hasClues: () => mount.children.some(node => node.className === 'mvWinterActions'),
    hasReward: () => mount.children.some(node => node.tag === 'img'),
    timerCount: () => timers.size
  };
}

test('an open winter screen switches from preview to clues and closes at the JST boundaries', () => {
  const screen = winterScreen();
  screen.redraw('DOMContentLoaded');
  screen.redraw('visibilitychange');
  assert.equal(screen.mount.hidden, false);
  assert.equal(screen.hasClues(), false);
  screen.fireBoundary(screen.start);
  assert.equal(screen.hasClues(), true);
  screen.fireBoundary(screen.end);
  assert.equal(screen.mount.hidden, true);
  assert.equal(screen.timerCount(), 0);
});

test('a recorded winter card stays visible at the closing boundary', () => {
  const screen = winterScreen({earned: true});
  screen.redraw('DOMContentLoaded');
  screen.fireBoundary(screen.start);
  screen.fireBoundary(screen.end);
  assert.equal(screen.mount.hidden, false);
  assert.equal(screen.hasReward(), true);
  assert.equal(screen.hasClues(), false);
  assert.equal(screen.timerCount(), 0);
});

test('winter event switches languages immediately and reports storage errors in that language', () => {
  const screen = winterScreen({failWrites: true});
  screen.redraw('DOMContentLoaded');
  screen.fireBoundary(screen.start);
  screen.setLocale('fr');
  assert.equal(screen.mount.lang, 'fr');
  assert.equal(screen.mount.children[0].textContent, 'Observation de la forêt de Noël');
  screen.setLocale('de');
  assert.equal(screen.mount.lang, 'de');
  const firstClue = screen.mount.children[2].children[0];
  assert.equal(firstClue.textContent, 'Zedernzweig');
  firstClue.click();
  assert.equal(screen.mount.children.at(-1).textContent, 'Der Fortschritt konnte nicht gespeichert werden.');
  assert.equal(firstClue.disabled, false);
});

test('discovery milestones follow unique catalogue progress through completion', () => {
  const {nextMilestone} = load('collection-tools.js').mushiverseCollectionTools;
  for (const [owned, next] of [[0,10],[9,10],[10,25],[25,50],[50,100],[100,200],[200,300],[300,400],[399,400],[400,null]]) {
    assert.equal(nextMilestone(owned,400), next);
  }
  assert.equal(nextMilestone(0,0), null);
  assert.equal(nextMilestone(10,12), 12);
  assert.equal(nextMilestone(400,401), 401);
});

test('winter clues retain focus on language change and move to status on completion', () => {
  const screen = winterScreen();
  screen.redraw('DOMContentLoaded');
  screen.fireBoundary(screen.start);
  const buttons = () => screen.mount.querySelectorAll('button:not(:disabled)');
  buttons()[2].focus();
  screen.setLocale('ko');
  assert.equal(screen.focused(), buttons()[2]);
  assert.equal(screen.focused().dataset.marker, 'bells');
  screen.focused().click();
  assert.equal(screen.focused().dataset.marker, 'cedar');
  screen.focused().click();
  assert.equal(screen.focused().dataset.marker, 'frost');
  screen.focused().click();
  assert.equal(screen.focused(), screen.mount.children.at(-1));
  assert.equal(screen.hasReward(), true);
});

test('earned winter reward status retains focus after language changes and event close', () => {
  const screen = winterScreen({earned: true});
  screen.redraw('DOMContentLoaded');
  screen.fireBoundary(screen.start);
  screen.mount.children.at(-1).focus();
  screen.setLocale('fr');
  assert.equal(screen.focused(),screen.mount.children.at(-1));
  assert.match(screen.focused().textContent,/Carte limitée enregistrée/);
  screen.fireBoundary(screen.end);
  assert.equal(screen.focused(),screen.mount.children.at(-1));
  assert.equal(screen.focused().tabIndex,-1);
});

test('when the event closes while a clue has focus, the calendar becomes the focus target', () => {
  const screen = winterScreen();
  screen.redraw('DOMContentLoaded');
  screen.fireBoundary(screen.start);
  screen.mount.querySelectorAll('button:not(:disabled)')[0].focus();
  screen.fireBoundary(screen.end);
  assert.equal(screen.mount.hidden,true);
  assert.equal(screen.focused(),screen.siblings[0].children[0]);
  assert.equal(screen.focused().tag,'summary');
  assert.equal(screen.hasReward(),false);
});

test('gacha links to the existing winter event without recording anything, updates with language and closes at the time limit',()=>{
  const screen=winterScreen();
  screen.redraw('DOMContentLoaded');
  const shortcut=screen.shortcut();
  assert.equal(shortcut.hidden,false);
  assert.match(shortcut.textContent,/開始まであと1日/);
  shortcut.click();
  assert.equal(screen.body.dataset.screen,'profile');
  assert.equal(screen.focused(),screen.mount.children[0]);
  assert.match(screen.mount.children[0].textContent,/聖夜の森/);
  assert.equal(screen.hasClues(),false);
  assert.equal(screen.localStorage.getItem('mushiverse-winter-field-2026:guest'),null);

  screen.fireBoundary(screen.start);
  assert.match(shortcut.textContent,/開催中/);
  assert.equal(screen.hasClues(),true);
  screen.setLocale('fr');
  assert.equal(screen.shortcut(),shortcut);
  assert.equal(shortcut.lang,'fr');
  assert.match(shortcut.textContent,/En cours/);
  screen.body.dataset.screen='gacha';
  shortcut.focus();
  screen.fireBoundary(screen.end);
  assert.equal(shortcut.hidden,true);
  assert.equal(screen.focused(),screen.gachaHeading);
  shortcut.click();
  assert.equal(screen.body.dataset.screen,'gacha');
  assert.equal(screen.localStorage.getItem('mushiverse-winter-field-2026:guest'),null);
});
