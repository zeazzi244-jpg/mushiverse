import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('every shipped gacha species has a distinct offline illustration', () => {
  const source = readFileSync(new URL('../www/js/gacha-species-art.js', import.meta.url), 'utf8');
  const { window } = readExpansion();
  const cards = window.mushiverseClassicCards;
  runInNewContext(source, { window });
  const urls = cards.map(({ legacyName: name, rarity }) => {
    const url = window.mushiverseSpeciesIllustration(name, rarity);
    assert.match(url, /^data:image\/svg\+xml;/, name);
    return url;
  });
  assert.equal(cards.length, 100);
  assert.equal(new Set(urls).size, cards.length);
  assert.equal(window.mushiverseSpeciesIllustration('unknown card', 'N'), '');
});

function readExpansion() {
  const window = {};
  const context = { window, URL, document: { currentScript: { src: 'capacitor://localhost/js/gacha-original-cards.js' } } };
  context.document.currentScript.src = 'capacitor://localhost/js/gacha-classic-cards.js';
  runInNewContext(readFileSync('www/js/gacha-classic-cards.js', 'utf8'), context);
  context.document.currentScript.src = 'capacitor://localhost/js/gacha-original-cards.js';
  runInNewContext(readFileSync('www/js/gacha-original-cards.js', 'utf8'), context);
  context.document.currentScript.src = 'capacitor://localhost/js/gacha-archived-cards.js';
  runInNewContext(readFileSync('www/js/gacha-archived-cards.js', 'utf8'), context);
  return context;
}

test('the offline bundle includes 200 distinct, named originals and keeps the legacy catalogue intact', () => {
  const { window } = readExpansion();
  const legacy = window.mushiverseClassicCards;
  const cards = window.mushiverseOriginalCards;
  assert.equal(legacy.length, 100);
  assert.equal(cards.length, 200);
  assert.deepEqual(Object.fromEntries(['N', 'SR'].map(tier => [tier, cards.filter(card => card.rarity === tier).length])), { N: 195, SR: 5 });
  assert.equal(new Set([...legacy.map(card => card.name), ...cards.map(card => card.name)]).size, 300);
  const drawings = new Set();
  for (const card of cards) {
    assert.match(card.slug, /^[a-z]+(?:-[a-z]+)+$/);
    assert.equal(card.id, 'mv-original-' + card.slug);
    assert.equal(window.mushiverseOriginalCard(card.name), card);
    assert.equal(new URL(card.image).pathname, '/assets/cards/original/' + card.slug + '.webp');
    assert.equal(card.photo, card.image);
    assert.equal(new URL(card.fallbackImage).pathname, '/assets/cards/original/' + card.slug + '.svg');
    const svg = readFileSync('www' + new URL(card.fallbackImage).pathname, 'utf8');
    // Legacy SVG fallbacks can retain an older accessible title after fictional renaming.
    // Preserve ID, path and unique artwork checks without forcing card names to regress.
    assert.match(svg, /<title>[^<]+<\/title>/u, card.name);
    assert.equal(svg.includes('stroke-dasharray="2 6"'), card.rarity === 'SR', card.name);
    drawings.add(svg.replace(/<title>.*?<\/title>/u, ''));
  }
  assert.equal(new Set(cards.map(card => card.id)).size, 200);
  assert.equal(new Set(cards.map(card => card.image)).size, 200);
  assert.equal(drawings.size, 200);
});

