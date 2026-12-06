import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

function openScreen() {
  const element = tag => ({
    tag, children: [], dataset: {},
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    contains() { return false; },
    setAttribute() {},
    addEventListener() {}
  });
  const mount = element('section');
  const localStorage = {getItem: () => '["cedar","frost","bells"]'};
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
    event: window.mushiverseWinterEvent,
    render(at, language) {
      now = Date.parse(at);
      locale = language;
      callbacks.get('mushiverse:language-changed')();
      return mount.children[1].children[0];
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
