import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const market = readFileSync(new URL('../js/card-market.js', import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function screen({canPreview = true} = {}) {
  const events = new Map();
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.listeners = new Map(); }
    setAttribute() {}
    after() {}
    add(child) { this.append(child); }
    append(...children) { this.children.push(...children); }
    prepend(child) { this.children.unshift(child); }
    replaceChildren(...children) { this.children = children; }
    addEventListener(name, listener) { this.listeners.set(name, listener); }
    fire(name) { return this.listeners.get(name)?.(); }
  }
  const root = new Element('details');
  root.hidden = true;
  const content = new Element('div');
  const summary = new Element('summary');
  root.querySelector = selector => selector === 'summary' ? summary : content;
  const calls = [];
  const pausedAuth = [];
  let pauseAuth = false;
  let kids = false;
  const window = {
    user: {id: 'alice'},
    db: {
      auth: {
        getSession() {
          const result = {data: {session: {user: window.user}}};
          if (!pauseAuth) return Promise.resolve(result);
          return new Promise(resolve => pausedAuth.push(() => resolve(result)));
        }
      },
      async rpc(name, args) {
        calls.push({name, args});
        if (name === 'market_can_preview') return {data: canPreview};
        return {data: {
          allowed: true, enabled: false, watch: [], owned: [], history: [], prices: [], popularity: [], alerts: [],
          listings: [{id: 'listing', title: 'Fictional insect', rarity: 'N', points: 10, own: true}]
        }};
      }
    }
  };
  const document = {
    readyState: 'loading',
    body: {classList: {contains: name => kids && name === 'mv128Kids'}},
    getElementById: id => id === 'mvCardMarket' ? root : null,
    createElement: tag => new Element(tag),
    addEventListener: (name, listener) => events.set(name, listener)
  };
  runInNewContext(market, {window, document, Option: class extends Element {
    constructor() { super('option'); }
  }});
  function toggle(open) {
    root.open = open;
    root.fire('toggle');
  }
  function removeButton(parent = content) {
    if (parent.tag === 'button' && parent.textContent === '取り下げ') return parent;
    for (const child of parent.children) {
      const found = removeButton(child);
      if (found) return found;
    }
  }
  return {root, calls, toggle, removeButton, pausedAuth, start: () => events.get('DOMContentLoaded')(),
    pause: value => { pauseAuth = value; }, kids: () => { kids = true; }};
}

test('closing and reopening a market view discards an action that was waiting for auth', async () => {
  const app = screen();
  await app.start();
  app.toggle(true);
  await settle();
  app.pause(true);
  const pending = app.removeButton().fire('click');
  assert.equal(app.pausedAuth.length, 1);
  app.toggle(false);
  app.pause(false);
  app.toggle(true);
  await settle();
  app.pausedAuth[0]();
  await pending;
  assert.deepEqual(app.calls.map(call => call.name), ['market_can_preview', 'market_snapshot', 'market_snapshot']);

  await app.removeButton().fire('click');
  assert.deepEqual(app.calls.map(call => call.name), ['market_can_preview', 'market_snapshot', 'market_snapshot', 'market_write', 'market_snapshot']);
  assert.equal(app.calls[3].args.p_action, 'cancel');
});

test('market views and stale transaction buttons do not call the server in kids mode', async () => {
  const app = screen();
  await app.start();
  app.toggle(true);
  await settle();
  const stale = app.removeButton();
  app.kids();
  await stale.fire('click');
  app.toggle(false);
  app.toggle(true);
  await settle();
  assert.deepEqual(app.calls.map(call => call.name), ['market_can_preview', 'market_snapshot']);
});

test('market snapshot stays unavailable when server preview eligibility is denied', async () => {
  const app = screen({canPreview: false});
  await app.start();
  assert.equal(app.root.hidden, true);
  app.toggle(true);
  await settle();
  assert.deepEqual(app.calls.map(call => call.name), ['market_can_preview']);
});
