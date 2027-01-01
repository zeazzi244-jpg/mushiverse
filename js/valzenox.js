(() => {
  const edition = document.getElementById('valzenoxEdition');
  const art = document.getElementById('valzenoxArt');
  edition.addEventListener('change', () => {
    const option = edition.selectedOptions[0];
    art.src = 'assets/cards/valzenox/' + option.value + '.webp';
    art.alt = option.textContent + '。白い複眼と虹色の大アゴを持つヴァルゼノクス';
  });
})();
