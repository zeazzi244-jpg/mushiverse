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

test('cinematic chapters and award counts use the selected language in every locale', () => {
  const source=readFileSync(new URL('../'+scripts[2],import.meta.url),'utf8');
  const helpers=source.slice(source.indexOf('const languages='),source.indexOf('const reduceMotion='));
  const counts=['10枚のカードを獲得','10 cards obtained','카드 10장 획득','获得10张卡片','獲得10張卡片','10 cartas obtenidas','10 cartes obtenues','10 Karten erhalten'];
  const gates=new Set();
  for(const [i,language] of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'].entries()){
    const context={document:{documentElement:{lang:'en'}},globalPreferredLanguage:()=>language};
    const caption=runInNewContext(helpers+'\ncaption',context);
    gates.add(caption('gate'));
    assert.equal(caption('many',10),counts[i]);
    assert.ok(caption('one').includes('1'));
  }
  assert.equal(gates.size,8);
});

test('the reveal skips flashes when Reduce Motion is enabled during a draw', () => {
  const source = readFileSync(new URL('../js/gacha-deluxe-reveal.js', import.meta.url), 'utf8');
  const helper = source.slice(source.indexOf('const languages='), source.indexOf('const CSS='));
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

test('gold wings are an SSR-only reveal decoration and do not linger on results', () => {
  const text = readFileSync(new URL('../js/gacha-deluxe-reveal.js', import.meta.url), 'utf8');
  const wings = text.slice(text.indexOf('/* Finite gold wings'),text.indexOf('.mv103Rare .mvDeluxeBackdrop'));
  assert.match(wings,/body:not\(\.forceReduce\):not\(\.mvGachaEco\).*\.mv88-SSR\[data-phase="3"\]:not\(\[data-deluxe-complete\]\):not\(\.mvSpectacleSuspended\):not\(\.mvSpectacleHidden\)/);
  assert.match(wings,/pointer-events:none/);
  assert.match(wings,/animation:mvDeluxeGoldWing \.8s ease-out both/);
  assert.doesNotMatch(wings,/infinite|\.mv88-LR/);
  assert.match(wings,/@media\(prefers-reduced-motion:reduce\)[\s\S]*display:none/);
});
