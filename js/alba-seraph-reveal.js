/* Presentation only. The wallet supplies a freshly validated, authenticated server receipt. */
(() => {
  'use strict';
  const name = 'ALBA SERAPH';
  const artwork = new URL('../assets/cards/albaseraph.webp', document.currentScript.src).href;
  const cabinetArt = new URL('../assets/gacha/forest-machine.webp', document.currentScript.src).href;
  const confirmation = {
    ja:'LR確定！', en:'LR confirmed!', ko:'LR 확정!', 'zh-Hans':'LR已确定！', 'zh-Hant':'LR已確定！',
    es:'¡LR confirmado!', fr:'LR confirmé !', de:'LR bestätigt!'
  };
  const copy = {
    ja: ['アルバセラフ','神話級への昇格','演出をスキップ','閉じる','世界限定3枚','シリアル'],
    en: ['ALBA SERAPH','Ascension to Legendary Rare','Skip animation','Close','Only 3 worldwide','Serial'],
    ko: ['알바 세라프','신화 등급 승급','연출 건너뛰기','닫기','전 세계 3장 한정','일련번호'],
    'zh-Hans': ['阿尔巴炽天使','晋升神话稀有','跳过动画','关闭','全球限量3张','序列号'],
    'zh-Hant': ['阿爾巴熾天使','晉升神話稀有','略過動畫','關閉','全球限量3張','序號'],
    es: ['ALBA SERAPH','Ascenso a rareza legendaria','Saltar animación','Cerrar','Solo 3 en el mundo','Número de serie'],
    fr: ['ALBA SERAPH','Ascension au rang légendaire','Passer l’animation','Fermer','3 exemplaires dans le monde','Numéro de série'],
    de: ['ALBA SERAPH','Aufstieg zur legendären Stufe','Animation überspringen','Schließen','Weltweit nur 3 Exemplare','Seriennummer']
  };
  const seen = new Set();
  let active;

  function serialsFrom(receipt) {
    if (receipt?.ok !== true || receipt.replayed !== false ||
        typeof receipt.draw_id !== 'string' || !receipt.draw_id ||
        !Array.isArray(receipt.results) || ![1, 10].includes(receipt.results.length)) return [];
    const cards = receipt.results.filter(card => card?.rarity === 'LR');
    const editions = cards.map(card => card.edition);
    if (cards.some(card => card.card_id !== 101) ||
        editions.some(n => !Number.isInteger(n) || n < 1 || n > 3) ||
        new Set(editions).size !== editions.length) return [];
    return editions.map(n => String(n).padStart(3, '0') + '/003');
  }

  function currentOwner(owner) {
    return typeof owner === 'string' && owner !== '' && window.user?.id === owner &&
      !document.body.classList.contains('mv128Kids');
  }

  function quiet() {
    return document.hidden || document.body.classList.contains('forceReduce') ||
      document.body.classList.contains('mvGachaEco') ||
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function show(receipt, owner) {
    const serials = serialsFrom(receipt);
    if (!serials.length || !currentOwner(owner) || active || seen.has(receipt.draw_id)) return false;
    const chosen = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : 'ja';
    const locale = Object.hasOwn(copy, chosen) ? chosen : 'en';
    const [localName, ascension, skip, closeText, limited, serialText] = copy[locale];
    const origin = document.activeElement;
    const dialog = element('dialog', 'mvAlbaRevealDialog');
    if (typeof dialog.showModal !== 'function') return false;
    const useMotion = !quiet();
    dialog.lang = locale;
    dialog.dataset.mode = useMotion ? 'cinema' : 'still';
    dialog.setAttribute('aria-labelledby', 'mvAlbaRevealTitle');

    const scene = element('div', 'mvAlbaRevealScene');
    scene.setAttribute('aria-hidden', 'true');
    for (const className of ['mvAlbaRevealRing','mvAlbaRevealSparks']) {
      scene.append(element('span', className));
    }
    const heading = element('h2', 'mvAlbaRevealTitle', name);
    heading.id = 'mvAlbaRevealTitle';
    heading.lang = 'en';
    const subtitle = element('p', 'mvAlbaRevealSubtitle', localName === name ? ascension : localName + ' · ' + ascension);
    const rank = element('p', 'mvAlbaRevealRank', confirmation[locale]);
    rank.id = 'mvAlbaRevealConfirmation';
    dialog.setAttribute('aria-describedby', rank.id);
    const cabinet = element('div', 'mvAlbaRevealMachine');
    cabinet.setAttribute('aria-hidden', 'true');
    cabinet.hidden = !useMotion;
    scene.hidden = !useMotion;
    if (useMotion) {
      const art = element('img');
      art.src = cabinetArt;
      art.alt = '';
      art.width = 720;
      art.height = 720;
      const capsule = element('span', 'mvAlbaRevealCapsule');
      capsule.setAttribute('aria-hidden', 'true');
      cabinet.append(art, capsule);
    }

    const card = element('figure', 'mvAlbaRevealCard');
    const img = element('img');
    img.src = artwork;
    img.alt = localName;
    img.width = 768;
    img.height = 1152;
    img.decoding = 'async';
    const badge = element('span', 'mvAlbaRevealBadge', 'LR');
    badge.setAttribute('aria-hidden','true');
    card.append(img, badge);
    const details = element('p', 'mvAlbaRevealSerial');
    details.setAttribute('role','status');
    const button = element('button', 'mvAlbaRevealButton', useMotion ? skip : closeText);
    button.type = 'button';
    card.hidden = true;
    dialog.append(scene, heading, subtitle, rank, cabinet, card, details, button);
    let timer, hapticTimer, revealed = false, finished = false, confirmedEffect = false;
    function dismiss() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      clearTimeout(hapticTimer);
      active = undefined;
      dialog.remove();
      document.dispatchEvent(new Event('mushiverse:gacha-audio-close'));
      if (origin?.isConnected && currentOwner(owner) && !document.hidden) origin.focus({preventScroll:true});
    }
    function finish(skipped=false) {
      if (finished || revealed) return;
      if (!currentOwner(owner)) { dialog.close(); dismiss(); return; }
      revealed = true;
      clearTimeout(timer);
      dialog.classList.add('is-revealed');
      scene.hidden = true;
      cabinet.hidden = true;
      card.hidden = false;
      details.textContent = limited + ' · ' + serialText + ' ' + serials.join(' / ');
      button.textContent = closeText;
      if (useMotion && !quiet()) {
        window.mushiverseGachaHaptic?.('heavy');
        // The native bridge ignores impacts within 180ms; leave room for the light echo.
        hapticTimer = setTimeout(()=>{
          if(!finished && currentOwner(owner) && !quiet()) window.mushiverseGachaHaptic?.('light');
        },225);
        if(!confirmedEffect)document.dispatchEvent(new Event('mushiverse:gacha-audio-start'));
        document.dispatchEvent(new CustomEvent('mushiverse:rarity-reveal',{detail:{rarity:'LR',count:receipt.results.length,confirmedEffect,skipped:skipped===true}}));
      }
    }
    dialog.addEventListener('close', dismiss, {once:true});
    button.addEventListener('click', () => { if (revealed) dialog.close(); else finish(true); });
    document.body.append(dialog);
    try { dialog.showModal(); }
    catch { dialog.remove(); return false; }
    active = {owner, close: () => { dialog.close(); dismiss(); }};
    seen.add(receipt.draw_id);
    if (seen.size > 32) seen.delete(seen.values().next().value);
    button.focus();
    // Only a currently authenticated, freshly validated LR receipt reaches
    // this point. Opening the role never changes serials or card ownership.
    if(useMotion&&!quiet()&&currentOwner(owner))try{
      const role=window.mushiverseCreateConfirmMechanism?.('LR');
      if(role){
        cabinet.append(role);
        if(window.mushiverseOpenConfirmMechanism?.(role)===true){
          confirmedEffect=true;
          document.dispatchEvent(new Event('mushiverse:gacha-audio-start'));
          document.dispatchEvent(new CustomEvent('mushiverse:gacha-confirmed-high-rarity',{detail:{rarity:'LR',count:receipt.results.length}}));
        }else role.remove();
      }
    }catch{/* Optional role must not hide the validated card. */}
    if (useMotion) timer = setTimeout(finish, 2200);
    else finish();
    return true;
  }

  document.addEventListener('mushiverse:profile-account', () => {
    if (active && !currentOwner(active.owner)) active.close();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) active?.close(); });
  window.addEventListener('pagehide', () => active?.close());
  window.mushiverseShowAlbaSeraph = show;
})();
