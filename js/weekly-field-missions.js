(() => {
  'use strict';

  const copy = {
    ja: ['今週の観察ミッション', '観察を3件記録', '異なる昆虫名を2つ記録', '写真付きの記録を1件残す', '異なる2日で観察を記録', '進捗を読み込み中…', '進捗を取得できませんでした。', '最近の記録のみで集計しています。'],
    en: ['Weekly field missions', 'Log three observations', 'Record two different insect names', 'Add a photo to one observation', 'Log observations on two different days', 'Loading progress…', 'Could not load progress.', 'Progress is based on recent records only.'],
    ko: ['이번 주 관찰 미션', '관찰 3건 기록하기', '서로 다른 곤충 이름 2개 기록하기', '사진이 있는 관찰 1건 기록하기', '서로 다른 이틀에 관찰 기록하기', '진행 상황을 불러오는 중…', '진행 상황을 불러오지 못했습니다.', '최근 기록만 집계했습니다.'],
    'zh-Hans': ['本周观察任务', '记录三次观察', '记录两个不同的昆虫名称', '为一条观察记录添加照片', '在两个不同日期记录观察', '正在加载进度…', '无法加载进度。', '进度仅根据近期记录计算。'],
    'zh-Hant': ['本週觀察任務', '記錄三次觀察', '記錄兩個不同的昆蟲名稱', '為一筆觀察紀錄新增照片', '在兩個不同日期記錄觀察', '正在載入進度…', '無法載入進度。', '進度僅根據近期紀錄計算。'],
    fr: ['Missions d’observation de la semaine', 'Consignez trois observations', 'Notez deux noms d’insectes différents', 'Ajoutez une photo à une observation', 'Faites une observation sur deux jours distincts', 'Chargement de la progression…', 'Impossible de charger la progression.', 'Seules les observations récentes sont comptées.'],
    de: ['Beobachtungsaufgaben der Woche', 'Erfasse drei Beobachtungen', 'Erfasse zwei verschiedene Insektennamen', 'Füge einer Beobachtung ein Foto hinzu', 'Erfasse Beobachtungen an zwei verschiedenen Tagen', 'Fortschritt wird geladen…', 'Fortschritt konnte nicht geladen werden.', 'Nur die jüngsten Beobachtungen werden gezählt.'],
    es: ['Misiones de observación semanales', 'Registra tres observaciones', 'Registra dos nombres distintos de insectos', 'Añade una foto a una observación', 'Registra observaciones en dos días distintos', 'Cargando el progreso…', 'No se pudo cargar el progreso.', 'El progreso se basa solo en registros recientes.']
  };
  const offlineCopy = {
    ja:'オフラインです。接続が戻ると進捗を更新します。',
    en:'Offline. Progress will refresh when your connection returns.',
    ko:'오프라인입니다. 연결되면 진행 상황을 새로고침합니다.',
    'zh-Hans':'当前离线。恢复连接后将更新进度。',
    'zh-Hant':'目前離線。恢復連線後將更新進度。',
    es:'Sin conexión. El progreso se actualizará al volver a conectarte.',
    fr:'Hors connexion. La progression sera actualisée au retour du réseau.',
    de:'Offline. Der Fortschritt wird aktualisiert, sobald die Verbindung zurück ist.'
  };
  const missionCopy = {
  "ja": [
    "今日の観察",
    "観察を1件記録",
    "今月の観察",
    "観察を10件記録",
    "異なる昆虫名を3つ記録"
  ],
  "en": [
    "Today’s observations",
    "Log one observation",
    "This month’s observations",
    "Log ten observations",
    "Record three different insect names"
  ],
  "ko": [
    "오늘의 관찰",
    "관찰 1건 기록하기",
    "이번 달 관찰",
    "관찰 10건 기록하기",
    "서로 다른 곤충 이름 3개 기록하기"
  ],
  "zh-Hans": [
    "今天的观察",
    "记录一次观察",
    "本月观察",
    "记录十次观察",
    "记录三个不同的昆虫名称"
  ],
  "zh-Hant": [
    "今天的觀察",
    "記錄一次觀察",
    "本月觀察",
    "記錄十次觀察",
    "記錄三個不同的昆蟲名稱"
  ],
  "es": [
    "Observaciones de hoy",
    "Registra una observación",
    "Observaciones del mes",
    "Registra diez observaciones",
    "Registra tres nombres distintos de insectos"
  ],
  "fr": [
    "Observations du jour",
    "Consignez une observation",
    "Observations du mois",
    "Consignez dix observations",
    "Notez trois noms d’insectes différents"
  ],
  "de": [
    "Heutige Beobachtungen",
    "Erfasse eine Beobachtung",
    "Beobachtungen dieses Monats",
    "Erfasse zehn Beobachtungen",
    "Erfasse drei verschiedene Insektennamen"
  ]
};
  const dailyActionCopy = {
    ja: ['今日の観察を記録する', '今日のミッション達成！'],
    en: ['Log today’s observation', 'Today’s mission complete!'],
    ko: ['오늘의 관찰 기록하기', '오늘의 미션 완료!'],
    'zh-Hans': ['记录今天的观察', '今日任务已完成！'],
    'zh-Hant': ['記錄今天的觀察', '今日任務已完成！'],
    es: ['Registra una observación de hoy', '¡Misión de hoy completada!'],
    fr: ['Consigner une observation aujourd’hui', 'Mission du jour accomplie !'],
    de: ['Heutige Beobachtung erfassen', 'Heutige Aufgabe abgeschlossen!']
  };
  const completionCopy = {
    ja:['今週のミッションをすべて達成！','今月のミッションをすべて達成！'],
    en:['All weekly missions complete!','All monthly missions complete!'],
    ko:['이번 주 미션을 모두 완료했어요!','이번 달 미션을 모두 완료했어요!'],
    'zh-Hans':['本周任务已全部完成！','本月任务已全部完成！'],
    'zh-Hant':['本週任務已全部完成！','本月任務已全部完成！'],
    es:['¡Todas las misiones semanales completadas!','¡Todas las misiones mensuales completadas!'],
    fr:['Toutes les missions de la semaine sont accomplies !','Toutes les missions du mois sont accomplies !'],
    de:['Alle Wochenaufgaben abgeschlossen!','Alle Monatsaufgaben abgeschlossen!']
  };
  const thresholds = [3, 2, 1, 2];
  const monthlyLimits = [10, 3];

  function dayKey(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(value => String(value).padStart(2, '0')).join('-');
  }

  function weekOf(today) {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return {start, end, first: dayKey(start), today: dayKey(today),
      monthStart, monthEnd, monthFirst: dayKey(monthStart)};
  }

  function completion(values, limits) {
    return limits.every((limit, index) => values[index] >= limit);
  }

  function progress(posts, week, limits=thresholds) {
    const days = new Set();
    const names = new Set();
    let count = 0, photoCount = 0;
    for (const {observed_at: day, insect_name: name, image_url: photo} of posts) {
      if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < week.first || day > week.today) continue;
      days.add(day);
      const normalized = String(name ?? '').normalize('NFKC').trim().toLowerCase();
      if (normalized) names.add(normalized);
      if (photo) photoCount++;
      count++;
    }
    return [count, names.size, photoCount, days.size].slice(0,limits.length).map((value, index) => Math.min(value, limits[index]));
  }

  function init() {
    const panel = document.getElementById('weeklyQuest');
    if (!panel) return;
    let request = null;
    let state = null;
    let rolloverTimer;
    function stopRollover() {
      if (rolloverTimer !== undefined) window.clearTimeout(rolloverTimer);
      rolloverTimer = undefined;
    }
    function scheduleRollover(now) {
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      stopRollover();
      rolloverTimer = window.setTimeout(() => {
        rolloverTimer = undefined;
        if (!document.hidden && document.body.dataset.screen === 'home') void refresh();
      }, Math.max(1, next.getTime() - now.getTime()));
    }
    let networkDown = typeof navigator !== 'undefined' && navigator.onLine === false;
    const account = () => document.body.classList.contains('mv128Kids') ? null : window.user?.id;

    function paint() {
      const id = account();
      const focused = document.activeElement;
      const restoreDailyFocus = focused?.dataset?.missionDayAction === 'true' && panel.contains(focused);
      const week = weekOf(new Date());
      panel.hidden = !id;
      if (!id) {
        panel.replaceChildren();
        return;
      }
      const preference = globalPreferredLanguage();
      const lang = Object.hasOwn(copy, preference) ? preference : 'en';
      const labels = copy[lang];
      const heading = document.createElement('h2');
      heading.textContent = labels[0];
      const date = document.createElement('p');
      date.className = 'muted';
      const dateFormat = new Intl.DateTimeFormat(lang, {month: 'short', day: 'numeric'});
      date.textContent = `${dateFormat.format(week.start)} – ${dateFormat.format(week.end)}`;
      panel.lang = lang;
      panel.replaceChildren(heading, date);
      const current = state?.id === id && state?.today === week.today ? state : null;
      let dailyFocusTarget = heading;
      if (current?.values) {
        const list = document.createElement('ul');
        const number = new Intl.NumberFormat(lang);
        for (const [index, total] of thresholds.entries()) {
          const item = document.createElement('li');
          item.textContent = `${labels[index + 1]} · ${number.format(current.values[index])} / ${number.format(total)}`;
          list.append(item);
        }
        panel.append(list);
        if (completion(current.values, thresholds)) {
          const done = document.createElement('p');
          done.dataset.periodComplete = 'week';
          done.textContent = '✓ '+completionCopy[lang][0];
          panel.append(done);
        }
        const titles=missionCopy[lang];
        for(const [group,title,keys,values,limits] of [
          ['day',titles[0],[titles[1]],current.daily,[1]],
          ['month',titles[2],titles.slice(3),current.monthly,monthlyLimits]
        ]){
          const section=document.createElement('section');
          section.dataset.period=group;
          const header=document.createElement('h3');
          header.textContent=title;
          const goals=document.createElement('ul');
          for(let i=0;i<limits.length;i++){
            const item=document.createElement('li');
            item.textContent=keys[i]+' · '+number.format(values[i])+' / '+number.format(limits[i]);
            goals.append(item);
          }
          section.append(header,goals);
          if (group === 'month') {
            const range = document.createElement('p');
            range.className = 'muted';
            range.textContent = dateFormat.formatRange(week.monthStart, week.monthEnd);
            section.append(range);
            if (completion(values, limits)) {
              const done = document.createElement('p');
              done.dataset.periodComplete = 'month';
              done.textContent = '✓ '+completionCopy[lang][1];
              section.append(done);
            }
          }
          if (group === 'day' && current.daily[0] >= limits[0]) {
            const done = document.createElement('p');
            done.textContent = dailyActionCopy[lang][1];
            section.append(done);
            dailyFocusTarget = done;
          } else if (group === 'day' && !networkDown && !current.partial) {
            const action = document.createElement('button');
            action.type = 'button';
            action.className = 'btn';
            action.dataset.missionDayAction = 'true';
            action.textContent = dailyActionCopy[lang][0];
            action.addEventListener('click', () => {
              if (account() !== id || networkDown || weekOf(new Date()).today !== week.today ||
                  document.body.dataset.screen !== 'home' || !panel.contains(action)) return;
              document.querySelector('nav [data-tab="post"]')?.click();
              if (document.body.dataset.screen !== 'post') return;
              const postHeading = document.querySelector('#post .mvSectionIntro h1');
              if (postHeading) {
                postHeading.tabIndex = -1;
                postHeading.focus({preventScroll: true});
              }
            });
            section.append(action);
            dailyFocusTarget = action;
          }
          panel.append(section);
        }
      }
      const status = networkDown ? offlineCopy[lang] : !current ? labels[5] : current.error ? labels[6] : current.partial ? labels[7] : '';
      if (status) {
        const message = document.createElement('p');
        message.setAttribute('role', 'status');
        message.textContent = status;
        panel.append(message);
      }
      if (restoreDailyFocus) {
        if (dailyFocusTarget.dataset.missionDayAction !== 'true') dailyFocusTarget.tabIndex = -1;
        dailyFocusTarget.focus({preventScroll: true});
      }
    }

    async function refresh() {
      const id = account();
      if (!id) {
        stopRollover();
        request = null;
        state = null;
        paint();
        return;
      }
      if (document.hidden || document.body.dataset.screen !== 'home') {
        stopRollover();
        return;
      }
      const now = new Date();
      scheduleRollover(now);
      if (networkDown) { paint(); return; }
      const week = weekOf(now);
      if (request?.id === id && request.today === week.today) return;
      const active = {id, today: week.today};
      const first=week.monthFirst<week.first?week.monthFirst:week.first;
      request = active;
      paint();
      let result;
      try {
        result = await window.db.from('insect_posts')
          .select('observed_at,insect_name,image_url', {count: 'exact'})
          .eq('user_id', id).gte('observed_at', first).lte('observed_at', week.today)
          .order('observed_at', {ascending: false}).limit(1000);
      } catch {
        result = null;
      }
      if (request !== active) return;
      request = null;
      if (account() !== id || weekOf(new Date()).today !== week.today) return refresh();
      const rows = result?.data;
      state = Array.isArray(rows) && !result.error
        ? {...active, values: progress(rows, week),
          daily:progress(rows,{first:week.today,today:week.today},[1]),
          monthly:progress(rows,{first:week.monthFirst,today:week.today},monthlyLimits),
          partial: result.count > rows.length}
        : {...active, error: true};
      paint();
    }

    document.addEventListener('mushiverse:home-opened', refresh);
    document.addEventListener('mushiverse:profile-account', () => {
      request = null;
      state = null;
      paint();
      void refresh();
    });
    document.addEventListener('mushiverse:language-changed', paint);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pagehide', stopRollover);
    window.addEventListener('pageshow', event => { if (event.persisted) void refresh(); });
    if (typeof MutationObserver === 'function') {
      new MutationObserver(() => {
        if (document.body.dataset.screen !== 'home') stopRollover();
      }).observe(document.body,{attributes:true,attributeFilter:['data-screen']});
    }
    window.addEventListener('offline', () => {
      networkDown = true;
      request = null; // A stalled response must not block or replace the next connected fetch.
      paint();
    });
    window.addEventListener('online', () => {
      networkDown = false;
      paint();
      return refresh();
    });
    void refresh();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
