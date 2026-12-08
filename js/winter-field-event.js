(() => {
  'use strict';
  const cardName = '聖鈴ベルヴェイル';
  const cardArt = new URL('../assets/cards/seasonal/bellveil-noctis.webp', document.currentScript.src).href;
  const markerIds = ['cedar', 'frost', 'bells'];
  const eventKey = 'mushiverse-winter-field-2026:';
  const schedule = Object.freeze({
    starts: Date.parse('2026-12-18T00:00:00+09:00'),
    ends: Date.parse('2026-12-27T00:00:00+09:00'),
    timeZone: 'Asia/Tokyo'
  });
  const calendarCopy = {
    "ja": ["開催予定","開催中","終了","日本時間"],
    "en": ["Upcoming","Open","Ended","Japan time"],
    "ko": ["개최 예정","진행 중","종료","일본 시간"],
    "zh-Hans": ["即将开始","进行中","已结束","日本时间"],
    "zh-Hant": ["即將開始","進行中","已結束","日本時間"],
    "es": ["Próximamente","En curso","Finalizado","hora de Japón"],
    "fr": ["À venir","En cours","Terminé","heure du Japon"],
    "de": ["Demnächst","Läuft","Beendet","japanische Zeit"]
  };
  const copy = {
    ja: ['聖夜の森の観察会', '冬の森で3つの手がかりを見つけ、限定カードを記録しましょう。無料・端末内イベントです。', '杉の枝', '霜の結晶', '鈴の音', '限定カードを記録しました', '進捗を保存できませんでした。'],
    en: ['Christmas Forest Survey', 'Find three clues to record the limited card. Free, on-device event.', 'Cedar branch', 'Frost crystal', 'Bell chime', 'Limited card recorded', 'Progress could not be saved.'],
    ko: ['크리스마스 숲 관찰회', '단서 세 개를 찾아 한정 카드를 기록하세요. 기기에서 무료로 참여할 수 있습니다.', '삼나무 가지', '서리 결정', '종소리', '한정 카드를 기록했습니다', '진행 상황을 저장하지 못했습니다.'],
    'zh-Hans': ['圣诞森林观察会', '寻找三条线索，记录限定卡片。可在设备上免费参加。', '杉树枝', '霜晶', '铃声', '已记录限定卡片', '无法保存进度。'],
    'zh-Hant': ['聖誕森林觀察會', '尋找三條線索，記錄限定卡片。可在裝置上免費參加。', '杉樹枝', '霜晶', '鈴聲', '已記錄限定卡片', '無法儲存進度。'],
    es: ['Exploración del bosque navideño', 'Encuentra tres pistas para registrar la carta limitada. Evento gratuito en el dispositivo.', 'Rama de cedro', 'Cristal de escarcha', 'Campanilla', 'Carta limitada registrada', 'No se pudo guardar el progreso.'],
    fr: ['Observation de la forêt de Noël', 'Trouvez trois indices pour enregistrer la carte limitée. Événement gratuit sur cet appareil.', 'Branche de cèdre', 'Cristal de givre', 'Tintement de cloche', 'Carte limitée enregistrée', 'Impossible d’enregistrer la progression.'],
    de: ['Beobachtung im Weihnachtswald', 'Finde drei Hinweise für die limitierte Karte. Das Event ist kostenlos und läuft auf diesem Gerät.', 'Zedernzweig', 'Frostkristall', 'Glockenklang', 'Limitierte Karte erfasst', 'Der Fortschritt konnte nicht gespeichert werden.']
  };

  // Undated previews are display-only; they never enter the event or reward flow.
  const plannedSeasons = ['year-end', 'spring', 'summer', 'autumn'];
  const previewCopy = {
    ja: ['季節イベントカレンダー','今後のイベントは構想中で、開催日や報酬は未定です。','年末年始','春','夏','秋'],
    en: ['Seasonal event calendar','Future events are in planning. Dates and rewards are unconfirmed.','Year-end and New Year','Spring','Summer','Autumn'],
    ko: ['계절 이벤트 달력','향후 이벤트는 기획 중이며 일정과 보상은 미정입니다.','연말연시','봄','여름','가을'],
    'zh-Hans': ['季节活动日历','未来活动尚在规划中，日期和奖励未定。','年末与新年','春季','夏季','秋季'],
    'zh-Hant': ['季節活動行事曆','未來活動尚在規劃中，日期和獎勵未定。','年末與新年','春季','夏季','秋季'],
    es: ['Calendario de eventos de temporada','Los próximos eventos están en planificación, con fechas y recompensas por confirmar.','Fin de año y Año Nuevo','Primavera','Verano','Otoño'],
    fr: ['Calendrier des événements saisonniers','Les prochains événements sont en préparation, sans dates ni récompenses confirmées.','Fin d’année et Nouvel An','Printemps','Été','Automne'],
    de: ['Kalender für Saisonereignisse','Kommende Ereignisse sind in Planung. Termine und Belohnungen stehen noch nicht fest.','Jahreswechsel','Frühling','Sommer','Herbst']
  };

  const previewThemes = {
    ja: ['雪明かりの観察','芽吹きと花の観察','夜に活動する虫の観察','落ち葉の下の観察'],
    en: ['Observing by snowlight','Buds and blossoms','Nocturnal insects','Beneath the fallen leaves'],
    ko: ['눈빛 아래 관찰','새싹과 꽃 관찰','밤에 활동하는 곤충','낙엽 아래 관찰'],
    'zh-Hans': ['雪光下的观察','新芽与花朵观察','夜间活动的昆虫','落叶下的观察'],
    'zh-Hant': ['雪光下的觀察','新芽與花朵觀察','夜間活動的昆蟲','落葉下的觀察'],
    es: ['Observación a la luz de la nieve','Brotes y flores','Insectos nocturnos','Bajo las hojas caídas'],
    fr: ['Observation à la lueur de la neige','Bourgeons et fleurs','Insectes nocturnes','Sous les feuilles mortes'],
    de: ['Beobachtungen im Schneelicht','Knospen und Blüten','Nachtaktive Insekten','Unter dem Laub']
  };

  const dayMs = 86_400_000;
  const startsIn = {
    ja: '開始まであと{n}日', en: 'Starts in {n}d', ko: '시작까지 {n}일',
    'zh-Hans': '距开始还有{n}天', 'zh-Hant': '距開始還有{n}天',
    es: 'Días hasta el inicio: {n}', fr: 'Jours avant le début : {n}', de: 'Tage bis zum Start: {n}'
  };

  function seasonStatus(preference, now) {
    const locale = Object.hasOwn(copy, preference) ? preference : 'en';
    const phase = calendarPhase(now).label;
    if (phase === 2) return '';
    const days = Math.ceil((schedule.starts - now) / dayMs);
    const label = phase === 0 ? startsIn[locale].replace('{n}', new Intl.NumberFormat(locale).format(days)) : calendarCopy[locale][1];
    return copy[locale][0] + ' · ' + label;
  }

  let shortcut;
  function renderGachaShortcut(mount, locale, now) {
    const gachaMount = document.getElementById('mv86GachaMount');
    if (!gachaMount || gachaMount === mount) return;
    const label = seasonStatus(locale, now);
    if (!shortcut && !label) return;
    if (!shortcut) {
      shortcut = document.createElement('button');
      shortcut.type = 'button';
      shortcut.className = 'mvWinterGachaShortcut';
      shortcut.setAttribute('aria-controls', 'mvWinterFieldEvent');
      shortcut.addEventListener('click', () => {
        render();
        if (shortcut.hidden || mount.hidden) return;
        document.querySelector('nav [data-tab="profile"]')?.click();
        if (document.body.dataset.screen !== 'profile') return;
        const heading = mount.children[0];
        if (heading) { heading.tabIndex = -1; heading.focus(); }
      });
      gachaMount.before(shortcut);
    }
    shortcut.lang = locale;
    if (shortcut.textContent !== label) shortcut.textContent = label;
    const wasFocused = document.activeElement === shortcut;
    shortcut.hidden = !label;
    if (!label && wasFocused) {
      const heading = document.querySelector('#gacha .mvSectionIntro h1');
      if (heading) { heading.tabIndex = -1; heading.focus(); }
    }
  }

  let preview;
  function renderSeasonPreview(mount, locale, phase, now) {
    const parent = mount.parentElement;
    if (!parent) return;
    if (!preview || preview.parentElement !== parent) {
      preview = document.createElement('details');
      preview.className = 'mvWinterSeasonPreview';
      preview.append(document.createElement('summary'), document.createElement('p'), document.createElement('ul'));
      parent.insertBefore(preview, mount.nextSibling);
    }
    const status = seasonStatus(locale, now);
    if (preview.lang === locale && preview.dataset.phase === String(phase) && preview.dataset.status === status) return;
    preview.dataset.status = status;
    const [title, note, ...labels] = previewCopy[locale];
    const [summary, explanation, list] = preview.children;
    preview.lang = locale;
    preview.dataset.phase = String(phase);
    summary.textContent = title;
    explanation.textContent = note;
    const winter = document.createElement('li');
    winter.dataset.season = 'winter';
    const labelsForDates = calendarCopy[locale];
    winter.textContent = (status || (copy[locale][0] + ' · ' + labelsForDates[phase])) + ' · ';
    winter.append(...calendarDates(locale));
    list.replaceChildren(winter, ...plannedSeasons.map((season, index) => {
      const item = document.createElement('li');
      item.dataset.season = season;
      item.textContent = labels[index] + ' · ' + previewThemes[locale][index];
      return item;
    }));
  }

  function calendarPhase(now, event = schedule) {
    if (now < event.starts) return {label: 0, nextBoundary: event.starts};
    if (now < event.ends) return {label: 1, nextBoundary: event.ends};
    return {label: 2, nextBoundary: null};
  }

  function calendarRange(locale, event = schedule) {
    const options = {timeZone: event.timeZone, year: 'numeric', month: '2-digit', day: '2-digit'};
    const date = new Intl.DateTimeFormat(locale, {...options, month: 'short'});
    const iso = new Intl.DateTimeFormat('en-CA-u-ca-iso8601', options);
    return [event.starts, event.ends - 1].map(value => {
      const parts = Object.fromEntries(iso.formatToParts(value).map(part => [part.type, part.value]));
      return {label: date.format(value), day: `${parts.year}-${parts.month}-${parts.day}`};
    });
  }

  function calendarDates(locale) {
    const [first, last] = calendarRange(locale).map(({label, day}) => {
      const time = document.createElement('time');
      time.dateTime = day;
      time.textContent = label;
      return time;
    });
    const separator = document.createElement('span');
    separator.textContent = ' – ';
    const zone = document.createElement('span');
    zone.textContent = ` (${calendarCopy[locale][3]})`;
    return [first, separator, last, zone];
  }

  function isOpen(now) { return calendarPhase(now).label === 1; }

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
    const {label: phase, nextBoundary} = calendarPhase(now);
    const active = phase === 1;
    if (nextBoundary !== null) {
      // Long timeouts overflow on some browsers. Resume events also recheck the clock.
      const remaining = nextBoundary - now;
      const delay = phase === 0 ? (remaining % dayMs || dayMs) : remaining;
      boundaryTimer = window.setTimeout(render, Math.min(delay, 2_147_483_647));
    }
    const lang = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : 'ja';
    const locale = Object.hasOwn(copy, lang) ? lang : 'en';
    renderSeasonPreview(mount, locale, phase, now);
    renderGachaShortcut(mount, locale, now);
    const earned = deck.size === markerIds.length;
    const previouslyFocused = !document.hidden && mount.contains(document.activeElement) ? document.activeElement : null;
    const oldFocus = previouslyFocused?.dataset?.marker;
    const oldResult = previouslyFocused?.dataset?.winterResult;
    mount.hidden = phase === 2 && !earned;
    if (mount.hidden) {
      mount.replaceChildren();
      if ((oldFocus || oldResult) && preview?.parentElement === mount.parentElement) preview.children[0]?.focus();
      return;
    }
    const [title, intro, cedar, frost, bells, complete, saveError] = copy[locale];
    const labels = calendarCopy[locale];
    mount.lang = locale;
    const heading = document.createElement('h2');
    heading.textContent = title;
    const caption = document.createElement('p');
    caption.textContent = intro;
    const calendar = document.createElement('span');
    calendar.textContent = ` ${labels[phase]} · `;
    calendar.append(...calendarDates(locale));
    caption.append(calendar);
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.dataset.winterResult = 'true';
    status.textContent = earned ? complete + ' · ' + cardName : deck.size + ' / ' + markerIds.length;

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
    if (oldFocus || oldResult) {
      const available = [...mount.querySelectorAll('button:not(:disabled)')];
      const next = oldResult && earned ? status : available.find(button => button.dataset.marker === oldFocus) ?? available[0] ?? status;
      if (next === status) status.tabIndex = -1;
      next.focus();
    }
  }

  window.mushiverseWinterEvent = Object.freeze({isOpen, progress, record, calendarPhase, calendarRange, seasonStatus});
  for (const name of ['DOMContentLoaded', 'mushiverse:profile-account', 'mushiverse:language-changed', 'visibilitychange']) document.addEventListener(name, render);
  window.addEventListener('pageshow', render);
  window.addEventListener('focus', render);
})();
