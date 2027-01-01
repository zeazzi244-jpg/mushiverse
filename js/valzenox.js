(() => {
  const edition = document.getElementById('valzenoxEdition');
  const art = document.getElementById('valzenoxArt');
  import('./solo-battle.mjs').then(({VALZENOX,soloCardStats,soloMove}) => {
    const card = {name:VALZENOX,rarity:'LR'};
    const stats = soloCardStats(card);
    const line = document.createElement('p');
    line.textContent = 'HP '+stats.hp+' · 攻撃 '+stats.attack+' · 防御 '+stats.defense+' · '+soloMove(card).effect.jaDetail;
    edition.closest('label').before(line);
  });
  edition.addEventListener('change', () => {
    const option = edition.selectedOptions[0];
    art.src = 'assets/cards/valzenox/' + option.value + '.webp';
    art.alt = option.textContent + '。白い複眼と虹色の大アゴを持つヴァルゼノクス';
  });
})();
