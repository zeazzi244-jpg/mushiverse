(() => {
  'use strict';

  const copy = {
    ja: ['世界の昆虫観察', '表示できる公開記録を国・地域別に集計しています。地図は代表地点を示します。', 'すべて', '国・地域が設定された公開記録はありません。'],
    en: ['Insect observations around the world', 'Available public observations are grouped by country or region. Map markers show representative locations.', 'All', 'There are no public observations with a country or region.'],
    ko: ['세계의 곤충 관찰', '볼 수 있는 공개 관찰 기록을 국가 또는 지역별로 집계합니다. 지도 표시는 대표 지점입니다.', '전체', '국가 또는 지역이 설정된 공개 관찰 기록이 없습니다.'],
    'zh-Hans': ['全球昆虫观察', '按国家或地区汇总可查看的公开观察记录。地图标记表示代表地点。', '全部', '没有设置国家或地区的公开观察记录。'],
    'zh-Hant': ['全球昆蟲觀察', '依國家或地區彙整可查看的公開觀察紀錄。地圖標記表示代表地點。', '全部', '沒有設定國家或地區的公開觀察紀錄。'],
    fr: ['Observations d’insectes dans le monde', 'Les observations publiques disponibles sont regroupées par pays ou région. Les repères indiquent des lieux représentatifs.', 'Tous', 'Aucune observation publique ne précise de pays ou de région.'],
    de: ['Insektenbeobachtungen weltweit', 'Verfügbare öffentliche Beobachtungen sind nach Land oder Region gruppiert. Die Karte zeigt repräsentative Orte.', 'Alle', 'Keine öffentlichen Beobachtungen mit Land oder Region vorhanden.'],
    es: ['Observaciones de insectos en el mundo', 'Las observaciones públicas disponibles se agrupan por país o región. Los marcadores indican ubicaciones representativas.', 'Todas', 'No hay observaciones públicas con país o región.']
  };

  function summarize(records, hiddenPosts, blockedUsers, knownPrefecture) {
    const counts = new Map();
    for (const record of records) {
      if (hiddenPosts.has(String(record.id)) || blockedUsers.has(String(record.user_id))) continue;
      const country = String(record.country_code ?? '').trim().toUpperCase();
      const code = country || (knownPrefecture(record.prefecture) ? 'JP' : '');
      if (/^[A-Z]{2}$/.test(code) && code !== 'ZZ') counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return counts;
  }

  const rankingTitles = {
    ja: '読み込み済みの公開記録数による順位', en: 'Ranking by loaded public observations',
    ko: '불러온 공개 관찰 기록 수 순위', 'zh-Hans': '按已加载的公开观察记录数排名',
    'zh-Hant': '依已載入的公開觀察紀錄數排名', es: 'Clasificación por observaciones públicas cargadas',
    fr: 'Classement par observations publiques chargées', de: 'Rangliste nach geladenen öffentlichen Beobachtungen'
  };

  function rankedRegions(counts, copy) {
    const rows = Array.from(counts, ([code, count]) => ({code, count, name: copy.region(code)}));
    rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, copy.lang) || a.code.localeCompare(b.code));
    let rank = 0;
    return rows.map((row, index) => {
      if (!index || row.count !== rows[index - 1].count) rank = index + 1;
      return {...row, rank};
    });
  }

  function localized(preference) {
    const lang = Object.hasOwn(copy, preference) ? preference : 'en';
    const [title, description, all, empty] = copy[lang];
    const names = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([lang], {type: 'region'}) : null;
    const numbers = new Intl.NumberFormat(lang);
    return {lang, title, description, all, empty, rankingTitle: rankingTitles[lang], region: code => names?.of(code) ?? code, count: n => numbers.format(n)};
  }

  window.mushiverseWorldObservations = Object.freeze({summarize, localized, rankedRegions});
})();
