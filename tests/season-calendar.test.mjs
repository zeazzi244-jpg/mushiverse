import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

function openScreen({earned = true} = {}) {
  const element = tag => ({
    tag, children: [], dataset: {},
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    contains() { return false; },
    setAttribute() {},
    addEventListener() {}
  });
  const mount = element('section');
  const siblings = [];
  mount.parentElement = {
    insertBefore(node, next) {
      assert.equal(next, mount.nextSibling);
      node.parentElement = this;
      siblings.push(node);
    }
  };
  const localStorage = {
    getItem: () => earned ? '["cedar","frost","bells"]' : null,
    setItem() { assert.fail('Opening a season preview must not write to storage'); }
  };
  const callbacks = new Map();
  let now = 0;
  let locale = 'ja';
  const window = {addEventListener() {}, setTimeout() {}, clearTimeout() {}};
  const document = {
    getElementById: () => mount, createElement: element,
    currentScript: {src: 'capacitor://localhost/js/winter-field-event.js'},
    addEventListener: (name, callback) => callbacks.set(name, callback)
  };
  runInNewContext(readFileSync('www/js/winter-field-event.js', 'utf8'), {
    window, document, localStorage, URL,
    Date: {parse: Date.parse, now: () => now},
    globalPreferredLanguage: () => locale
  });
  return {
    event: window.mushiverseWinterEvent, mount, siblings,
    render(at, language) {
      now = Date.parse(at);
      locale = language;
      callbacks.get('mushiverse:language-changed')();
      return mount.children[1]?.children[0];
    }
  };
}

test('season calendar renders the playable Japanese dates and the localized phase', () => {
  const screen = openScreen();
  const preview = screen.render('2026-12-17T23:59:59+09:00', 'ja');
  assert.match(preview.textContent, /開催予定/);
  assert.deepEqual(preview.children.filter(child => child.tag === 'time').map(child => child.dateTime),
    ['2026-12-18', '2026-12-26']);
  assert.match(screen.render('2026-12-18T00:00:00+09:00', 'fr').textContent, /En cours/);
  assert.match(screen.render('2026-12-27T00:00:00+09:00', 'de').textContent, /Beendet/);
});

test('season dates can cross a new year without showing an extra playable date', () => {
  const {event} = openScreen();
  const season = {
    starts: Date.parse('2026-12-30T00:00:00+09:00'),
    ends: Date.parse('2027-01-04T00:00:00+09:00'),
    timeZone: 'Asia/Tokyo'
  };
  assert.deepEqual(Array.from(event.calendarRange('en', season), ({day}) => day),
    ['2026-12-30', '2027-01-03']);
  assert.equal(event.calendarPhase(season.starts - 1, season).nextBoundary, season.starts);
  assert.equal(event.calendarPhase(season.ends - 1, season).nextBoundary, season.ends);
  assert.equal(event.calendarPhase(season.ends, season).nextBoundary, null);
});

test('future preview remains available after winter without enabling rewards', () => {
  const screen = openScreen({earned: false});
  screen.render('2026-12-28T00:00:00+09:00', 'ja');
  assert.equal(screen.mount.hidden, true);
  const [panel] = screen.siblings;
  assert.equal(panel.tag, 'details');
  assert.equal(panel.children[0].textContent, '季節イベントカレンダー');
  assert.match(panel.children[1].textContent, /開催日や報酬は未定/);
  assert.deepEqual(panel.children[2].children.map(child => [child.tag, child.dataset.season]),
    [['li','winter'], ['li','year-end'], ['li','spring'], ['li','summer'], ['li','autumn']]);
  assert.match(panel.children[2].children[0].textContent, /終了/);
  assert.equal(screen.event.isOpen(Date.parse('2027-01-01T00:00:00+09:00')), false);
  panel.open = true;
  screen.render('2027-01-01T00:00:00+09:00', 'fr');
  assert.equal(screen.siblings.length, 1);
  assert.equal(panel.open, true);
  assert.equal(panel.lang, 'fr');
  assert.equal(panel.children[2].children[2].textContent, 'Printemps · Bourgeons et fleurs');
});

test('the countdown uses Japan midnight and stops when the event closes', () => {
  const {event} = openScreen();
  const status = (at, lang='ja') => event.seasonStatus(lang, Date.parse(at));
  assert.match(status('2026-12-16T23:59:59+09:00'), /あと2日/);
  assert.match(status('2026-12-17T00:00:00+09:00'), /あと1日/);
  assert.match(status('2026-12-18T00:00:00+09:00','de'), /Läuft/);
  assert.equal(status('2026-12-27T00:00:00+09:00'), '');
});

test('annual programme shows translated concepts, with dates on the confirmed winter row only', () => {
  const screen = openScreen({earned: false});
  for (const [lang, summer] of [
    ['ja','夜に活動する虫の観察'],['en','Nocturnal insects'],['ko','밤에 활동하는 곤충'],
    ['zh-Hans','夜间活动的昆虫'],['zh-Hant','夜間活動的昆蟲'],['es','Insectos nocturnos'],
    ['fr','Insectes nocturnes'],['de','Nachtaktive Insekten']
  ]) {
    screen.render('2027-01-01T00:00:00+09:00', lang);
    const rows = screen.siblings[0].children[2].children;
    assert.deepEqual(rows[0].children.filter(node=>node.tag==='time').map(node=>node.dateTime),
      ['2026-12-18','2026-12-26']);
    assert.ok(rows.find(row=>row.dataset.season==='summer').textContent.includes(summer),lang);
    assert.ok(rows.slice(1).every(row=>row.children.length===0),lang);
    assert.equal(screen.mount.hidden,true);
  }
});

test('planned seasons cannot open the event or record even a real winter marker', () => {
  const {event} = openScreen({earned: false});
  const readOnly={
    getItem:()=>null,
    setItem(){assert.fail('Do not earn rewards outside the confirmed winter window');}
  };
  for(const instant of ['2026-12-31','2027-01-01','2027-04-01','2027-08-01','2027-10-01','2027-12-18']){
    const now=Date.parse(instant+'T09:00:00+09:00');
    assert.equal(event.isOpen(now),false);
    assert.equal(event.record(readOnly,'guest','cedar',now).size,0);
  }
});