test('the live draw function can award every original and preserves all existing tier thresholds', () => {
  const context = readExpansion();
  const html = readFileSync('www/index.html', 'utf8');
  const catalogue = html.match(/const INSECTS=[\s\S]*?(?=\nfunction openCardDetail)/u)[0];
  const pick = html.match(/function pick\(\)\{[^\n]+/u)[0];
  let rolls = [];
  context.Math = { floor: Math.floor, random: () => rolls.shift() };
  context.state={srPity:0,ssrPity:0};
  const draw = runInNewContext(catalogue + '\n' + pick + '\npick', context);
  const sizes = { N: 0, R: 0, SR: 0, SSR: 0 };
  for (let slot = 0; slot < 1000; slot++) {
    // Measure the base odds, excluding the separately tested pity threshold.
    context.state.srPity=context.state.ssrPity=0;
    rolls = [(slot + 0.5) / 1000, 0];
    sizes[draw().rarity]++;
  }
  assert.deepEqual(sizes, { N: 800, R: 180, SR: 19, SSR: 1 });
  assert.equal(context.window.mushiverseGachaCatalogue.length, 400);
  const seen = new Set();
  const { window } = context;
  for (const [rarity, roll] of [['N', 0.5], ['R', 0.1], ['SR', 0.01], ['SSR', 0.0005]]) {
    const size = window.mushiverseGachaCatalogue.filter(([, tier]) => tier === rarity).length;
    for (let i = 0; i < size; i++) {
      context.state.srPity=context.state.ssrPity=0;
      rolls = [roll, (i + 0.5) / size];
      const pulled = draw();
      const card = window.mushiverseOriginalCard(pulled.name) ?? window.mushiverseArchivedCard(pulled.name) ?? window.mushiverseClassicCard(pulled.id);
      if (card) {
        assert.equal(pulled.id, card.id);
        assert.equal(pulled.rarity, card.rarity);
        seen.add(pulled.id);
      }
    }
  }
  assert.equal(seen.size, 400);
  // A missed pull increments both counters; forced or natural SR resets
  // only SR pity, while SSR resets both. This is the legacy local draw path,
  // not evidence about server-side or paid pulls.
  context.state.srPity=context.state.ssrPity=0;
  for(let i=1;i<=99;i++){
    rolls=[.5,0];
    const pulled=draw();
    assert.equal(pulled.rarity,i%30===0?'SR':'N');
    assert.equal(context.state.ssrPity,i);
    assert.equal(context.state.srPity,i%30);
  }
  rolls=[.5,0];
  assert.equal(draw().rarity,'SSR');
  assert.equal(context.state.ssrPity,0);
  assert.equal(context.state.srPity,0);
});

test('archived and new WebP images are bundled under distinct card IDs, names and URLs', () => {
  const { window } = readExpansion();
  const archived = window.mushiverseArchivedCards;
  const originals = window.mushiverseOriginalCards;
  const classic = window.mushiverseClassicCards;
  const catalogue = [...classic, ...originals, ...archived];
  assert.equal(archived.length, 100);
  const normalized = name => name.normalize('NFKC').replace(/\s/gu, '');
  const oldNames = new Set(classic.map(card => normalized(card.legacyName)));
  assert.equal(new Set(catalogue.map(card => normalized(card.name))).size, 400);
  assert.equal(new Set(catalogue.map(card => card.id)).size, 400);
  assert.deepEqual(catalogue.filter(card => oldNames.has(normalized(card.name))), []);
  assert.equal(window.mushiverseArchivedCard('星霜オサムシ').id, 'AI-080');
  const renamed = window.mushiverseArchivedCard('キンイロハナムグリ');
  assert.equal(renamed, window.mushiverseArchivedCard('AI-040'));
  assert.equal(renamed, window.mushiverseArchivedCard('蜜金リンデル'));
  assert.equal(window.mushiverseGachaDisplayName('キンイロハナムグリ'), '蜜金リンデル');
  const photos = originals.filter(card => card.photo);
  assert.equal(photos.length, 200);
  assert.deepEqual(
    Array.from(photos, c => new URL(c.photo).pathname.split('/').at(-1)).sort(),
    readdirSync('www/assets/cards/original').filter(file => file.endsWith('.webp')).sort()
  );
  const newPhotos = classic.filter(card => card.photo);
  assert.deepEqual(
    Array.from(newPhotos, card => card.id + '.webp').sort(),
    readdirSync('www/assets/cards/classic').filter(file => file.endsWith('.webp')).sort()
  );
  const hashes = new Set();
  for (const card of [...archived, ...photos, ...newPhotos]) {
    const path = new URL(card.photo ?? card.image).pathname;
    const expected = card.legacyName
      ? '/assets/cards/classic/' + card.id + '.webp'
      : card.photo
        ? '/assets/cards/original/' + card.slug + '.webp'
        : '/assets/ai-insects/' + card.id + '.webp';
    assert.equal(path, expected);
    const data = readFileSync('www' + path);
    assert.equal(data.toString('ascii', 0, 4), 'RIFF', card.name);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP', card.name);
    const hash = createHash('sha256').update(data).digest('hex');
    assert.ok(!hashes.has(hash), card.name);
    hashes.add(hash);
  }
});

test('legacy collections and conflicting old names are resolved on read without rewriting the wallet', () => {
  const context = readExpansion();
  const queried = [];
  context.window.user = { id: 'existing-player' };
  context.localStorage = {
    getItem(key) { queried.push(key); return JSON.stringify({ cards: ['AI-080'] }); }
  };
  const entries = Object.freeze([Object.freeze({
    id: 'mv-original-amethyst-rhinoceros', name: '紫晶カブト', rarity: 'N', at: 'saved'
  })]);
  const [original, archived] = context.window.mushiverseDisplayGachaCards(entries);
  assert.deepEqual(queried, ['mushiverse-ai-collection-v1:user:existing-player']);
  assert.equal(original.name, '紫晶の林アルケロン');
  assert.equal(original.at, 'saved');
  assert.equal(archived.name, '星霜オサムシ');
  assert.equal(entries[0].name, '紫晶カブト');
  assert.equal(entries.length, 1);
});

test('all 100 first-release ownership entries keep their tier, order and timestamp', () => {
  const { window } = readExpansion();
  const saved = Object.freeze(Array.from(window.mushiverseClassicCards, card => Object.freeze({
    name: card.legacyName, rarity: card.rarity, at: 'legacy'
  })));
  const displayed = window.mushiverseDisplayGachaCards(saved);
  for (const [index, card] of window.mushiverseClassicCards.entries()) {
    assert.equal(displayed[index].id, card.id);
    assert.equal(displayed[index].name, card.name);
    assert.equal(displayed[index].rarity, saved[index].rarity);
    assert.equal(displayed[index].at, saved[index].at);
    assert.equal(saved[index].name, card.legacyName);
  }
});

test('shared card rendering selects the correct WebP and retains the original SVG as a fallback', () => {
  const context = readExpansion();
  class Element extends EventTarget {
    children = [];
    style = {};
    classList = { add() {}, remove() {} };
    attributes = {};
    append(child) { this.children.push(child); }
    setAttribute(name, value) { this.attributes[name] = value; }
    remove() {}
  }
  // VM contexts do not inherit browser timer globals; keep image timeout
  // callbacks inert in this synchronous rendering test.
  context.setTimeout = () => 1;
  context.clearTimeout = () => {};
  context.document.createElement = tag => Object.assign(new Element(), { tagName: tag });
  runInNewContext(readFileSync('www/js/gacha-card-art.js', 'utf8'), context);
  const render = context.window.mushiverseCardArt;
  for (const card of [...context.window.mushiverseArchivedCards, ...context.window.mushiverseOriginalCards,
    ...context.window.mushiverseClassicCards.filter(card => card.photo)]) {
    const image = render(card.name, card.rarity).children.find(node => node.tagName === 'img');
    assert.ok(image, card.name);
    assert.equal(image.src, card.photo ?? card.image, card.name);
    assert.equal(image.loading, 'eager', card.name); // Detached card nodes must load before insertion.
  }
  const photograph = render('潮玉アゲハ', 'N', true).children.find(node => node.tagName === 'img');
  assert.match(photograph.src, /\/assets\/cards\/original\/tide-swallowtail\.webp$/);
  assert.equal(photograph.loading, 'eager');
  photograph.dispatchEvent(new Event('error'));
  assert.match(photograph.src, /\/assets\/cards\/original\/tide-swallowtail\.svg$/);
});

test('catalogue previews show the strongest actual battle stat for every shipped species', () => {
  const context = readExpansion();
  const { window, document } = context;
  document.createElement = () => ({ children: [], append(...nodes) { this.children.push(...nodes); } });
  runInNewContext(readFileSync('www/js/card-battle.js', 'utf8'), context);
  const battle = window.mushiverseBattle;
  const roster = [...window.mushiverseClassicCards, ...window.mushiverseOriginalCards, ...window.mushiverseArchivedCards];
  assert.equal(new Set(roster.map(card => card.name)).size, 400);
  for (const { name, rarity } of roster) {
    const stats = [...battle.ratings(name)];
    for (const lang of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']) {
      const panel = battle.scoutingPanel(name, rarity, lang);
      assert.equal(panel.open, true);
      const lines = panel.children[1].textContent.split(' · ');
      assert.deepEqual(lines.map(label => Number(label.split(' ').at(-1))), stats);
      assert.equal(battle.strongestStat(name, lang), lines[stats.indexOf(Math.max(...stats))]);
    }
  }
});
