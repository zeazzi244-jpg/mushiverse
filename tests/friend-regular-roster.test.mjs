import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

test('400 ordinary battle IDs resolve to distinct illustrated catalogue entries', () => {
  const window = {};
  const context = { window, URL, document: { baseURI: 'https://fixture.invalid/js/' } };
  for (const kind of ['classic', 'original', 'archived']) {
    runInNewContext(readFileSync(new URL('../js/gacha-' + kind + '-cards.js', import.meta.url), 'utf8'), context);
  }
  const ids = new Set();
  for (let n = 1; n <= 400; n++) {
    const card = window.mushiverseClassicCard('mv-classic-' + String(n).padStart(3, '0'));
    assert.ok(card.name && (card.photo || card.image));
    assert.ok(['N', 'R', 'SR', 'SSR'].includes(card.rarity));
    ids.add(card.id);
  }
  assert.equal(ids.size, 400);
  assert.equal(window.mushiverseClassicCard('mv-classic-401'), undefined);
});
