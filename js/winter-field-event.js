(() => {
  'use strict';
  const cardName = '聖鈴ベルヴェイル';
  const cardArt = new URL('../assets/cards/seasonal/bellveil-noctis.webp', document.currentScript.src).href;
  const markerIds = ['cedar', 'frost', 'bells'];
  const eventKey = 'mushiverse-winter-field-2026:';
  const starts = Date.parse('2026-12-18T00:00:00+09:00');
  const ends = Date.parse('2026-12-27T00:00:00+09:00');
  const copy = {
    ja: ['聖夜の森の観察会', '冬の森で3つの手がかりを見つけ、限定カードを記録しましょう。無料・端末内イベントです。', '杉の枝', '霜の結晶', '鈴の音', '限定カードを記録しました', '12月18日〜26日（日本時間）', '進捗を保存できませんでした。'],
    en: ['Christmas Forest Survey', 'Find three clues to record the limited card. Free, on-device event.', 'Cedar branch', 'Frost crystal', 'Bell chime', 'Limited card recorded', 'December 18–26 (Japan time)', 'Progress could not be saved.'],
    ko: ['크리스마스 숲 관찰회', '단서 세 개를 찾아 한정 카드를 기록하세요. 기기에서 무료로 참여할 수 있습니다.', '삼나무 가지', '서리 결정', '종소리', '한정 카드를 기록했습니다', '12월 18~26일 (일본 시간)', '진행 상황을 저장하지 못했습니다.'],
    'zh-Hans': ['圣诞森林观察会', '寻找三条线索，记录限定卡片。可在设备上免费参加。', '杉树枝', '霜晶', '铃声', '已记录限定卡片', '12月18日至26日（日本时间）', '无法保存进度。'],
    'zh-Hant': ['聖誕森林觀察會', '尋找三條線索，記錄限定卡片。可在裝置上免費參加。', '杉樹枝', '霜晶', '鈴聲', '已記錄限定卡片', '12月18日至26日（日本時間）', '無法儲存進度。'],
    es: ['Exploración del bosque navideño', 'Encuentra tres pistas para registrar la carta limitada. Evento gratuito en el dispositivo.', 'Rama de cedro', 'Cristal de escarcha', 'Campanilla', 'Carta limitada registrada', 'Del 18 al 26 de diciembre (hora de Japón)', 'No se pudo guardar el progreso.'],
    fr: ['Observation de la forêt de Noël', 'Trouvez trois indices pour enregistrer la carte limitée. Événement gratuit sur cet appareil.', 'Branche de cèdre', 'Cristal de givre', 'Tintement de cloche', 'Carte limitée enregistrée', 'Du 18 au 26 décembre (heure du Japon)', 'Impossible d’enregistrer la progression.'],
    de: ['Beobachtung im Weihnachtswald', 'Finde drei Hinweise für die limitierte Karte. Das Event ist kostenlos und läuft auf diesem Gerät.', 'Zedernzweig', 'Frostkristall', 'Glockenklang', 'Limitierte Karte erfasst', '18.–26. Dezember (japanische Zeit)', 'Der Fortschritt konnte nicht gespeichert werden.']
  };

  function isOpen(now) { return now >= starts && now < ends; }

  function progress(storage, key) {
    try {
      const saved = JSON.parse(storage.getItem(key));
      return new Set(markerIds.filter(id => Array.isArray(saved) && saved.includes(id)));
    } catch {
      return new Set();
    }
  }

  function record(storage, key, marker, now) {
    const found = progress(storage, key);
    if (!isOpen(now) || !markerIds.includes(marker) || found.has(marker)) return found;
    found.add(marker);
    storage.setItem(key, JSON.stringify([...found]));
    return found;
  }

  let boundaryTimer;
  function render() {
    window.clearTimeout(boundaryTimer);
    const mount = document.getElementById('mvWinterFieldEvent');
    if (!mount) return;
    const key = eventKey + (window.user?.id ? 'user:'+window.user.id : 'guest');
    const deck = progress(localStorage, key);
    const now = Date.now();
    const active = isOpen(now);
    const nextBoundary = now < starts ? starts : active ? ends : null;
    if (nextBoundary !== null) {
      // Long timeouts overflow on some browsers. Resume events also recheck the clock.
      boundaryTimer = window.setTimeout(render, Math.min(nextBoundary - now, 2_147_483_647));
    }
    const earned = deck.size === markerIds.length;
    mount.hidden = (!active && !earned && now >= ends);
    if (mount.hidden) {
      mount.replaceChildren();
      return;
    }
    const lang = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : 'ja';
    const locale = Object.hasOwn(copy, lang) ? lang : 'en';
    const [title, intro, cedar, frost, bells, complete, dates, saveError] = copy[locale];
    mount.lang = locale;
    const heading = document.createElement('h2');
    heading.textContent = title;
    const caption = document.createElement('p');
    caption.textContent = intro + ' ' + dates;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = earned ? complete + ' · ' + cardName : deck.size + ' / ' + markerIds.length;
    const oldFocus = mount.contains(document.activeElement) ? document.activeElement.dataset.marker : '';
    mount.replaceChildren(heading, caption);
    if (active && !earned) {
      const controls = document.createElement('div');
      controls.className = 'mvWinterActions';
      for (const [index, name] of [cedar, frost, bells].entries()) {
        const button = document.createElement('button');
        const id = markerIds[index];
        button.type = 'button';
        button.dataset.marker = id;
        button.textContent = name;
        button.disabled = deck.has(id);
        button.addEventListener('click', () => {
          const currentKey = eventKey + (window.user?.id ? 'user:'+window.user.id : 'guest');
          if (currentKey !== key) { render(); return; }
          try { record(localStorage, key, id, Date.now()); }
          catch { status.textContent = saveError; return; }
          render();
        });
        controls.append(button);
      }
      mount.append(controls);
    }
    if (earned) {
      const image = document.createElement('img');
      image.src = cardArt;
      image.alt = cardName;
      image.width = 360;
      image.height = 360;
      image.loading = 'lazy';
      image.decoding = 'async';
      mount.append(image);
    }
    mount.append(status);
    if (oldFocus) {
      const available = [...mount.querySelectorAll('button:not(:disabled)')];
      const next = available.find(button => button.dataset.marker === oldFocus) ?? available[0] ?? status;
      if (next === status) status.tabIndex = -1;
      next.focus();
    }
  }

  window.mushiverseWinterEvent = Object.freeze({isOpen, progress, record});
  for (const name of ['DOMContentLoaded', 'mushiverse:profile-account', 'mushiverse:language-changed', 'visibilitychange']) document.addEventListener(name, render);
  window.addEventListener('pageshow', render);
  window.addEventListener('focus', render);
})();
