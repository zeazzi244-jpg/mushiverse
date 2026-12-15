(() => {
  'use strict';
  // Reuse the guarded StoreKit entry. No prices, credentials or purchase calls here.
  const labels = {
    ja: ['コインショップを開く。開くだけでは購入されません','無料','購入済み'],
    en: ['Open coin shop. Opening does not make a purchase.','Free','Purchased'],
    ko: ['코인 상점 열기. 열기만 해서는 구매되지 않습니다.','무료','구매'],
    'zh-Hans': ['打开金币商店。打开不会产生购买。','免费','已购'],
    'zh-Hant': ['開啟金幣商店。開啟不會產生購買。','免費','已購'],
    es: ['Abrir la tienda de monedas. Abrirla no realiza ninguna compra.','Gratis','Compradas'],
    fr: ['Ouvrir la boutique de pièces. Aucun achat à l’ouverture.','Gratuites','Achetées'],
    de: ['Münzshop öffnen. Beim Öffnen wird nichts gekauft.','Gratis','Gekauft']
  };
  const unifiedLabels={ja:['旧端末','共通'],en:['Legacy','Unified'],ko:['기존','통합'],'zh-Hans':['旧设备','统一'],'zh-Hant':['舊裝置','統一'],es:['Antiguas','Unificadas'],fr:['Anciennes','Unifiées'],de:['Alt','Gemeinsam']};
  let entry, origin, paid, notice, freeAmount;
  function free(amount) {
    freeAmount = amount;
    const caption = by('mv77Coins')?.querySelector('.mv118CoinRow > span:last-child');
    if (caption && Number.isSafeInteger(amount)) {
      caption.textContent = (paid?.unified?(unifiedLabels[language()]||unifiedLabels.en)[0]:words()[1])+' '+amount.toLocaleString(language());
    }
  }
  const by = id => document.getElementById(id);
  const language = () => window.globalPreferredLanguage?.() || 'ja';
  const words = () => labels[language()] || labels.en;
  const holds = {
    ja:['Apple返金の精算確認中','有料ガチャは現在停止中'],
    en:['Apple refund under review','Paid draws paused'],
    ko:['Apple 환불 확인 중','유료 뽑기 일시 중지'],
    'zh-Hans':['Apple 退款核对中','付费抽卡已暂停'],
    'zh-Hant':['Apple 退款核對中','付費抽卡已暫停'],
    es:['Reembolso de Apple en revisión','Sorteos de pago pausados'],
    fr:['Remboursement Apple en cours de vérification','Tirages payants suspendus'],
    de:['Apple-Erstattung wird geprüft','Bezahlte Ziehungen pausiert']
  };
  function paidText(amount,held,enabled) {
    const status = holds[language()] || holds.en;
    const suffix = held ? status[0] : enabled ? '' : status[1];
    return words()[2]+' '+amount.toLocaleString(language())+(suffix?' · '+suffix:'');
  }
  function paint() {
    if (!entry) return;
    const [label,free,purchased] = words();
    for (const link of document.querySelectorAll('.mvShopPlus')) {
      link.lang = language();
      link.setAttribute('aria-label',label);
      link.hidden = entry.kidMode();
    }
    const total = by('mv116Paid');
    if (!total) return;
    const visible = !entry.kidMode() && paid?.owner === window.user?.id && (paid?.unified||paid?.amount > 0);
    const unified=unifiedLabels[language()]||unifiedLabels.en;
    total.hidden = !visible;
    total.textContent = visible ? (paid.unified?unified[1]:purchased)+' '+paid.amount.toLocaleString(language()) : '';
    by('mv116Free').textContent = visible ? (paid.unified?unified[0]:free)+' ' : ''; 
  }
  function install() {
    if (!entry) return;
    for (const id of ['mv116Coins','mv77Coins','mvPaidCoinBalance','mvPaidBalance']) {
      const amount = by(id);
      if (!amount || by(id+'Plus')) continue;
      const row = document.createElement('span');
      row.className = 'mvShopBalance';
      amount.before(row);
      const link = document.createElement('button');
      link.className = 'mvShopPlus';
      link.type = 'button';
      link.id = id+'Plus';
      link.textContent = '＋';
      link.setAttribute('aria-haspopup','dialog');
      if (id === 'mv116Coins') {
        const totals = document.createElement('span');
        const free = document.createElement('span');
        const total = document.createElement('span');
        free.id = 'mv116Free';
        total.id = 'mv116Paid';
        total.setAttribute('aria-live','polite');
        totals.append(free,amount,total);
        row.append(totals);
      } else row.append(amount);
      row.append(link);
      link.addEventListener('click',e=>{
        e.stopPropagation();
        if (entry.kidMode() || entry.open.disabled || origin) return;
        origin = link;
        notice.textContent = '';
        try { window.mushiverseGachaHaptic?.('light'); } catch {}
        entry.open.click();
      });
    }
    paint();
  }
  function reset() {
    origin = null;
    notice.textContent = '';
    paid = null;
    paint();
  }
  function connect(shop) {
    if (entry) return;
    entry = shop;
    notice = document.createElement('div');
    notice.id = 'mvShopNotice';
    notice.setAttribute('role','status');
    document.body.append(notice);
    install();
    // Wallet and cabinet can finish mounting after the shop.
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
    document.addEventListener('mushiverse:language-changed',()=>{
      paint();
      free(freeAmount);
    });
    document.addEventListener('mushiverse:profile-account',reset);
    new MutationObserver(()=>{if(entry.kidMode())reset();else paint();})
      .observe(document.body,{attributes:true,attributeFilter:['class']});
    const closed = () => {
      const previous = origin;
      origin = null;
      if (entry.kidMode()) return;
      if (previous?.isConnected && previous.getClientRects().length) previous.focus({preventScroll:true});
      document.dispatchEvent(new Event('mushiverse:shop-closed'));
    };
    shop.native.addListener?.('shopClosed',closed)?.catch?.(()=>{});
  }
  let timer;
  function feedback(message) {
    if(!origin || !message)return;
    origin = null;
    notice.textContent = message;
    clearTimeout(timer);
    timer=setTimeout(()=>{notice.textContent='';},5000);
  }
  function wallet(owner,amount,unified=false) {
    paid = owner && Number.isSafeInteger(amount) ? {owner,amount,unified} : null;
    free(freeAmount);
    paint();
  }
  window.mushiverseCoinLinks = Object.freeze({connect,install,feedback,wallet,free,paidText});
})();
