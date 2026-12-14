(() => {
  'use strict';
  const SERVICE = 'paid-gacha-wallet';
  const STORAGE = 'mushiverse-paid-draw-pending:';
  const byID = id => document.getElementById(id);
  const kids = () => document.body.classList.contains('mv128Kids') ||
    localStorage.getItem('mushiverse-display-mode-v1') === 'kids';
  let busy = false, account = '', balance = 0, page = 0, hasMore = false, draws = [], drawsEnabled = false, refundHeld = false;

  let accountEpoch = 0;
  let legendaryDialog;
  let refreshAfterSwitch = false;
  let stockRequest;
  function resetAccountView() {
    stockRequest=null;
    try { window.mushiverseAlbaStock?.clear(); } catch { /* Optional view. */ }
    account=''; balance=0; draws=[]; page=0; hasMore=false; drawsEnabled=false; refundHeld=false;
    if(legendaryDialog?.open)legendaryDialog.close();
    legendaryDialog?.replaceChildren();
    byID('mvPaidCoinHistory')?.replaceChildren();
    message('');
    render();
  }
  const isCurrent = (id, epoch) => epoch === accountEpoch && window.user?.id === id && !kids();
  function finishRequest() {
    busy=false;
    render();
    if(refreshAfterSwitch) {
      refreshAfterSwitch=false;
      void refresh();
    }
  }

  function pendingKey() { return STORAGE + account; }
  function pendingRead() {
    const key = pendingKey();
    const saved = localStorage.getItem(key);
    if (saved !== null) return JSON.parse(saved);
    const legacy = sessionStorage.getItem(key);
    if (legacy === null) return null;
    const pending = JSON.parse(legacy);
    localStorage.setItem(key, legacy);
    sessionStorage.removeItem(key);
    return pending;
  }
  function pendingSave(value) {
    const key = pendingKey();
    if (value) localStorage.setItem(key, JSON.stringify({id:value.id, count:value.count}));
    else {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  }
  const message = text => { const node = byID('mvPaidCoinMessage'); if (node) node.textContent = text; };

  async function sessionUser() {
    if (!window.db?.auth?.getSession || kids()) return null;
    const {data,error} = await window.db.auth.getSession();
    if(error || !data?.session?.user?.id || !data.session.access_token ||
       window.user?.id !== data.session.user.id) return null;
    return data.session.user;
  }

  async function invoke(body) {
    if (!window.db?.functions?.invoke) throw Error('課金サーバーに接続できません');
    const {data,error} = await window.db.functions.invoke(SERVICE, {body});
    if (error || !data) throw Error('通信に失敗しました。もう一度お試しください。');
    return data;
  }

  function showLegendary(edition, receipt, issuedAt) {
    if (!legendaryDialog) {
      legendaryDialog=document.createElement('dialog');
      legendaryDialog.className='mvLegendaryCertificate';
      legendaryDialog.setAttribute('aria-label','アルバセラフ所有証明');
      document.body.append(legendaryDialog);
    }
    if(legendaryDialog.open)return;
    const close=document.createElement('button');
    close.type='button';close.textContent='閉じる';
    close.addEventListener('click',()=>legendaryDialog.close());
    const name='創世の白蝶・アルバセラフ';
    const heading=document.createElement('h2');heading.textContent=name;
    const details=document.createElement('p');
    details.textContent='世界限定 3枚 · シリアル '+String(edition).padStart(3,'0')+'/003';
    const record=document.createElement('p');
    record.textContent='取得記録 '+receipt+(issuedAt?' · '+issuedAt:'');
    legendaryDialog.replaceChildren(close,heading,details,window.mushiverseCardArt(name,'LR',true),record);
    legendaryDialog.showModal();
    close.focus();
  }

  const certificateLabels = {
    ja:'自分の所有証明', en:'My ownership certificate', ko:'내 소유 증명서',
    'zh-Hans':'我的持有证明', 'zh-Hant':'我的持有證明', es:'Mi certificado de propiedad',
    fr:'Mon certificat de propriété', de:'Mein Eigentumsnachweis'
  };
  const receiptId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

  // Only use receipts from the rechecked, current account's server status response.
  function catalogueCertificates(history) {
    const proofs = new Map(), ambiguous = new Set();
    for (const row of history) {
      if (typeof row?.draw_id !== 'string' || !receiptId.test(row.draw_id) || !Array.isArray(row.results)) continue;
      for (const card of row.results) {
        const edition = card?.edition;
        if (card?.card_id !== 101 || card.rarity !== 'LR' ||
            !Number.isInteger(edition) || edition < 1 || edition > 3) continue;
        if (proofs.has(edition) && proofs.get(edition).id !== row.draw_id) ambiguous.add(edition);
        const date = typeof row.created_at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(row.created_at)
          ? row.created_at.slice(0,10) : '';
        proofs.set(edition,{edition,id:row.draw_id,date});
      }
    }
    return [...proofs.values()].filter(proof=>!ambiguous.has(proof.edition)).sort((a,b)=>a.edition-b.edition);
  }

  const heritageCopy={
    ja:['神話の継承者','マイページに展示する（自分だけ）'],
    en:['Heir of Myth','Show on My Page (only you)'],
    ko:['신화의 계승자','마이페이지에 전시 (나만 보기)'],
    'zh-Hans':['神话的继承者','在我的页面展示（仅自己可见）'],
    'zh-Hant':['神話的繼承者','在我的頁面展示（僅自己可見）'],
    es:['Heredero del mito','Mostrar en Mi página (solo tú)'],
    fr:['Héritier du mythe','Afficher sur Ma page (vous uniquement)'],
    de:['Erbe des Mythos','Auf meiner Seite zeigen (nur für dich)']
  };

  let showcase, showcaseContext;
  function showcasePreference(owner, next) {
    try {
      const key='mushiverse-lr-showcase:'+owner;
      if(next!==undefined) localStorage.setItem(key,next?'1':'0');
      return localStorage.getItem(key)==='1';
    } catch { return false; }
  }

  function renderShowcase(owner,epoch,proofs,locale) {
    const host=byID('profile');
    if(!owner || !proofs.length || !host) {
      showcaseContext=null;
      showcase?.replaceChildren();
      if(showcase) showcase.hidden=true;
      return;
    }
    const [title,label]=heritageCopy[locale]??heritageCopy.en;
    const shown=showcasePreference(owner);
    if(!showcase || showcase.parentElement!==host) {
      showcase=document.createElement('section');
      showcase.className='mvLRShowcase';
      host.append(showcase);
    }
    const renderKey=JSON.stringify([owner,epoch,locale,shown]);
    if(showcaseContext===renderKey && !showcase.hidden) return;
    showcaseContext=renderKey;
    const display=document.createElement('div');
    display.className='mvLRPlatinum';
    display.hidden=!shown;
    if(shown) {
      const mark=document.createElement('strong');
      mark.textContent=title;
      const art=window.mushiverseCardArt?.('創世の白蝶・アルバセラフ','LR',true);
      display.append(mark);
      if(art instanceof Element) display.append(art);
    }
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.textContent=label;
    toggle.setAttribute('aria-pressed',String(shown));
    toggle.addEventListener('click',()=>{
      const current=catalogueCertificates(draws);
      if(account!==owner || !isCurrent(owner,epoch) || !current.length) return;
      showcasePreference(owner,!showcasePreference(owner));
      renderShowcase(owner,epoch,current,locale);
      showcase.querySelector('button')?.focus();
    });
    showcase.replaceChildren(display,toggle);
    showcase.hidden=false;
  }

  let catalogueProofs;
  function renderCatalogueProofs() {
    const owner=account, epoch=accountEpoch;
    const proofs=owner && isCurrent(owner,epoch) ? catalogueCertificates(draws) : [];
    const preference=typeof globalPreferredLanguage==='function' ? globalPreferredLanguage() : 'ja';
    const locale=Object.hasOwn(heritageCopy,preference) ? preference : 'en';
    renderShowcase(owner,epoch,proofs,locale);
    if (!proofs.length) {
      catalogueProofs?.replaceChildren();
      if (catalogueProofs) catalogueProofs.hidden=true;
      return;
    }
    const catalogue=document.querySelector('#collection .mvAlbaseraph');
    if (!catalogue) return;
    if (!catalogueProofs || catalogueProofs.parentElement!==catalogue) {
      catalogueProofs=document.createElement('div');
      catalogueProofs.className='mvLROwnerProofs mvLRPlatinum';
      catalogue.append(catalogueProofs);
    }
    const label=certificateLabels[locale];
    const mark=document.createElement('strong');
    mark.textContent=heritageCopy[locale][0];
    catalogueProofs.replaceChildren(mark,...proofs.map(({edition,id,date})=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=label+' · '+String(edition).padStart(3,'0')+'/003';
      button.addEventListener('click',()=>{
        if (account===owner && isCurrent(owner,epoch) &&
            catalogueCertificates(draws).some(proof=>proof.edition===edition && proof.id===id)) {
          showLegendary(edition,id,date);
        }
      });
      return button;
    }));
    catalogueProofs.hidden=false;
  }

  function cardElement(card, draw) {
    const id = Number(card?.card_id);
    const rarity = String(card?.rarity || 'N');
    const roster = window.mushiverseClassicCards || [];
    const isLR = id === 101 && rarity === 'LR';
    const edition = card?.edition;
    const validEdition = Number.isInteger(edition) && edition >= 1 && edition <= 3;
    const name = isLR ? (validEdition ? '創世の白蝶・アルバセラフ' : undefined) : roster[id-1]?.name;
    const row = document.createElement('li');
    row.className = 'mvPaidCoinCard';
    if (!name || (rarity === 'LR' && !isLR) || !['N','R','SR','SSR','LR'].includes(rarity)) {
      row.textContent = 'カード情報を取得できません';
      return row;
    }
    const art = window.mushiverseCardArt?.(name,rarity);
    if (art instanceof Element) row.append(art);
    const label = document.createElement('span');
    label.textContent = '['+rarity+'] '+name+(isLR ? ' · #'+String(edition).padStart(3,'0')+' / 003' : '');
    row.append(label);
    if(isLR && typeof draw?.draw_id==='string'){
      const owner=account;
      const proof=document.createElement('button');
      proof.type='button';proof.textContent='シリアルと取得記録を見る';
      proof.addEventListener('click',()=>{
        if(owner===account && window.user?.id===owner && !kids())showLegendary(edition,draw.draw_id,draw.created_at?.slice(0,10));
      });
      row.append(proof);
    }
    return row;
  }

  const walletCopy = {
    ja: ['購入コイン専用ガチャ','無料コインとは別に、1回50コイン、10回450コインを使います。','購入コイン','Apple返金の精算確認中','有料ガチャは現在停止中','1回引く','10回引く','未完了の有料ガチャを再確認','購入コイン残高を更新','過去の有料カードをもっと見る','有料ガチャの獲得カードはまだありません。'],
    en: ['Purchased coin draws','One draw costs 50 purchased coins and ten cost 450. Free coins are separate.','purchased coins','Apple refund under review','Paid draws paused','Draw once','Draw ten','Check unfinished draw','Refresh balance','Show earlier cards','No cards from paid draws yet.'],
    ko: ['유료 코인 뽑기','무료 코인과 별도로 1회에 50코인, 10회에 450코인을 사용합니다.','유료 코인','Apple 환불 확인 중','유료 뽑기 일시 중지','1회 뽑기','10회 뽑기','미완료 뽑기 확인','잔액 새로고침','이전 카드 보기','유료 뽑기로 얻은 카드가 없습니다.'],
    'zh-Hans': ['付费金币抽卡','付费金币与免费金币分开计算。单抽50金币，十连抽450金币。','付费金币','正在核对 Apple 退款','付费抽卡已暂停','单抽','十连抽','查看未完成的抽卡','刷新余额','查看更多卡牌','尚未通过付费抽卡获得卡牌。'],
    'zh-Hant': ['付費金幣抽卡','付費金幣與免費金幣分開計算。單抽50金幣，十連抽450金幣。','付費金幣','正在核對 Apple 退款','付費抽卡已暫停','單抽','十連抽','查看未完成的抽卡','更新餘額','查看更多卡牌','尚未透過付費抽卡獲得卡牌。'],
    es: ['Tiradas con monedas compradas','Una tirada cuesta 50 monedas compradas y diez cuestan 450. Las gratuitas se contabilizan aparte.','monedas compradas','Reembolso de Apple en revisión','Tiradas de pago en pausa','Una tirada','Diez tiradas','Revisar tirada pendiente','Actualizar saldo','Ver cartas anteriores','Aún no hay cartas de pago.'],
    fr: ['Tirages avec pièces achetées','Un tirage coûte 50 pièces achetées et dix coûtent 450 pièces. Les pièces gratuites sont séparées.','pièces achetées','Remboursement Apple en cours de vérification','Tirages payants suspendus','Un tirage','Dix tirages','Vérifier le tirage en attente','Actualiser le solde','Voir les cartes précédentes','Aucune carte de tirage payant.'],
    de: ['Ziehungen mit gekauften Münzen','Eine Ziehung kostet 50 gekaufte Münzen, zehn kosten 450. Gratis-Münzen zählen separat.','gekaufte Münzen','Apple-Erstattung wird geprüft','Bezahlte Ziehungen pausiert','Eine Ziehung','Zehn Ziehungen','Offene Ziehung prüfen','Guthaben aktualisieren','Frühere Karten anzeigen','Noch keine Karten aus bezahlten Ziehungen.']
  };

  function render() {
    renderCatalogueProofs();
    const panel = byID('mvPaidCoinPanel'); if (!panel) return;
    panel.hidden = !account || !isCurrent(account,accountEpoch);
    window.mushiverseCoinLinks?.wallet(panel.hidden?null:account,balance);
    if (panel.hidden) return;
    const preferred = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : 'ja';
    const lang = Object.hasOwn(walletCopy, preferred) ? preferred : 'en';
    const [title, intro, coins, held, paused, single, ten, retry, refreshLabel, more, empty] = walletCopy[lang];
    panel.setAttribute('aria-label', title);
    const heading = byID('mvPaidTitle');
    if (heading) heading.textContent = title;
    const description = byID('mvPaidIntro');
    if (description) description.textContent = intro;
    const state = refundHeld ? held : drawsEnabled ? '' : paused;
    byID('mvPaidCoinBalance').textContent = balance.toLocaleString(lang) + ' ' + coins + (state ? ' · ' + state : '');
    byID('mvPaidCoinSingle').textContent = single + ' · 50';
    byID('mvPaidCoinTen').textContent = ten + ' · 450';
    byID('mvPaidCoinRetry').textContent = retry;
    byID('mvPaidCoinRefresh').textContent = refreshLabel;
    byID('mvPaidCoinMore').textContent = more;
    let pending, storageFailed = false;
    try { pending = pendingRead(); }
    catch { storageFailed = true; message('未完了の抽選を読み込めません。アプリを開き直してください。'); }
    byID('mvPaidCoinSingle').disabled = !drawsEnabled || busy || balance < 50 || storageFailed || !!pending;
    byID('mvPaidCoinTen').disabled = !drawsEnabled || busy || balance < 450 || storageFailed || !!pending;
    byID('mvPaidCoinRetry').hidden = !pending;
    byID('mvPaidCoinRetry').disabled = busy || storageFailed;
    byID('mvPaidCoinMore').hidden = !hasMore;
    const list = byID('mvPaidCoinHistory');
    list.replaceChildren();
    let count = 0;
    for (const draw of draws) {
      for (const result of Array.isArray(draw.results) ? draw.results : []) {
        if (++count > 300) break;
        list.append(cardElement(result,draw));
      }
      if(count > 300)break;
    }
    if(!list.children.length){
      const li = document.createElement('li'); li.textContent=empty; list.append(li);
    }
  }

  async function refresh(reset=true) {
    if (busy) return;
    const epoch=accountEpoch;
    const user=await sessionUser();
    if (busy || epoch!==accountEpoch) return;
    if(!user) { resetAccountView(); return; }
    if(!isCurrent(user.id,epoch)) return;
    if(account !== user.id) { account=user.id; balance=0; draws=[]; drawsEnabled=false; refundHeld=false; page=0; reset=true; }
    busy=true; render();
    try {
      const requestPage=reset?0:page+1;
      const result=await invoke({action:'status',page:requestPage});
      if(!result.ok || !Number.isSafeInteger(result.balance) || result.balance<0 || !Array.isArray(result.draws))
        throw Error('残高情報を確認できませんでした。');
      // Never show one user's wallet after an asynchronous account switch.
      if((await sessionUser())?.id!==user.id || !isCurrent(user.id,epoch)) return;
      balance=result.balance;
      drawsEnabled=result.draws_enabled===true;
      refundHeld=result.refund_reconciliation_required===true;
      draws=reset?result.draws:[...draws,...result.draws];
      page=requestPage; hasMore=result.has_more===true;
      const pending=pendingRead();
      if(pending && draws.some(row=>row.draw_id===pending.id)) pendingSave(null);
      message(refundHeld
        ? 'Appleの返金を確認しました。購入コインの精算が必要なため、有料ガチャは一時停止しています。獲得カードと履歴は残ります。'
        : drawsEnabled
          ? '購入コインはサーバーで管理されます。無料コインとは別残高です。'
          : '購入コインの残高と獲得履歴は確認できます。有料ガチャは現在停止中です。');
    } catch(error) { if(isCurrent(user.id,epoch))message(error?.message || '残高情報を取得できませんでした。'); }
    finally { finishRequest(); }
  }

  window.mushiverseRefreshAlbaStock=async()=>{
    const owner=account, epoch=accountEpoch;
    if(busy || stockRequest || !owner || !isCurrent(owner,epoch)) return;
    const request={};
    stockRequest=request;
    const isFresh=()=>stockRequest===request && account===owner && isCurrent(owner,epoch);
    try {
      if((await sessionUser())?.id!==owner || !isFresh() || busy) return;
      const result=await invoke({action:'legendary_status'});
      if((await sessionUser())?.id!==owner || !isFresh()) return;
      window.mushiverseAlbaStock?.update(result.ok===true ? result.legendary : null,owner);
    } catch {
      if(isFresh()) window.mushiverseAlbaStock?.update(null,owner);
    }
    finally { if(stockRequest===request) stockRequest=null; }
  };

  async function draw(count, retry=false) {
    if(busy || kids() || !account || (!drawsEnabled && !retry)) return;
    const epoch=accountEpoch;
    const user=await sessionUser();
    if(busy || epoch!==accountEpoch) return;
    if(!user || user.id!==account || !isCurrent(user.id,epoch)) { resetAccountView();return; }
    let pending;
    try { pending=pendingRead(); } catch { message('未完了の抽選を確認できません。アプリを開き直してください。'); return; }
    if(pending && !retry) { message('未確認の購入コインガチャがあります。再確認を押してください。');render();return; }
    if(!pending && retry) { await refresh(); return; }
    if(!pending) {
      if(!window.crypto?.randomUUID) { message('安全な抽選IDを生成できませんでした。');return; }
      pending={id:window.crypto.randomUUID(),count};
      try { pendingSave(pending); } catch { message('抽選IDを保存できません。もう一度お試しください。'); return; }
    }
    if(![1,10].includes(pending.count) || typeof pending.id!=='string') { pendingSave(null);return; }
    busy=true;render();
    try {
      const receipt=await invoke(retry && !drawsEnabled
        ? {action:'receipt',draw_id:pending.id}
        : {action:'draw',draw_id:pending.id,count:pending.count});
      if ((await sessionUser())?.id !== user.id || account !== user.id || !isCurrent(user.id,epoch)) return;
      if(receipt.error==='draw_receipt_not_found') {
        message('確定した抽選結果はまだありません。再確認は残高を消費しません。');
        return;
      }
      if(receipt.error==='insufficient_balance') {
        pendingSave(null); message('購入コインが不足しています。'); return;
      }
      if(!receipt.ok || receipt.draw_id!==pending.id || !Array.isArray(receipt.results) ||
          receipt.results.length!==pending.count || !Number.isSafeInteger(receipt.balance))
        throw Error('抽選結果の確認に失敗しました。同じ抽選IDで再確認してください。');
      // Always recover from the server ledger, never fabricate paid cards locally.
      pendingSave(null);
      balance=receipt.balance;
      if (!retry && receipt.replayed === false) {
        try { window.mushiverseShowAlbaSeraph?.(receipt, user.id); }
        catch { /* An optional animation must not affect a settled draw. */ }
      }
      message('購入コインガチャ '+pending.count+'回の結果を確認しました。');
    } catch(error) {
      if(isCurrent(user.id,epoch))message(error?.message || '結果を確認できませんでした。再確認してください。');
    } finally { finishRequest(); }
    if(isCurrent(user.id,epoch)) {
      await refresh();
      if(isCurrent(user.id,epoch)) window.mushiverseAlbaStock?.refresh?.();
    }
  }

  function mount() {
    const gacha = byID('gacha');
    if (!gacha || byID('mvPaidCoinPanel')) return;
    const panel = document.createElement('section');
    panel.id='mvPaidCoinPanel'; panel.hidden=true;
    panel.setAttribute('aria-label','購入コイン専用ガチャ');
    const heading=document.createElement('h2');heading.id='mvPaidTitle';heading.textContent='購入コイン専用ガチャ';
    const intro=document.createElement('p');intro.id='mvPaidIntro';intro.textContent='購入コインは無料コインと別管理です。1回50コイン、10回450コイン。抽選と残高の減算はサーバーが行います。';
    const odds=document.createElement('p');
    odds.className='mvAlbaPaidOdds';
    odds.textContent='1枚ごとの排出率：SSR 0.1%、SR 1.9%、R 18%。残り80%はN枠です。10回とも同じ条件です。';
    const amount=document.createElement('strong');amount.id='mvPaidCoinBalance';
    const actions=document.createElement('div');actions.className='mvPaidCoinActions';
    const make=(id,label,handler)=>{
      const btn=document.createElement('button');btn.type='button';btn.id=id;btn.textContent=label;
      btn.addEventListener('click',handler);actions.append(btn);return btn;
    };
    make('mvPaidCoinSingle','1回引く · 50コイン',()=>draw(1));
    make('mvPaidCoinTen','10回引く · 450コイン',()=>draw(10));
    make('mvPaidCoinRetry','未完了の有料ガチャを再確認',()=>draw(1,true));
    make('mvPaidCoinRefresh','購入コイン残高を更新',()=>refresh());
    make('mvPaidCoinMore','過去の有料カードをもっと見る',()=>refresh(false));
    const status=document.createElement('p');status.id='mvPaidCoinMessage';status.setAttribute('role','status');
    const history=document.createElement('ul');history.id='mvPaidCoinHistory';
    panel.append(heading,intro,odds,amount,actions,status,history);
    const shop=byID('mv134CoinStore');
    if(shop?.parentElement===gacha) shop.insertAdjacentElement('afterend',panel);
    else gacha.append(panel);
    window.mushiverseCoinLinks?.install();
    const style=document.createElement('style');
    style.textContent='#mvPaidCoinPanel{margin:18px 0;padding:16px;border:1px solid #71967b;border-radius:16px;background:#102b22;color:#f3f9ee}#mvPaidCoinPanel h2{margin:0 0 10px;font-size:19px;color:#fff}#mvPaidCoinPanel p{line-height:1.6}#mvPaidCoinPanel strong{display:block;margin:12px 0;font-size:18px}.mvPaidCoinActions{display:flex;gap:8px;flex-wrap:wrap}.mvPaidCoinActions button{min-height:44px;border-radius:10px;border:1px solid #eadca4;background:#e3d1a5;color:#172a21;padding:10px;font-weight:700}.mvPaidCoinActions button:disabled{background:#c3cec1;color:#475949}.mvPaidCoinActions button[hidden]{display:none}#mvPaidCoinHistory{list-style:none;padding:0;display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}.mvPaidCoinCard{border:1px solid #537763;padding:8px;border-radius:12px;overflow-wrap:anywhere}.mvPaidCoinCard img{max-width:100%}body.mv128Kids #mvPaidCoinPanel{display:none!important}';
    style.textContent+='.mvLROwnerProofs{display:flex;flex-wrap:wrap;gap:.5rem;margin:.75rem 0}.mvLROwnerProofs button{min-height:44px;max-width:100%;white-space:normal}.mvLROwnerProofs[hidden],body.mv128Kids .mvLROwnerProofs{display:none!important}';
    style.textContent+='.mvLRPlatinum{border:2px solid #dce9ee;border-radius:14px;padding:.75rem;background:#21343a;color:#f5fbfe}.mvLRPlatinum strong{color:inherit}.mvLRPlatinum strong:before{content:"✦ ";color:#f7e9bc}.mvLROwnerProofs strong{flex-basis:100%}.mvLRShowcase{margin:1rem 0}.mvLRShowcase button{min-height:44px;white-space:normal}.mvLRShowcase img{display:block;width:min(100%,180px);height:auto}.mvLRShowcase[hidden],.mvLRShowcase [hidden],body.mv128Kids .mvLRShowcase{display:none!important}';
    document.head.append(style);
    render();void refresh();
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
  document.addEventListener('mushiverse:shop-closed',()=>{
    if (busy) refreshAfterSwitch=true;
    else void refresh();
  });
  document.addEventListener('mushiverse:profile-account',()=>{
    if(window.user?.id!==account || kids()) {
      accountEpoch++;
      resetAccountView();
    }
    if(busy)refreshAfterSwitch=true;
    else void refresh();
  });
  document.addEventListener('click',event=>{
    if(event.target.closest?.('[data-tab="gacha"]')) {mount();void refresh();}
  },true);
  document.addEventListener('mushiverse:language-changed',render);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
})();
