import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Script, runInNewContext } from 'node:vm';

const scripts = [
  'js/gacha-immersive-stage.js',
  'js/gacha-spectacle-effects.js',
  'js/gacha-deluxe-reveal.js',
];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('cinematic gacha layers are shipped in the existing app', () => {
  const order = scripts.map(file => {
    const tag = '<script src="' + file + '"></script>';
    const first = html.indexOf(tag);
    assert.notEqual(first, -1, file + ' missing from main HTML');
    assert.equal(html.indexOf(tag, first + tag.length), -1, file + ' loaded twice');
    assert.ok(existsSync(new URL('../' + file, import.meta.url)), file + ' missing');
    return first;
  });
  assert.ok(order[0] < order[1] && order[1] < order[2], 'effects must load after fullscreen stage');
});

test('all cinematic presentation scripts parse independently', () => {
  for (const file of scripts) {
    const text = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.doesNotThrow(() => new Script(text, { filename: file }));
    assert.match(text, /prefers-reduced-motion:reduce/, file + ' must respect reduced motion');
  }
});

test('presentation scripts do not duplicate reward or payment logic', () => {
  for (const file of scripts) {
    const text = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /\b(?:state\.coins\s*[-+]?=|state\.cards\.push|state\.tickets\s*[-+]?=)\b/, file + ' mutates rewards');
    assert.doesNotMatch(text, /\b(?:StoreKit|purchaseProduct|createPayment|verifyTransaction)\s*\(/, file + ' contains purchase operations');
  }
  assert.match(html, /function showGachaReveal\(got\)/);
  assert.match(html, /function draw\(n\)/);
});

test('fullscreen stage retains an obvious exit and safe focus handling', () => {
  const stage = readFileSync(new URL('../js/gacha-immersive-stage.js', import.meta.url), 'utf8');
  assert.match(stage, /mvImmersiveClose/);
  assert.match(stage, /key==='Escape'/);
  assert.match(stage, /lastFocus/);
});

test('gacha presentation follows the selected language without changing reward logic',()=>{
  for(const file of [scripts[0],scripts[2]]){
    const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const helper=source.slice(source.includes('const stageLanguages=') ? source.indexOf('const stageLanguages=') : source.indexOf('const tr='),source.indexOf('const tr=')+source.slice(source.indexOf('const tr=')).indexOf('\n'));
    assert.ok(helper);
    for(const lang of ['ja','en'])assert.equal(runInNewContext(helper+"\ntr('日本語','English')",{document:{documentElement:{lang}}}),lang==='en'?'English':'日本語');
  }
  const stage=readFileSync(new URL('../'+scripts[0],import.meta.url),'utf8');
  const reveal=readFileSync(new URL('../'+scripts[2],import.meta.url),'utf8');
  assert.match(stage,/attributeFilter:\['lang'\]/);
  assert.match(stage,/Open full-screen gacha/);
  assert.match(reveal,/Ten summons complete/);
  assert.match(reveal,/cards.length===1\?' card obtained':' cards obtained'/);
});

test('the reveal skips flashes when Reduce Motion is enabled during a draw', () => {
  const source = readFileSync(new URL('../js/gacha-deluxe-reveal.js', import.meta.url), 'utf8');
  const helper = source.slice(source.indexOf('const tr='), source.indexOf('const CSS='));
  const reveal = source.slice(source.indexOf('function build('), source.indexOf('function start('));
  const callbacks = [];
  const nodes = [];
  const node = () => ({
    children: [], dataset: {}, hidden: true, isConnected: true,
    style: {setProperty() {}}, setAttribute() {}, after() {}, before() {},
    prepend(child) { this.children.unshift(child); },
    append(child) { this.children.push(child); },
    querySelectorAll() { return []; }
  });
  const result = node(), overlay = node();
  const stage = node(), inner = node(), title = node();
  overlay.querySelector = key => ({
    '.mv88Inner': inner, '.mv88Stage': stage, '.mv88Results': result, '.mv88Title': title
  })[key];
  let reducedByApp = false;
  const context = {
    overlay, window: {matchMedia: () => ({matches: false})},
    document: {
      documentElement: {lang: 'en'},
      body: {classList: {contains: () => reducedByApp}},
      createElement() { const child = node(); nodes.push(child); return child; }
    },
    MutationObserver: class { constructor(callback) { callbacks.push(callback); } observe() {} }
  };
  runInNewContext(helper + reveal + '\nbuild(overlay)', context);
  assert.ok(nodes.some(child => child.className === 'mvDeluxeGlyph'));
  reducedByApp = true;
  result.hidden = false;
  callbacks[0]();
  assert.equal(overlay.dataset.deluxeComplete, '1');
  assert.equal(nodes.some(child => child.className === 'mvDeluxeSpotlight'), false);
});

test('only the first newly discovered copy in a draw gets a badge', () => {
  const source = html.slice(html.indexOf('function markNewCards('), html.indexOf('function showGachaReveal('));
  const mark = runInNewContext(source + '\nmarkNewCards');
  const owned = Object.freeze([{name:'A'}]);
  const results = ['B','A','B','C'].map(name => Object.freeze({name, rarity:'R'}));
  const marked = mark(results, owned);
  assert.deepEqual(Array.from(marked, card => card.isNew), [true,false,false,true]);
  assert.ok(results.every(card => !Object.hasOwn(card,'isNew')));
  assert.deepEqual(marked.map(card => card.name), results.map(card => card.name));
});

test('cached page restores the observer for subsequent full-screen reveals', () => {
  const code = readFileSync(new URL('../js/gacha-deluxe-reveal.js', import.meta.url), 'utf8');
  const start = code.slice(code.indexOf('function start(){'), code.indexOf('const s=document.createElement'));
  const events = new Map();
  let watching = false;
  let scans = 0;
  runInNewContext(start+'\nstart()', {
    window: {addEventListener: (type, callback) => events.set(type, callback)},
    document: {body:{}, getElementById() { scans++; }},
    MutationObserver: class {observe() { watching=true; } disconnect() { watching=false; }}
  });
  events.get('pagehide')();
  assert.equal(watching,false);
  events.get('pageshow')({persisted:true});
  assert.equal(watching,true);
  assert.equal(scans,2);
});
