import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

test('the fullscreen gacha restores scroll and resumes localization after page cache', () => {
  const elements = new Map();
  const events = new Map();
  const classes = new Set();
  let focused;
  let observeLanguage;
  function element() {
    return {
      addEventListener(name, listener) { this[name] = listener; },
      setAttribute() {},
      focus() { focused = this; },
      isConnected: true
    };
  }
  const machine = {before(node) { elements.set(node.id, node); }, querySelector() {}};
  const effects = element();
  const mute = element();
  const unit = {
    ...element(), dataset: {},
    querySelector(selector) {
      return ({'.mvWoodMachine':machine, '.mvWoodVolumeText':effects, '.mvWoodMuteText':mute})[selector] ?? null;
    },
    prepend(node) { elements.set(node.id, node); },
    classList: {
      contains: name => classes.has(name),
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); }
    }
  };
  elements.set('mv101Machine', unit);
  let selected = 'ja';
  const activeElement = element();
  const document = {
    readyState: 'complete', documentElement: {lang: 'ja'}, activeElement,
    body: {style: {overflow: 'auto'}}, head: {append() {}},
    getElementById: id => elements.get(id), createElement: element,
    addEventListener: (name, listener) => events.set(name, listener), querySelectorAll: () => []
  };
  class MutationObserver {
    constructor(listener) { this.listener = listener; }
    observe() { observeLanguage = this.listener; }
    disconnect() { observeLanguage = undefined; }
  }
  const window = {addEventListener: (name, listener) => events.set(name, listener)};
  runInNewContext(readFileSync('www/js/gacha-immersive-stage.js', 'utf8'), {document, window, MutationObserver, globalPreferredLanguage: () => selected});

  const open = elements.get('mvImmersiveOpen');
  const close = elements.get('mvImmersiveClose');
  assert.match(open.textContent, /大画面/);
  open.click();
  assert.equal(document.body.style.overflow, 'hidden');
  assert.equal(focused, close);
  assert.equal(classes.has('mvImmersive'), true);
  events.get('pagehide')();
  assert.equal(document.body.style.overflow, 'auto');
  assert.equal(focused, activeElement);
  assert.equal(classes.has('mvImmersive'), false);
  assert.equal(observeLanguage, undefined);
  selected = 'en';
  events.get('pageshow')({persisted: true});
  assert.match(open.textContent, /Open full-screen gacha/);
  assert.equal(effects.textContent,'Sound effects');
  assert.equal(mute.textContent,'Mute');
  for (const [language, label] of [['de','Vollbild'],['ko','전체 화면'],['zh-Hans','全屏'],['zh-Hant','全螢幕'],['es','pantalla'],['fr','plein écran']]) {
    selected = language;
    events.get('mushiverse:language-changed')();
    assert.ok(open.textContent.includes(label));
    assert.equal(unit.lang, language);
  }
  assert.equal(effects.textContent,'Effets sonores');
  assert.equal(mute.textContent,'Couper le son');
  selected = 'ja';
  observeLanguage();
  assert.equal(effects.textContent,'効果音');
  assert.equal(mute.textContent,'消音');
  assert.match(open.textContent, /大画面/);
});
