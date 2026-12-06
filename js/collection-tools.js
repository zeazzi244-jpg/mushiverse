(() => {
  'use strict';
  const normalize = value => String(value).normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/gu, kana => String.fromCodePoint(kana.codePointAt(0)-0x60)).replace(/[\p{P}\s]+/gu, '');
  const rarityOrder = new Map(['LR', 'SSR', 'SR', 'R', 'N'].map((rarity, index) => [rarity, index]));

  function select(cards, {query, filter, sort}) {
    const input = String(query ?? '').normalize('NFKC').trim();
    const term = normalize(input);
    // Ignore separators in names, but do not join separate digits into a different card number.
    const catalogueNumber = /^(?:no\s*\.?\s*|#\s*|図鑑番号\s*)?([0-9]+)(?:\s*番)?$/iu.exec(input);
    const rarity = term.toUpperCase();
    const result = cards.filter(card => {
      const matchesFilter = filter === 'all' || (filter === 'owned' && card.count > 0) ||
        (filter === 'missing' && card.count === 0) || (filter === 'favorite' && card.favorite);
      if (!matchesFilter) return false;
      if (catalogueNumber) return card.number === Number(catalogueNumber[1]);
      if (rarityOrder.has(rarity)) return card.rarity === rarity;
      return !term || term === 'no' || normalize(card.name).includes(term);
    });
    if (sort === 'rarity') result.sort((a, b) => (rarityOrder.get(a.rarity) ?? 9) - (rarityOrder.get(b.rarity) ?? 9) || a.number - b.number);
    if (sort === 'copies') result.sort((a, b) => b.count - a.count || a.number - b.number);
    return result;
  }

  function nextMilestone(owned, total) {
    if (total <= 0 || owned >= total) return null;
    return [10, 25, 50, 100, 200, 300].find(goal => goal > owned && goal < total) ?? total;
  }

  function readFavorites(storage, key) {
    try {
      const saved = JSON.parse(storage.getItem(key));
      return new Set(Array.isArray(saved) ? saved.filter(item => typeof item === 'string') : []);
    } catch {
      return new Set();
    }
  }

  function toggleFavorite(storage, key, name) {
    const favorites = readFavorites(storage, key);
    if (favorites.has(name)) favorites.delete(name);
    else favorites.add(name);
    storage.setItem(key, JSON.stringify([...favorites]));
    return favorites.has(name);
  }

  window.mushiverseCollectionTools = Object.freeze({select, readFavorites, toggleFavorite, nextMilestone});
})();
