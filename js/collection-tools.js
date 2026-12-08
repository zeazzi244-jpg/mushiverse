(() => {
  'use strict';
  const fold = value => value.toLowerCase()
    .replace(/[ァ-ヶ]/gu, kana => String.fromCodePoint(kana.codePointAt(0)-0x60)).replace(/[\p{P}\s]+/gu, '');
  // The catalogue is rebuilt when filters or ownership change. Key by the
  // public species name, not a transient row object or account data.
  const foldedNames = new Map();
  const maxFoldedNames = 512; // All 400 base species plus room for specials.
  function searchableName(value) {
    const name = String(value);
    if (name.length > 128) return fold(name.normalize('NFKC'));
    const cached = foldedNames.get(name);
    if (cached !== undefined) return cached;
    const folded = fold(name.normalize('NFKC'));
    if (foldedNames.size >= maxFoldedNames) foldedNames.delete(foldedNames.keys().next().value);
    foldedNames.set(name, folded);
    return folded;
  }
  const rarityOrder = new Map(['LR', 'SSR', 'SR', 'R', 'N'].map((rarity, index) => [rarity, index]));

  function select(cards, {query, filter, sort}) {
    const input = String(query ?? '').normalize('NFKC').trim();
    // A rarity followed by a space narrows the existing name/number search.
    const qualified = /^(LR|SSR|SR|R|N)\s+(.+)$/iu.exec(input);
    const search = qualified ? qualified[2] : input;
    const requiredRarity = qualified ? qualified[1].toUpperCase() : null;
    const term = fold(search);
    // Ignore separators in names, but do not join separate digits into a different card number.
    const catalogueNumber = /^(?:no\s*\.?\s*|#\s*|図鑑番号\s*)?([0-9]+)(?:\s*番)?$/iu.exec(search);
    const rarity = term.toUpperCase();
    const exactRarity = requiredRarity === null && rarityOrder.has(rarity);
    const number = catalogueNumber ? Number(catalogueNumber[1]) : null;
    const result = cards.filter(card => {
      const matchesFilter = filter === 'all' || (filter === 'owned' && card.count > 0) ||
        (filter === 'missing' && card.count === 0) || (filter === 'favorite' && card.favorite);
      if (!matchesFilter || (requiredRarity !== null && card.rarity !== requiredRarity)) return false;
      if (number !== null) return card.number === number;
      if (exactRarity) return card.rarity === rarity;
      return !term || term === 'no' || searchableName(card.name).includes(term);
    });
    if (sort === 'rarity') result.sort((a, b) => (rarityOrder.get(a.rarity) ?? 9) - (rarityOrder.get(b.rarity) ?? 9) || a.number - b.number);
    if (sort === 'copies') result.sort((a, b) => b.count - a.count || a.number - b.number);
    return result;
  }

  const milestones = [10, 25, 50, 100, 200, 300];
  function nextMilestone(owned, total) {
    if (total <= 0 || owned >= total) return null;
    return milestones.find(goal => goal > owned && goal < total) ?? total;
  }

  // Only the species shown in the catalogue count; duplicates and extras do not.
  function catalogueProgress(species, ownedNames) {
    if(!Array.isArray(species) || !species.length) return null;
    const names=new Set(species.map(([name])=>name));
    const total=names.size;
    let owned=0;
    for(const name of names) if(ownedNames.has(name)) owned++;
    return {owned,total,goal:nextMilestone(owned,total)};
  }

  // Display only: one unique catalogue species is worth 10 XP. No storage or rewards.
  function collectorProgress(owned,total) {
    if(!Number.isSafeInteger(total) || total < 1 || total > Math.floor(Number.MAX_SAFE_INTEGER/10)) return null;
    const count = Number.isSafeInteger(owned) ? Math.max(0,Math.min(owned,total)) : 0;
    const goals = [...milestones.filter(goal=>goal<total),total];
    const level = 1 + goals.filter(goal=>goal<=count).length;
    const rank = count===total ? 'rankMaster' : level>=5 ? 'rankResearcher' : level>=3 ? 'rankExplorer' : 'rankBeginner';
    const next = nextMilestone(count,total);
    return {level,rank,xp:count*10,nextXp:next===null?null:next*10};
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

  window.mushiverseCollectionTools = Object.freeze({select, readFavorites, toggleFavorite, nextMilestone, catalogueProgress, collectorProgress});
})();
