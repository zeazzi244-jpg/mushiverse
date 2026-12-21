/* Read-only presentation of the authenticated aggregate; never calculates or issues cards. */
(() => {
  'use strict';
  const copy = {
    ja: ['アルバセラフ','世界限定・排出終了','LR排出停止中','LR排出中','発行状況は未確認','世界限定3枚 · 発行済み {i}枚 · 残り {r}枚','共通ガチャで提供中かつ在庫がある場合、LRの基本排出率は1枚につき0.01%。'],
    en: ['ALBA SERAPH','Worldwide edition · Sold out','LR issuance paused','LR drops active','Stock unavailable','Only 3 worldwide · {i} issued · {r} remaining','When available in the unified gacha, the base LR rate is 0.01% per card while stock lasts.'],
    ko: ['알바 세라프','전 세계 한정 · 발행 종료','LR 발행 중지','LR 획득 가능','발행 현황을 확인할 수 없음','전 세계 3장 한정 · {i}장 발행 · {r}장 남음','통합 뽑기에서 제공 중이고 재고가 있으면 LR 기본 확률은 카드당 0.01%입니다.'],
    'zh-Hans': ['阿尔巴炽天使','全球限量 · 已发完','LR 暂停发行','LR 掉落开放','暂无法确认发行状态','全球限量3张 · 已发行 {i} 张 · 剩余 {r} 张','统一扭蛋开放且有库存时，LR 基础概率为每张0.01%。'],
    'zh-Hant': ['阿爾巴熾天使','全球限量 · 已發完','LR 暫停發行','LR 掉落開放','暫無法確認發行狀態','全球限量3張 · 已發行 {i} 張 · 剩餘 {r} 張','統一扭蛋開放且有庫存時，LR 基礎機率為每張0.01%。'],
    es: ['ALBA SERAPH','Edición mundial · Agotada','Emisión LR suspendida','LR disponible en el gacha','Disponibilidad no confirmada','Solo 3 en el mundo · {i} emitidas · {r} restantes','Si está disponible en el gacha unificado, la probabilidad base LR es del 0,01 % por carta hasta agotar existencias.'],
    fr: ['ALBA SERAPH','Édition mondiale · Épuisée','Émission LR suspendue','LR disponible dans le gacha','Disponibilité non confirmée','3 exemplaires au monde · {i} émis · {r} restants','Lorsqu’elle est disponible dans le gacha unifié, la probabilité de base LR est de 0,01 % par carte jusqu’à épuisement.'],
    de: ['ALBA SERAPH','Weltweite Edition · Ausverkauft','LR-Ausgabe pausiert','LR im Gacha verfügbar','Verfügbarkeit nicht bestätigt','Weltweit nur 3 · {i} ausgegeben · {r} übrig','Wenn im gemeinsamen Gacha verfügbar, beträgt die LR-Grundchance pro Karte 0,01 %, solange Vorrat reicht.']
  };
  // LR draws, when available, use part of the N allocation.
  const paidRates = {
    ja: '1枚ごとの排出率：SSR 0.1%、SR 1.9%、R 18%。残り80%はNと開催中のLRの合計です。10連でも各回の条件は同じです。特定カードの獲得は保証されません。',
    en: 'Per card: SSR 0.1%, SR 1.9%, R 18%. The remaining 80% covers N and any available LR. The same rates apply to each of ten draws. No specific card is guaranteed.',
    ko: '카드 1장당 SSR 0.1%, SR 1.9%, R 18%입니다. 나머지 80%는 N과 발행 가능한 LR을 합한 확률입니다. 10회 뽑기도 매회 같은 조건이며 특정 카드는 보장되지 않습니다.',
    'zh-Hans': '每张卡的概率：SSR 0.1%、SR 1.9%、R 18%。其余80%为N与当前可抽取的LR合计概率。十连抽每次条件相同，不保证获得特定卡牌。',
    'zh-Hant': '每張卡的機率：SSR 0.1%、SR 1.9%、R 18%。其餘80%為N與當前可抽取的LR合計機率。十連抽每次條件相同。此為機會中獎商品，消費者購買或參與活動不代表即可獲得特定商品。',
    es: 'Por carta: SSR 0,1 %, SR 1,9 %, R 18 %. El 80 % restante corresponde a N y a LR cuando está disponible. Cada una de las diez tiradas tiene las mismas probabilidades. Ninguna carta concreta está garantizada.',
    fr: 'Par carte : SSR 0,1 %, SR 1,9 %, R 18 %. Les 80 % restants couvrent N et LR si disponible. Les dix tirages suivent chacun les mêmes probabilités. Aucune carte précise n’est garantie.',
    de: 'Pro Karte: SSR 0,1 %, SR 1,9 %, R 18 %. Die übrigen 80 % entfallen auf N und auf LR, sofern verfügbar. Bei zehn Ziehungen gelten dieselben Chancen pro Ziehung. Eine bestimmte Karte ist nicht garantiert.'
  };
  const zero = {
    ja:'現在のLR排出率 0%（N枠は80%）', en:'Current LR rate: 0% (N: 80%)',
    ko:'현재 LR 확률 0% (N 80%)', 'zh-Hans':'当前 LR 概率 0%（N 为80%）',
    'zh-Hant':'目前 LR 機率 0%（N 為80%）', es:'Probabilidad LR actual: 0 % (N: 80 %)',
    fr:'Probabilité LR actuelle : 0 % (N : 80 %)', de:'Aktuelle LR-Chance: 0 % (N: 80 %)'
  };
  const eligibleN={
    ja:'その条件でNは79.99%。', en:'N is 79.99% under those conditions.',
    ko:'해당 조건에서 N은 79.99%입니다.', 'zh-Hans':'满足该条件时，N 为79.99%。',
    'zh-Hant':'符合該條件時，N 為79.99%。', es:'En esas condiciones, N es del 79,99 %.',
    fr:'Dans ces conditions, N est à 79,99 %.', de:'Unter diesen Bedingungen beträgt N 79,99 %.'
  };
  let owner, stock, receivedAt = -Infinity;
  let lastRequest = -Infinity;
  const interval = 30000;
  const screens = new Set(['collection','gacha','profile']);
  const signedIn = () => typeof window.user?.id === 'string' && window.user.id &&
    !document.body.classList.contains('mv128Kids');
  const online = () => navigator.onLine !== false;

  function current(raw) {
    if (!raw || raw.cap !== 3 || typeof raw.enabled !== 'boolean' ||
        !Number.isInteger(raw.issued) || raw.issued < 0 || raw.issued > 3 ||
        raw.remaining !== 3 - raw.issued) return null;
    return {issued:raw.issued, remaining:raw.remaining, enabled:raw.enabled};
  }

  function render() {
    const lang = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : 'ja';
    const locale = Object.hasOwn(copy, lang) ? lang : 'en';
    const [name,sold,paused,enabled,unknown,counts,odds] = copy[locale];
    const age=Date.now()-receivedAt;
    const live = signedIn() && online() && owner === window.user.id && age>=0 && age<=65000 ? stock : null;
    const state = !live ? unknown : live.remaining === 0 ? sold : live.enabled ? enabled : paused;
    const units = live ? counts.replace('{i}',String(live.issued)).replace('{r}',String(live.remaining)) : '';
    for (const node of document.querySelectorAll('[data-mv-alba-name]')) {
      node.lang = locale;
      if (node.textContent !== name) node.textContent = name;
    }
    for (const node of document.querySelectorAll('[data-mv-alba-state]')) {
      node.lang = locale;
      if (node.textContent !== state) node.textContent = state;
    }
    for (const node of document.querySelectorAll('[data-mv-alba-count]')) {
      node.lang = locale;
      node.hidden = !units;
      if (node.textContent !== units) node.textContent = units;
    }
    // Display aggregate edition capacity only: no public owner/serial guesses.
    // A fresh, same-account verified aggregate is required for the meter.
    const guide=document.querySelector('#mvAlbaGuide .mvAlbaGuideFacts');
    if(guide){
      let meter=guide.querySelector('progress.mvAlbaEditionMeter');
      if(!meter){
        meter=document.createElement('progress');
        meter.className='mvAlbaEditionMeter';
        meter.max=3;
        meter.style.width='100%';
        meter.style.accentColor='#e9d394';
        guide.append(meter);
      }
      meter.lang=locale;
      meter.hidden=!live;
      meter.value=live?.issued??0;
      meter.setAttribute('aria-label',units);
    }
    const rate = !live ? '' : live.enabled && live.remaining > 0 ? odds + ' ' + eligibleN[locale] : zero[locale];
    for (const node of document.querySelectorAll('[data-mv-alba-stock-odds]') ?? []) {
      node.lang = locale;
      node.hidden = !rate;
      if (node.textContent !== rate) node.textContent=rate;
    }
    const paid = document.querySelector('.mvAlbaPaidOdds');
    if (paid) {
      paid.lang = locale;
      if (paid.textContent !== paidRates[locale]) paid.textContent = paidRates[locale];
      let note = paid.nextElementSibling;
      if (!note?.classList.contains('mvAlbaDynamicOdds')) {
        note = document.createElement('p');
        note.className = 'mvAlbaDynamicOdds';
        note.setAttribute('role','status');
        paid.after(note);
      }
      note.lang = locale;
      const text = [state,units,rate].filter(Boolean).join(' · ');
      if (note.textContent !== text) note.textContent = text;
    }
  }

  function update(raw, account) {
    if (!signedIn() || !online() || account !== window.user.id) return;
    owner = account;
    stock = current(raw);
    receivedAt = Date.now();
    render();
  }

  function clear() {
    owner = undefined;
    stock = null;
    receivedAt = -Infinity;
    render();
  }

  function canPoll() {
    return !document.hidden && online() && signedIn() && screens.has(document.body.dataset.screen);
  }

  function request(immediate = false) {
    if (!canPoll()) return;
    if (!immediate && Date.now() - lastRequest < interval) return;
    if (typeof window.mushiverseRefreshAlbaStock !== 'function') return;
    lastRequest = Date.now();
    const account = window.user.id;
    try { void Promise.resolve(window.mushiverseRefreshAlbaStock()).catch(() => update(null, account)); }
    catch { update(null, account); }
  }

  window.mushiverseAlbaStock = Object.freeze({update,clear,render,refresh:()=>request(true)});
  let timer;
  function syncPolling() {
    if (!canPoll()) {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
      return;
    }
    if (timer !== undefined) return;
    render();
    request();
    timer = window.setInterval(() => {
      if (!canPoll()) return syncPolling();
      render();
      request();
    }, interval);
  }

  document.addEventListener('mushiverse:language-changed', render);
  document.addEventListener('mushiverse:profile-account', () => {
    if (!signedIn() || owner !== window.user.id) {
      clear();
      lastRequest = -Infinity;
    }
    syncPolling();
    request();
  });
  document.addEventListener('visibilitychange', syncPolling);
  window.addEventListener('offline', () => {
    lastRequest = -Infinity;
    clear();
    syncPolling();
  });
  window.addEventListener('online', syncPolling);
  window.addEventListener('pagehide', () => {
    window.clearInterval(timer);
    timer = undefined;
    lastRequest = -Infinity;
    clear();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) syncPolling(); });
  const navigation = new MutationObserver(syncPolling);
  navigation.observe(document.body, {attributes:true, attributeFilter:['data-screen','class']});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncPolling, {once:true});
  else syncPolling();
})();
