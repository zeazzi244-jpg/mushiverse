(() => {
  'use strict';
  let recorded = '';
  let inflight = false;
  let retry = false;
  let viewGeneration = 0;
  const key = user => 'mushiverse-usage-choice:' + user;
  const isChildMode = () => document.body.classList.contains('mv128Kids') ||
    localStorage.getItem('mushiverse-display-mode-v1') === 'kids';
  const japanDay = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Tokyo'}).format(new Date());
  const labels = {
    ja: ['利用状況の集計に協力する', '同意すると、利用した日をアカウントにつき1日1回記録します。端末の識別情報は送りません。', '記録は35日分を保存します。同意を外すと、記録の削除を試みます。', '削除を確認できませんでした。通信が戻ると再試行します。'],
    en: ['Share daily usage', 'If you opt in, we record each day you use the app once per account. No device identifiers are sent.', 'Records are retained for 35 days. Turning this off requests deletion.', 'Deletion could not be confirmed. We will retry when connected.'],
    ko: ['일별 이용 통계 공유', '동의하면 계정당 하루 한 번 이용일을 기록합니다. 기기 식별자는 전송하지 않습니다.', '기록은 35일간 보관됩니다. 해제하면 삭제가 요청됩니다.', '삭제를 확인하지 못했습니다. 연결 후 다시 시도합니다.'],
    'zh-Hans': ['共享每日使用统计', '同意后每个账号每天仅记录一次使用日期。不会发送设备标识。', '记录保留35天。关闭后将请求删除。', '尚未确认删除。联网后将重试。'],
    'zh-Hant': ['共享每日使用統計', '同意後每個帳號每天只記錄一次使用日期。不會傳送裝置識別碼。', '紀錄保留35天。關閉後將要求刪除。', '尚未確認刪除。恢復連線後將重試。'],
    es: ['Compartir uso diario', 'Con tu permiso, registramos una vez al día el uso por cuenta. No enviamos identificadores del dispositivo.', 'Los registros se conservan 35 días. Desactivar solicita su eliminación.', 'No se confirmó la eliminación. Se reintentará al conectar.'],
    fr: ['Partager l’activité quotidienne', 'Avec votre accord, nous enregistrons un jour d’activité par compte. Aucun identifiant d’appareil n’est transmis.', 'Les données sont conservées 35 jours. Désactiver demande leur effacement.', 'Effacement non confirmé. Nouvel essai à la reconnexion.'],
    de: ['Tägliche Nutzung teilen', 'Mit Zustimmung erfassen wir einen Nutzungstag pro Konto. Gerätekennungen werden nicht gesendet.', 'Die Daten bleiben 35 Tage gespeichert. Ausschalten fordert die Löschung an.', 'Löschung nicht bestätigt. Erneuter Versuch bei Verbindung.']
  };
  function copy() {
    const lang = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : 'ja';
    return labels[lang] ?? labels.en;
  }
  async function send() {
    const account = window.user?.id;
    if (!account || document.hidden || !navigator.onLine) return;
    if (inflight) { retry=true; return; }
    try {
      const choice = localStorage.getItem(key(account));
      const current = account + ':' + japanDay();
      if (choice !== 'erase' && (isChildMode() || !['yes','allow'].includes(choice) || recorded === current)) return;
      inflight = true;
      try {
        const {data:auth} = await window.db.auth.getSession();
        if (window.user?.id !== account || auth?.session?.user?.id !== account || localStorage.getItem(key(account)) !== choice) return;
        if (choice !== 'erase' && (document.hidden || isChildMode())) return;
        if (choice === 'allow' || choice === 'erase') {
          const {data,error} = await window.db.rpc('set_mushiverse_activity_consent',{p_allowed:choice==='allow'});
          if (window.user?.id !== account || localStorage.getItem(key(account)) !== choice) return;
          if (!error && data===true) {
            localStorage.setItem(key(account),choice==='allow'?'yes':'no');
            retry=choice==='allow';
          }
          return;
        }
        const {data,error} = await window.db.rpc('record_mushiverse_activity_day');
        if (window.user?.id===account && localStorage.getItem(key(account))==='yes' && data===true && !error) recorded=current;
      } finally {
        inflight=false;
        if(retry){retry=false;queueMicrotask(()=>void send());}
      }
    } catch { /* Offline and storage restrictions must not affect the app. */ }
  }
  async function refresh() {
    const generation = ++viewGeneration;
    const target = document.getElementById('appSettings');
    if (!target) return;
    let pane = document.getElementById('mvActivityChoice');
    if (!pane) {
      pane = document.createElement('section');
      pane.id = 'mvActivityChoice';
      pane.className = 'panel';
      target.after(pane);
    }
    const account = window.user?.id;
    pane.hidden = true;
    pane.replaceChildren();
    if (!account) return;
    try {
      if (localStorage.getItem(key(account)) === 'erase') await send();
      if (generation !== viewGeneration || window.user?.id !== account || isChildMode() || document.hidden) return;
      const stored = localStorage.getItem(key(account));
      let data;
      if (navigator.onLine) {
        const {data:auth} = await window.db.auth.getSession();
        if (generation !== viewGeneration || window.user?.id !== account || auth?.session?.user?.id !== account) return;
        const response = await window.db.rpc('mushiverse_activity_preferences');
        if (response.error || generation !== viewGeneration || window.user?.id !== account || isChildMode()) return;
        data=response.data;
        if (!['allow','erase'].includes(stored)) localStorage.setItem(key(account),data.allowed?'yes':'no');
      } else {
        // Existing consent can still be withdrawn while offline.
        data={available:false,allowed:stored==='yes'||stored==='allow'};
      }
      if (!data?.available && !data?.allowed && stored !== 'erase') return;
      const [title,info,retention,pending] = copy();
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = (data.allowed && stored !== 'erase') || (stored === 'allow' && data.available);
      checkbox.disabled = !data.available && !checkbox.checked;
      const label = document.createElement('label');
      label.append(checkbox,' '+title);
      const explanation = document.createElement('p');
      explanation.textContent = info+' '+retention;
      const status = document.createElement('p');
      status.setAttribute('role','status');
      const update = () => {
        if (generation !== viewGeneration || window.user?.id !== account) return;
        status.textContent = localStorage.getItem(key(account)) === 'erase' ? pending : '';
      };
      checkbox.addEventListener('change',async () => {
        if (generation !== viewGeneration || window.user?.id !== account) return;
        try {
          if (checkbox.checked && !data.available) { checkbox.checked=false; return; }
          localStorage.setItem(key(account),checkbox.checked?'allow':'erase');
          recorded='';
          checkbox.disabled=true;
          await send();
          if (generation === viewGeneration) void refresh();
        } catch { checkbox.checked=false; checkbox.disabled=false; }
      });
      pane.append(label,explanation,status);
      pane.hidden=false;
      update();
      if (data.available) void send().then(update).catch(()=>{});
    } catch { if (generation === viewGeneration) pane.hidden=true; }
  }
  for (const event of ['DOMContentLoaded','mushiverse:profile-account','mushiverse:language-changed']) document.addEventListener(event,refresh);
  for (const event of ['pageshow','online']) window.addEventListener(event,refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  if(document.readyState!=='loading')refresh();
})();
