(() => {
  'use strict';

  const languages = ['ja', 'en', 'ko', 'zh-Hans', 'zh-Hant', 'es', 'fr', 'de'];
  const labels = {
    tabs: ['図鑑の種類', 'Collection type', '도감 종류', '图鉴类型', '圖鑑類型', 'Tipo de colección', 'Type de collection', 'Sammlungstyp'],
    wild: ['📸 実際に記録した虫', '📸 Observed insects', '📸 관찰한 곤충', '📸 观察到的昆虫', '📸 觀察到的昆蟲', '📸 Insectos observados', '📸 Insectes observés', '📸 Beobachtete Insekten'],
    cards: ['🎴 ガチャカード一覧', '🎴 Gacha cards', '🎴 뽑기 카드', '🎴 抽卡图鉴', '🎴 抽卡圖鑑', '🎴 Cartas de gacha', '🎴 Cartes du gacha', '🎴 Gacha-Karten'],
    search: ['カード検索', 'Search cards', '카드 검색', '搜索卡片', '搜尋卡片', 'Buscar cartas', 'Rechercher des cartes', 'Karten suchen'],
    searchHint: ['名前・レア度・No.', 'Name, rarity, or No.', '이름, 희귀도, 번호', '名称、稀有度或编号', '名稱、稀有度或編號', 'Nombre, rareza o número', 'Nom, rareté ou numéro', 'Name, Seltenheit oder Nr.'],
    sort: ['並び順', 'Sort by', '정렬 기준', '排序方式', '排序方式', 'Ordenar por', 'Trier par', 'Sortieren nach'],
    newest: ['最近取得した順','Recently acquired','최근 획득 순','最近获得','最近取得','Adquiridas recientemente','Acquisitions récentes','Zuletzt erhalten'],
    recentCards: ['最近取得したカード','Recently acquired cards','최근 획득 카드','最近获得的卡片','最近取得的卡片','Cartas recientes','Cartes récentes','Zuletzt erhaltene Karten'],
    viewAll: ['すべてのカードを見る','View all cards','모든 카드 보기','查看全部卡片','查看全部卡片','Ver todas las cartas','Voir toutes les cartes','Alle Karten ansehen'],
    recentEmpty: ['まだカードがありません。','No cards yet.','아직 카드가 없습니다.','暂无卡片。','暫無卡片。','Aún no hay cartas.','Pas encore de cartes.','Noch keine Karten.'],
    number: ['図鑑番号', 'Card number', '도감 번호', '图鉴编号', '圖鑑編號', 'Número de carta', 'Numéro de carte', 'Kartennummer'],
    attackPower: ['攻撃','Attack','공격','攻击','攻擊','Ataque','Attaque','Angriff'],
    defensePower: ['防御','Defense','방어','防御','防禦','Defensa','Défense','Verteidigung'],
    strength: ['強さ','Power','힘','战力','戰力','Poder','Puissance','Stärke'],
    baseStrength: ['基本の強さ','Base power','기본 힘','基础战力','基礎戰力','Poder base','Puissance de base','Grundstärke'],
    assistOnly: ['助っ人専用','Assist only','지원 전용','仅辅助','僅輔助','Solo apoyo','Soutien uniquement','Nur Assistenz'],
    rarity: ['レア度', 'Rarity', '희귀도', '稀有度', '稀有度', 'Rareza', 'Rareté', 'Seltenheit'],
    copies: ['枚数が多い順', 'Most copies first', '보유 수량 많은 순', '数量从多到少', '數量從多到少', 'Más copias primero', 'Plus d’exemplaires', 'Meiste Exemplare zuerst'],
    copiesAsc: ['枚数が少ない順', 'Fewest copies first', '보유 수량 적은 순', '数量从少到多', '數量從少到多', 'Menos copias primero', 'Moins d’exemplaires', 'Wenigste Exemplare zuerst'],
    filter: ['カード表示', 'Show cards', '카드 표시', '显示卡片', '顯示卡片', 'Mostrar cartas', 'Afficher les cartes', 'Karten anzeigen'],
    all: ['すべてのカード', 'All cards', '모든 카드', '所有卡片', '所有卡片', 'Todas las cartas', 'Toutes les cartes', 'Alle Karten'],
    owned: ['所持カードのみ', 'Owned cards', '보유 카드', '已拥有的卡片', '已擁有的卡片', 'Cartas obtenidas', 'Cartes obtenues', 'Erhaltene Karten'],
    missing: ['未所持のみ', 'Missing cards', '미보유 카드', '未拥有的卡片', '未擁有的卡片', 'Cartas por conseguir', 'Cartes manquantes', 'Fehlende Karten'],
    favorite: ['お気に入り', 'Favorites', '즐겨찾기', '收藏夹', '我的最愛', 'Favoritas', 'Favoris', 'Favoriten'],
    page: ['範囲', 'Page range', '페이지 범위', '页面范围', '頁面範圍', 'Intervalo de cartas', 'Plage de cartes', 'Kartenbereich'],
    empty: ['条件に一致するカードがありません。', 'No cards match your search.', '조건에 맞는 카드가 없습니다.', '没有符合条件的卡片。', '沒有符合條件的卡片。', 'No hay cartas que coincidan con la búsqueda.', 'Aucune carte ne correspond à votre recherche.', 'Keine Karten entsprechen deiner Suche.'],
    results: ['結果', 'Results', '결과', '结果', '結果', 'Resultados', 'Résultats', 'Ergebnisse'],
    collected: ['収集', 'Collected', '수집', '已收集', '已收集', 'Colección', 'Collectées', 'Gesammelt'],
    totalOwned: ['所持', 'Owned', '보유', '已拥有', '已擁有', 'En posesión', 'En possession', 'Im Besitz'],
    unowned: ['未所持', 'Not owned', '미보유', '未拥有', '未擁有', 'Sin conseguir', 'Non obtenue', 'Nicht erhalten'],
    close: ['閉じる', 'Close', '닫기', '关闭', '關閉', 'Cerrar', 'Fermer', 'Schließen'],
    favoriteError: ['お気に入りを保存できませんでした。', 'Could not save this favorite.', '즐겨찾기를 저장하지 못했습니다.', '无法保存收藏。', '無法儲存我的最愛。', 'No se pudo guardar la carta en favoritas.', 'Impossible d’enregistrer ce favori.', 'Diese Karte konnte nicht als Favorit gespeichert werden.'],
    collectorLevel: ["採集家 Lv.{level}","Collector Lv. {level}","수집가 Lv. {level}","收藏家 Lv.{level}","收藏家 Lv.{level}","Coleccionista Nv. {level}","Collectionneur niv. {level}","Sammler Stufe {level}"],
    rankBeginner: ["見習い採集家","Novice collector","초보 수집가","见习收藏家","見習收藏家","Coleccionista principiante","Collectionneur novice","Sammelneuling"],
    rankExplorer: ["森の探検家","Forest explorer","숲 탐험가","森林探险家","森林探險家","Explorador del bosque","Explorateur de la forêt","Waldentdecker"],
    rankResearcher: ["昆虫研究家","Insect researcher","곤충 연구가","昆虫研究员","昆蟲研究員","Investigador de insectos","Chercheur en entomologie","Insektenforscher"],
    rankMaster: ["図鑑マスター","Catalogue master","도감 마스터","图鉴大师","圖鑑大師","Maestro del catálogo","Maître du catalogue","Katalogmeister"],
    nextGoal: ['次の目標は{goal}種。あと{left}種！', 'Next goal: {goal} species. {left} to go!', '다음 목표는 {goal}종. {left}종 남았어요!', '下一目标：{goal}种，还差{left}种！', '下一個目標：{goal}種，還差{left}種！', 'Próxima meta: {goal} especies. Faltan {left}.', 'Prochain objectif : {goal} espèces. Encore {left} !', 'Nächstes Ziel: {goal} Arten. Es fehlen noch {left}.'],
    complete: ['全種類を発見しました！', 'Every species discovered!', '모든 종류를 발견했어요!', '已发现全部种类！', '已發現全部種類！', '¡Has descubierto todas las especies!', 'Toutes les espèces ont été découvertes !', 'Alle Arten entdeckt!'],
    levelUp: ['レベルアップ！ Lv.{level}', 'Level up! Lv. {level}', '레벨 업! Lv. {level}', '升级！Lv.{level}', '升級！Lv.{level}', '¡Subiste al nivel {level}!', 'Niveau {level} atteint !', 'Stufe {level} erreicht!'],
    zoom: ['イラストを拡大', 'Enlarge illustration', '일러스트 확대', '放大插画', '放大插畫', 'Ampliar ilustración', 'Agrandir l’illustration', 'Illustration vergrößern'],
    resetZoom: ['イラストを縮小', 'Reduce illustration', '일러스트 축소', '缩小插画', '縮小插畫', 'Reducir ilustración', 'Réduire l’illustration', 'Illustration verkleinern'],
    fictional: ['ガチャに登場する架空の昆虫です。', 'This fictional insect appears in the gacha collection.', '뽑기에 나오는 가상의 곤충입니다.', '这是抽卡图鉴中的虚构昆虫。', '這是抽卡圖鑑中的虛構昆蟲。', 'Este insecto ficticio forma parte de la colección de gacha.', 'Cet insecte fictif fait partie de la collection du gacha.', 'Dieses fiktive Insekt gehört zur Gacha-Sammlung.'],
    notice: [
      'ガチャカードは野外観察の記録に加算されません。所持情報はこの端末でアカウントごとに保存されます。',
      'Gacha cards do not count toward field observations. Card ownership data is saved per account on this device.',
      '뽑기 카드는 야외 관찰 기록에 포함되지 않습니다. 보유 정보는 이 기기에 계정별로 저장됩니다.',
      '抽卡不会计入野外观察记录。持有信息按账号保存在此设备上。',
      '抽卡不會計入野外觀察紀錄。持有資訊按帳號儲存在此裝置上。',
      'Las cartas de gacha no cuentan como observaciones de campo. La información de posesión se guarda por cuenta en este dispositivo.',
      'Les cartes du gacha ne comptent pas comme observations sur le terrain. La liste des cartes possédées est enregistrée sur cet appareil pour chaque compte.',
      'Gacha-Karten zählen nicht als Feldbeobachtungen. Welche Karten du besitzt, wird auf diesem Gerät für jedes Konto separat gespeichert.'
    ]
  };

  function forLocale(preference) {
    const found = languages.indexOf(preference);
    const index = found < 0 ? 1 : found;
    const lang = languages[index];
    const number = new Intl.NumberFormat(lang);
    const text = key => labels[key][index];
    const format = value => number.format(value);
    function collectorSummary(progress) {
      if(!progress) return '';
      const {level,rank,xp,nextXp}=progress;
      const xpLabel = nextXp===null ? format(xp) : format(xp)+' / '+format(nextXp);
      return [text('collectorLevel').replace('{level}',format(level)),text(rank),xpLabel+' XP'].join(' · ');
    }
    return {lang,text,format,collectorSummary};
  }

  window.mushiverseCollectionLanguage = Object.freeze({forLocale});
})();
