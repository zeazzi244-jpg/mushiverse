(() => {
  'use strict';
  const SERVICE = 'paid-gacha-wallet';
  const STORAGE = 'mushiverse-paid-draw-pending:';
  const byID = id => document.getElementById(id);
  const kids = () => {
    if(document.body.classList.contains('mv128Kids'))return true;
    try{return localStorage.getItem('mushiverse-display-mode-v1') === 'kids';}
    catch{return true;} // No verified mode means no access to the shared wallet.
  };
  let busy = false, account = '', balance = 0, page = 0, hasMore = false, draws = [], drawsEnabled = false, refundHeld = false;

  let freeBalance=0, paidBalance=0, paidAvailable=false, statusKnown=false, bonusClaimed=false, bonusDay=0;
  const usableBalance=()=>Math.max(freeBalance,paidAvailable?paidBalance:0);
  let accountEpoch = 0;
  let legendaryDialog;
  let starterOffer=null;
  let recentConfirmedNames=new Set();
  let refreshAfterSwitch = false;
  let stockRequest;
  // Current-session proof, independent of collection pagination.
  let albaBattleProof=null, albaBattleRequest=null;
  // A missing receipt may be submitted again only via the matching priced
  // button. Preserve the original ID in case the first request arrives late.
  let missingReceipt=null;
  const canResubmit=(pending,count)=>!!missingReceipt && missingReceipt.owner===account &&
    pending?.id===missingReceipt.id && pending.count===count && count===missingReceipt.count;
  function resetAccountView() {
    stockRequest=null;
    albaBattleProof=null; albaBattleRequest=null;
    starterOffer=null;
    recentConfirmedNames.clear();
    missingReceipt=null;
    try { window.mushiverseAlbaStock?.clear(); } catch { /* Optional view. */ }
    account=''; balance=0; freeBalance=0; paidBalance=0; paidAvailable=false; statusKnown=false; bonusClaimed=false; bonusDay=0; draws=[]; page=0; hasMore=false; drawsEnabled=false; refundHeld=false;
    if(legendaryDialog?.open)legendaryDialog.close();
    legendaryDialog?.replaceChildren();
    byID('mvPaidCoinHistory')?.replaceChildren();
    message('');
    render();
  }
  const isCurrent = (id, epoch) => epoch === accountEpoch && window.user?.id === id && !kids();
  function invalidateAccountView() {
    accountEpoch++;
    resetAccountView();
  }
  function finishRequest() {
    busy=false;
    render();
    if(refreshAfterSwitch) {
      refreshAfterSwitch=false;
      void refresh();
    }
  }

  function pendingKey() { return STORAGE + account; }
  function parsePending(raw) {
    const value=JSON.parse(raw);
    if(!value||typeof value.id!=='string'||!(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i).test(value.id)||![1,10].includes(value.count))
      throw Error('未完了の抽選IDを確認できません。データを保持して再確認してください。');
    return value;
  }
  function pendingRead() {
    const key = pendingKey();
    const saved = localStorage.getItem(key);
    if (saved !== null) return parsePending(saved);
    const legacy = sessionStorage.getItem(key);
    if (legacy === null) return null;
    const pending = parsePending(legacy);
    localStorage.setItem(key, legacy);
    sessionStorage.removeItem(key);
    return pending;
  }
  function pendingSave(value) {
    missingReceipt=null;
    const key = pendingKey();
    if (value) localStorage.setItem(key, JSON.stringify({id:value.id, count:value.count,...(value.banner==='valzenox'?{banner:'valzenox'}:{})}));
    else {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  }
  const message = text => {
    const node=byID('mvPaidCoinMessage'), nearby=byID('mvCabinetMessage');
    if(node)node.textContent=text;
    if(nearby){nearby.hidden=!text;nearby.textContent=text;}
  };

  async function sessionUser() {
    if (!window.db?.auth?.getSession || kids()) return null;
    try{
      const {data,error} = await window.db.auth.getSession();
      if(error || !data?.session?.user?.id || !data.session.access_token ||
         data.session.user.is_anonymous===true) return null;
      // The profile bootstrap can lag behind a restored Supabase session.
      // Never show a wallet for a different account; retry after profile sync.
      if(window.user?.id !== data.session.user.id) return null;
      return data.session.user;
    } catch { return null; } // SDK/storage failures never authorize a wallet.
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

  // Only project the current account's loaded receipts into practice mode.
  // Neither the draw IDs nor any wallet state belong in the local deck.
  const historyWithStarter=()=>starterOffer?.draw?[starterOffer.draw,...draws]:draws;
  const duelHistory=()=>account && statusKnown && isCurrent(account,accountEpoch) ? historyWithStarter() : [];
  // Read-only eligibility signal: unknown/partial history never means new.
  // Existing 3-card server starter grants and all wallet RPCs stay unchanged.
  window.mushiverseFirstPartnerServerEmpty=owner=>{
    if(!owner||owner!==account||!statusKnown||!isCurrent(owner,accountEpoch)||busy||
       page!==0||hasMore||draws.length||starterOffer?.draw||freeBalance||paidBalance)return false;
    try{return localStorage.getItem(pendingKey())===null&&sessionStorage.getItem(pendingKey())===null;}catch{return false;}
  };
  // An absent name is only evidence of NEW when the current owner's
  // verified receipt history is complete. Paginated or offline history can
  // establish ownership but cannot establish absence.
  const ownedReceiptSnapshot=()=>{
    const names=new Set(recentConfirmedNames);
    for(const row of duelHistory()){
      for(const card of Array.isArray(row?.results)?row.results:[]){
        const id=card?.card_id;
        if(Number.isInteger(id)&&id>=1&&id<=100&&['N','R','SR','SSR'].includes(card.rarity)){
          const name=window.mushiverseClassicCards?.[id-1]?.name;if(name)names.add(name);
        }
      }
    }
    return {names:[...names],complete:!window.user?.id||(statusKnown&&account===window.user.id&&isCurrent(account,accountEpoch)&&!hasMore)};
  };
  window.mushiverseGachaOwnedSnapshot=ownedReceiptSnapshot;
  function ownedBeforeShared(owner){
    const snapshot=ownedReceiptSnapshot();
    const names=new Set(snapshot.names),localCounts=new Map();
    if(catalogueCertificates(duelHistory()).length)names.add('創世の白蝶・アルバセラフ');
    let complete=snapshot.complete;
    try{
      const raw=localStorage.getItem('mushiverse-v77-game:user:'+owner);
      let cards=[];
      if(raw!==null){
        const parsed=JSON.parse(raw);
        if(!Array.isArray(parsed.cards))complete=false;
        else cards=parsed.cards;
      }
      // Count the server tutorial receipt once alongside device copies for
      // NEW/duplicate presentation only. Do not write any wallet or draw state.
      const withPartner=window.mushiverseWithFirstPartner?.(cards)??cards;
      for(const card of (window.mushiverseDisplayGachaCards?.(withPartner)??withPartner))if(typeof card?.name==='string'){names.add(card.name);localCounts.set(card.name,(localCounts.get(card.name)||0)+1);}
    }catch{complete=false}
    return {names,complete,localCounts};
  }
  const currentAlbaProof=()=>albaBattleProof?.verdict==='owned'&&
    account===albaBattleProof.owner&&isCurrent(albaBattleProof.owner,albaBattleProof.epoch);
  window.mushiverseHasDuelSeraph=()=>catalogueCertificates(duelHistory()).length>0||currentAlbaProof()===true;
  // Read only; do not reset the displayed history, balance or receipt ledger.
  window.mushiverseResolveDuelSeraph=async()=>{
    const owner=window.user?.id, epoch=accountEpoch;
    const localCurrent=()=>!!owner&&account===owner&&isCurrent(owner,epoch);
    if(!localCurrent()||(await sessionUser())?.id!==owner||!localCurrent())return 'unknown';
    if(window.mushiverseHasDuelSeraph())return 'owned';
    if(statusKnown&&!hasMore)return 'not-owned';
    const head=draws[0]?.draw_id??null;
    if(albaBattleProof?.owner===owner&&albaBattleProof.epoch===epoch&&albaBattleProof.verdict==='not-owned'&&
       albaBattleProof.head===head&&Date.now()-albaBattleProof.at<30000)return 'not-owned';
    if(albaBattleRequest?.owner===owner&&albaBattleRequest.epoch===epoch)return albaBattleRequest.promise;
    const req={owner,epoch,promise:null};albaBattleRequest=req;
    const current=async()=>localCurrent()&&albaBattleRequest===req&&
      (await sessionUser())?.id===owner&&localCurrent()&&albaBattleRequest===req;
    req.promise=(async()=>{
      try{
        const {scanAlbaHistory}=await import('./alba-battle-ownership.mjs');
        const verdict=await scanAlbaHistory({current,readPage:p=>invoke({action:'unified_status',page:p}),
          hasProof:rows=>catalogueCertificates(rows).length>0});
        if(!(await current()))return 'unknown';
        if(verdict==='owned'||verdict==='not-owned')albaBattleProof={owner,epoch,verdict,head,at:Date.now()};
        return verdict;
      }catch{return 'unknown';}
      finally{if(albaBattleRequest===req)albaBattleRequest=null;}
    })();
    return req.promise;
  };
  window.mushiverseDuelCards=()=>{
    const cards=new Map(), tiers=['N','R','SR','SSR'];
    for(const row of duelHistory()){
      if(typeof row?.draw_id!=='string' || !receiptId.test(row.draw_id) || !Array.isArray(row.results))continue;
      for(const item of row.results){
        const id=item?.card_id;
        if(!Number.isInteger(id) || id<1 || id>100 || !tiers.includes(item.rarity))continue;
        const name=window.mushiverseClassicCards?.[id-1]?.name;
        if(name && tiers.indexOf(item.rarity)>tiers.indexOf(cards.get(name)))cards.set(name,item.rarity);
      }
    }
    return cards;
  };

  // Count each verified draw receipt once. Cards and coins are never consumed.
  window.mushiverseDuelCardCounts=()=>{
    const counts=new Map(), seen=new Set();
    for(const row of duelHistory()){
      if(typeof row?.draw_id!=='string'||!receiptId.test(row.draw_id)||!Array.isArray(row.results))continue;
      const proof=row.draw_id.toLowerCase();
      if(seen.has(proof))continue;
      seen.add(proof);
      for(const item of row.results){
        const id=item?.card_id;
        if(!Number.isInteger(id)||id<1||id>100||!['N','R','SR','SSR'].includes(item.rarity))continue;
        const name=window.mushiverseClassicCards?.[id-1]?.name;
        if(name)counts.set(name,(counts.get(name)||0)+1);
      }
    }
    return counts;
  };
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

  const missingCopy = {
    ja:'確定した結果はありません。再確認ではコインを使いません。抽選する場合は同じ回数の「引く」を押してください。',
    en:'No result yet. Checking costs no coins. To draw, press the draw button for the same number of cards.',
    ko:'아직 확정된 결과가 없습니다. 확인은 무료입니다. 뽑으려면 같은 횟수의 뽑기 버튼을 누르세요.',
    'zh-Hans':'暂无已确认的结果。查询不消耗金币。如需抽卡，请点击相同次数的抽卡按钮。',
    'zh-Hant':'暫無已確認的結果。查詢不消耗金幣。如要抽卡，請點選相同次數的抽卡按鈕。',
    es:'Aún no hay resultado. Comprobarlo no cuesta monedas. Para sacar cartas, pulsa el botón de la misma cantidad.',
    fr:'Aucun résultat confirmé. La vérification est gratuite. Pour tirer, appuyez sur le bouton du même nombre de cartes.',
    de:'Noch kein Ergebnis. Die Prüfung kostet keine Münzen. Zum Ziehen tippe auf die Taste für dieselbe Kartenanzahl.'
  };
  const walletCopy = {
  "ja": [
    "ムシコインガチャ",
    "ムシコインの表示額は端末保存分とアカウント保存分の合計です。旧端末分はLR対象外。新しい無料コインも購入コインもLR対象。無料分を優先し、残高が足りなければ利用可能な購入分を使います。異なる残高を1回の抽選で混ぜることはできません。 1回50コイン、10連450コイン。",
    "ムシコイン（アカウント保存分）",
    "Apple返金の精算確認中（購入分のみ）",
    "抽選状況を確認中",
    "1回引く",
    "10回引く",
    "未完了のガチャを再確認",
    "残高を更新",
    "過去のカードをもっと見る",
    "獲得カードはまだありません。",
    "今日の無料コインを受け取る",
    "本日は受取済み",
    "旧端末コインは従来ガチャで使えます（LR対象外）。"
  ],
  "en": [
    "MUSHI COIN gacha",
    "The displayed MUSHI COIN total includes device and account balances. Device coins cannot yield LR. New earned coins and purchased coins have the same LR chance. Earned coins are tried first, then available purchased coins. A draw cannot combine the two balances. One draw costs 50 coins, ten cost 450.",
    "MUSHI COIN (account balance)",
    "Apple refund review (purchased coins only)",
    "Checking draw availability",
    "Draw once",
    "Draw ten",
    "Check unfinished draw",
    "Refresh balance",
    "Show earlier cards",
    "No cards yet.",
    "Claim today's free coins",
    "Claimed today",
    "Legacy device coins may still be spent in the original gacha (no LR)."
  ],
  "ko": [
    "통합 뽑기",
    "새 무료 코인과 구매 코인의 LR 확률은 같습니다. 무료 코인을 우선 사용하며 한 번의 뽑기에 두 잔액을 혼합할 수 없습니다. 1회 50코인, 10회 450코인.",
    "코인",
    "Apple 환불 확인 중 (구매 코인만)",
    "뽑기 상태 확인 중",
    "1회 뽑기",
    "10회 뽑기",
    "미완료 뽑기 확인",
    "잔액 새로고침",
    "이전 카드 보기",
    "아직 카드가 없습니다.",
    "오늘의 무료 코인 받기",
    "오늘 수령 완료",
    "기존 기기 코인은 기존 뽑기에서 사용 가능합니다 (LR 제외)."
  ],
  "zh-Hans": [
    "统一扭蛋",
    "新免费金币与购买金币的LR概率相同。优先使用免费金币；一次抽卡不能混合两种余额。 单抽50金币，十连450金币。",
    "金币",
    "Apple退款核对中（仅购买金币）",
    "正在确认抽卡状态",
    "单抽",
    "十连抽",
    "查看未完成的抽卡",
    "刷新余额",
    "查看更多卡牌",
    "尚未获得卡牌。",
    "领取今日免费金币",
    "今日已领取",
    "旧设备金币仍可用于原扭蛋（不含LR）。"
  ],
  "zh-Hant": [
    "統一扭蛋",
    "新免費金幣與購買金幣的LR機率相同。優先使用免費金幣；一次抽卡不能混合兩種餘額。 單抽50金幣，十連450金幣。",
    "金幣",
    "Apple退款核對中（僅購買金幣）",
    "正在確認抽卡狀態",
    "單抽",
    "十連抽",
    "查看未完成的抽卡",
    "更新餘額",
    "查看更多卡牌",
    "尚未獲得卡牌。",
    "領取今日免費金幣",
    "今日已領取",
    "舊裝置金幣仍可用於原扭蛋（不含LR）。"
  ],
  "es": [
    "Gacha unificado",
    "Las nuevas monedas gratuitas y compradas tienen la misma probabilidad LR. Se priorizan las gratuitas; no se mezclan saldos en una tirada. Una tirada cuesta 50, diez cuestan 450.",
    "monedas",
    "Reembolso Apple en revisión (solo compradas)",
    "Comprobando disponibilidad",
    "Una tirada",
    "Diez tiradas",
    "Revisar tirada pendiente",
    "Actualizar saldo",
    "Ver cartas anteriores",
    "Aún no hay cartas.",
    "Recoger monedas gratis de hoy",
    "Recogidas hoy",
    "Las monedas antiguas del dispositivo siguen disponibles en el gacha original (sin LR)."
  ],
  "fr": [
    "Gacha unifié",
    "Les nouvelles pièces gratuites et les pièces achetées ont la même probabilité LR. Les gratuites sont prioritaires ; les soldes ne sont pas mélangés. Un tirage coûte 50 pièces, dix coûtent 450.",
    "pièces",
    "Remboursement Apple en cours (pièces achetées uniquement)",
    "Vérification de la disponibilité",
    "Un tirage",
    "Dix tirages",
    "Vérifier le tirage en attente",
    "Actualiser le solde",
    "Voir les cartes précédentes",
    "Aucune carte.",
    "Recevoir les pièces gratuites du jour",
    "Reçues aujourd’hui",
    "Les anciennes pièces locales restent utilisables dans le gacha d’origine (sans LR)."
  ],
  "de": [
    "Gemeinsames Gacha",
    "Neue Gratis- und Kaufmünzen haben dieselbe LR-Chance. Gratis-Münzen haben Vorrang; Guthaben werden bei einer Ziehung nicht gemischt. Eine Ziehung kostet 50, zehn kosten 450.",
    "Münzen",
    "Apple-Erstattung in Prüfung (nur Kaufmünzen)",
    "Verfügbarkeit prüfen",
    "Eine Ziehung",
    "Zehn Ziehungen",
    "Offene Ziehung prüfen",
    "Guthaben aktualisieren",
    "Frühere Karten anzeigen",
    "Noch keine Karten.",
    "Heutige Gratis-Münzen abholen",
    "Heute abgeholt",
    "Alte lokale Münzen bleiben im ursprünglichen Gacha nutzbar (ohne LR)."
  ]
};

  const sourceCopy={
    ja:['ガチャ','ムシコイン（LR対象）','旧端末コイン（LR対象外）','ムシコインで','旧端末コインを使う。アルバセラフは排出されません。'],
    en:['Gacha','MUSHI COIN (LR eligible)','Legacy coins (no LR)','MUSHI COIN:','Uses legacy coins. ALBA SERAPH cannot drop.'],
    ko:['뽑기','공용 코인 (LR 대상)','기존 코인 (LR 제외)','공용 코인:','기존 코인을 사용합니다. LR은 나오지 않습니다.'],
    'zh-Hans':['扭蛋','通用金币（可获LR）','旧设备金币（无LR）','通用金币：','使用旧设备金币。不会抽到LR。'],
    'zh-Hant':['扭蛋','通用金幣（可獲LR）','舊裝置金幣（無LR）','通用金幣：','使用舊裝置金幣。不會抽到LR。'],
    es:['Gacha','Monedas comunes (con LR)','Monedas antiguas (sin LR)','Monedas comunes:','Usa monedas antiguas. ALBA SERAPH no puede salir.'],
    fr:['Gacha','Pièces communes (avec LR)','Anciennes pièces (sans LR)','Pièces communes :','Utilise les anciennes pièces. ALBA SERAPH est exclu.'],
    de:['Gacha','Gemeinsame Münzen (mit LR)','Alte Münzen (ohne LR)','Gemeinsame Münzen:','Verwendet alte Münzen. ALBA SERAPH ist ausgeschlossen.']
  };
  const coinNames={ja:['ムシコイン','端末保存分'],en:['MUSHI COIN','On device'],ko:['MUSHI COIN','기존'],
    'zh-Hans':['MUSHI COIN','旧设备'],'zh-Hant':['MUSHI COIN','舊裝置'],es:['MUSHI COIN','Antiguas'],
    fr:['MUSHI COIN','Anciennes'],de:['MUSHI COIN','Alt']};
  const oddsSummary={ja:'排出率を見る',en:'Drop rates',ko:'등장 확률','zh-Hans':'查看概率','zh-Hant':'查看機率',
    es:'Probabilidades',fr:'Probabilités',de:'Ziehungsraten'};
  const starterCopy={
    ja:['初回限定・無料で3回引く','Nカード3枚。排出中は1回0.01%でLRに変化。コイン不要。','初回ガチャの3枚を受け取りました。'],
    en:['Starter: 3 free draws','3 N cards · 0.01% LR per draw while available · No coins needed','Your 3 starter cards are ready.'],
    ko:['첫 접속 무료 3회','N 카드 3장 · LR 배출 중 회당 0.01% · 코인 불필요','시작 카드 3장을 받았습니다.'],
    'zh-Hans':['首次免费抽3次','3张N卡 · LR开放时每次0.01% · 不用金币','已领取3张入门卡。'],
    'zh-Hant':['首次免費抽3次','3張N卡 · LR開放時每次0.01% · 不用金幣','已領取3張入門卡。'],
    es:['Inicio: 3 tiradas gratis','3 cartas N · 0,01% de LR por tirada cuando esté disponible · Sin monedas','Has recibido 3 cartas iniciales.'],
    fr:['Départ : 3 tirages gratuits','3 cartes N · 0,01 % de LR par tirage si disponible · Sans pièces','Vous avez reçu 3 cartes de départ.'],
    de:['Start: 3 Gratisziehungen','3 N-Karten · 0,01 % LR je Ziehung bei Verfügbarkeit · Keine Münzen','Du hast 3 Startkarten erhalten.']
  };
  const copyStarter=()=>starterCopy[typeof globalPreferredLanguage==='function'?globalPreferredLanguage():'ja']||starterCopy.en;
  function readStarter(value){
    const draw=value?.draw;
    if(value?.ok!==true)return null;
    if(!draw)return value.eligible===true?{eligible:true,draw:null}:null;
    if(typeof draw.draw_id!=='string'||!receiptId.test(draw.draw_id)||draw.draw_count!==3||draw.coins_spent!==0||
       !Array.isArray(draw.results)||draw.results.length!==3||
       !draw.results.every(c=>Number.isInteger(c?.card_id)&&
         ((c.card_id>=1&&c.card_id<=100&&c.rarity==='N'&&c.edition===undefined)||
          (c.card_id===101&&c.rarity==='LR'&&Number.isInteger(c.edition)&&c.edition>=1&&c.edition<=3)))||
       new Set(draw.results.map(c=>c.rarity==='LR'?'LR:'+c.edition:c.card_id)).size!==3)return null;
    return {eligible:false,draw};
  }
  async function claimStarter(){
    if(busy||!account||starterOffer?.eligible!==true)return;
    const owner=account,epoch=accountEpoch;
    if((await sessionUser())?.id!==owner||!isCurrent(owner,epoch)||busy)return;
    busy=true;render();
    try{
      const result=await invoke({action:'starter_claim'});
      if((await sessionUser())?.id!==owner||!isCurrent(owner,epoch))return;
      const receipt=readStarter(result);
      if(!receipt?.draw)throw Error('初回ガチャの結果を確認できません。');
      starterOffer=receipt;
      try {window.mushiverseShowAlbaSeraph?.(receipt.draw,owner);} catch {/* Optional animation. */}
      message(copyStarter()[2]);
      window.dispatchEvent?.(new Event('mushiverse:duel-inventory'));
    }catch(error){if(isCurrent(owner,epoch))message(error?.message||'通信を再確認してください。');}
    finally{finishRequest();}
  }
  function mountGachaPanel(gacha,panel) {
    // Secondary balance, rates and history remain on the same screen, below
    // the only cabinet. No tab or alternate paid/legacy cabinet is created.
    const legacy=byID('mv86GachaMount');
    if(legacy)legacy.after(panel);
    else gacha.append(panel);
  }
  function drawSource({count,sharedAllowed,sharedBalance,legacyAllowed,pending,canResume}) {
    const cost=count===1?50:450;
    if(pending&&!canResume)return '';
    if(sharedAllowed&&sharedBalance>=cost)return 'shared';
    if(pending)return '';
    return legacyAllowed?'legacy':'';
  }
  function selectedSource(count) {
    if(!account||!isCurrent(account,accountEpoch)||busy||
       byID('mv88Reveal'))return '';
    const fallback=byID(count===1?'mv77Draw':'mv77Ten');
    let pending;
    try{pending=pendingRead();}catch{return '';}
    return drawSource({count,sharedAllowed:drawsEnabled&&statusKnown,
      sharedBalance:usableBalance(),legacyAllowed:!!fallback&&!fallback.disabled,
      pending:!!pending,canResume:canResubmit(pending,count)});
  }
  function renderDrawButtons(lang) {
    const controls=document.querySelector?.('#mv101Machine .mvWoodActions');
    const a=byID('mvPaidCoinSingle'),b=byID('mvPaidCoinTen');
    const eligible=!!account&&isCurrent(account,accountEpoch)&&!!a&&!!b;
    document.body.classList.toggle('mvOneGacha',eligible&&!!controls);
    if(!eligible)return;
    if(controls){
      for(const node of [a,b,byID('mvPaidCoinRetry')].filter(Boolean))if(node.parentElement!==controls)controls.append(node);
      if(!byID('mvCabinetMessage')){
        const note=document.createElement('p');
        note.id='mvCabinetMessage';
        note.setAttribute('role','status');
        note.textContent=byID('mvPaidCoinMessage')?.textContent||'';
        note.hidden=!note.textContent;
        controls.after(note);
      }
    }
    const copy=walletCopy[lang]||walletCopy.en;
    for(const [count,btn,word] of [[1,a,copy[5]],[10,b,copy[6]]]){
      const source=selectedSource(count);
      const cost=count===1?'50':'450';
      btn.dataset.drawSource=source;
      const sourceName=(coinNames[lang]||coinNames.en)[source==='shared'?0:1];
      btn.textContent=word+' · '+cost+(source?' · '+sourceName:'');
      btn.disabled=!source;
    }
  }
  function requestCabinetDraw(count){
    const btn=byID(count===1?'mvPaidCoinSingle':'mvPaidCoinTen');
    const source=selectedSource(count);
    // A balance change may need a new tap; never switch wallets after a tap.
    if(!source||btn?.dataset.drawSource!==source){render();return;}
    if(source==='shared')void draw(count);
    else{
      byID(count===1?'mv77Draw':'mv77Ten')?.click();
      render();
    }
  }
  function renderGachaPanel(panel,eligible,lang){
    const legacy=byID('mv86GachaMount');
    const restoreFocus=!eligible&&panel.contains?.(document.activeElement);
    panel.hidden=!eligible;
    if(legacy)legacy.hidden=false;
    if(restoreFocus)document.querySelector('nav [data-tab="gacha"]')?.focus({preventScroll:true});
    // Keep original local controls for guests and child mode only.
    for(const id of ['mvPaidCoinSingle','mvPaidCoinTen']){
      const node=byID(id);if(node)node.hidden=!eligible;
    }
    if(!eligible){document.body.classList.toggle('mvOneGacha',false);const note=byID('mvCabinetMessage');if(note){note.textContent='';note.hidden=true;}const retry=byID('mvPaidCoinRetry');if(retry)retry.hidden=true;}
  }

  function render() {
    renderCatalogueProofs();
    document.body.classList.toggle('mvUnifiedAuthenticated',!!window.user?.id&&!kids());
    const panel = byID('mvPaidCoinPanel'); if (!panel) return;
    const eligible=!!account && isCurrent(account,accountEpoch);
    window.mushiverseCoinLinks?.wallet(eligible&&statusKnown?account:null,balance,true);
    const preferred = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : 'ja';
    const lang = Object.hasOwn(walletCopy, preferred) ? preferred : 'en';
    renderGachaPanel(panel,eligible,lang);
    if(!eligible) return;
    const starterButton=byID('mvStarterGacha');
    const starterInfo=byID('mvStarterGachaInfo');
    if(starterButton){const c=copyStarter();starterButton.textContent=c[0];starterButton.hidden=starterOffer?.eligible!==true;starterButton.disabled=busy;starterInfo.textContent=c[1];starterInfo.hidden=starterButton.hidden;}
    const [title, intro, coins, held, paused, single, ten, retry, refreshLabel, more, empty, claimLabel, claimedLabel, legacyLabel] = walletCopy[lang];
    const legacyNotice=byID('mvUnifiedLegacyNotice');if(legacyNotice)legacyNotice.textContent=legacyLabel;
    const oldOdds=document.querySelector('.mvGachaOdds p');if(oldOdds)oldOdds.textContent=legacyLabel;
    const claimButton=byID('mvEarnedBonusClaim');if(claimButton){claimButton.textContent=bonusClaimed?claimedLabel:claimLabel;claimButton.disabled=busy||!statusKnown||bonusClaimed;}
    panel.setAttribute('aria-label', sourceCopy[lang][1]);
    const heading = byID('mvPaidTitle');
    if (heading) heading.textContent = ['抽選の詳細','Draw details','추첨 정보','抽取详情','抽取詳情','Detalles','Détails','Ziehungsdetails'][['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'].indexOf(lang)]||'Draw details';
    const description = byID('mvPaidIntro');
    if (description) description.textContent = intro;
    const oddsLabel=byID('mvOneOddsSummary');if(oddsLabel)oddsLabel.textContent=oddsSummary[lang]||oddsSummary.en;
    const state = !statusKnown ? paused : refundHeld ? held : '';
    byID('mvPaidCoinBalance').textContent = balance.toLocaleString(lang) + ' ' + coins + (state ? ' · ' + state : '');

    byID('mvPaidCoinRetry').textContent = retry;
    byID('mvPaidCoinRefresh').textContent = refreshLabel;
    byID('mvPaidCoinMore').textContent = ['過去のカードをカード画面に読み込む','Load older cards into collection','이전 카드를 컬렉션에 불러오기','加载旧卡到收藏','載入舊卡到收藏','Cargar cartas anteriores','Charger les cartes précédentes','Ältere Karten laden'][['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'].indexOf(lang)]||more;
    let pending, storageFailed = false;
    try { pending = pendingRead(); }
    catch { storageFailed = true; message('未完了の抽選を読み込めません。アプリを開き直してください。'); }
    renderDrawButtons(lang);
    if(!busy && statusKnown && pending && canResubmit(pending,pending.count))message(missingCopy[lang]);
    byID('mvPaidCoinRetry').hidden = !pending;
    byID('mvPaidCoinRetry').disabled = busy || storageFailed;
    byID('mvPaidCoinMore').hidden = !hasMore;
    const list = byID('mvPaidCoinHistory');
    list.replaceChildren();
    // The collection tab uses the receipt data directly; no duplicate gallery is needed here.
    if(list.hidden)return;
    let count = 0;
    for (const draw of historyWithStarter()) {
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
    if(!user) {
      resetAccountView();
      // Distinguish a temporarily unsynchronised profile from a signed-out
      // account. This is display-only: never query another user's wallet.
      try {
        const {data}=await window.db?.auth?.getSession?.() ?? {};
        if(epoch===accountEpoch && !account && data?.session?.user?.id && window.user?.id !== data.session.user.id)
          message('ログイン情報を同期中です。改善しない場合はログインし直して「残高を更新」を押してください。');
      } catch {/* Keep the signed-out view if session lookup fails. */}
      return;
    }
    if(!isCurrent(user.id,epoch)) return;
    if(account !== user.id) { albaBattleProof=null; albaBattleRequest=null; starterOffer=null; recentConfirmedNames.clear(); missingReceipt=null; account=user.id; balance=0; freeBalance=0; paidBalance=0; paidAvailable=false; statusKnown=false; bonusClaimed=false; bonusDay=0; draws=[]; drawsEnabled=false; refundHeld=false; page=0; reset=true; }
    busy=true; render();
    try {
      const requestPage=reset?0:page+1;
      const result=await invoke({action:'unified_status',page:requestPage});
      if(!result.ok || !Number.isSafeInteger(result.balance) || result.balance<0 || !Number.isSafeInteger(result.free_balance) || result.free_balance<0 || !Number.isSafeInteger(result.paid_balance) || result.paid_balance<0 || result.balance!==result.free_balance+result.paid_balance || !Array.isArray(result.draws))
        throw Error('残高情報を確認できませんでした。');
      // Never show one user's wallet after an asynchronous account switch.
      if((await sessionUser())?.id!==user.id) {
        if(epoch===accountEpoch)invalidateAccountView();
        return;
      }
      if(!isCurrent(user.id,epoch)) return;
      balance=result.balance;freeBalance=result.free_balance;paidBalance=result.paid_balance;
      paidAvailable=result.paid_draws_enabled===true;statusKnown=true;bonusClaimed=result.claimed===true;bonusDay=result.bonus_day;
      drawsEnabled=result.draws_enabled===true;
      refundHeld=result.refund_reconciliation_required===true;
      draws=reset?result.draws:[...draws,...result.draws];
      if(reset)starterOffer=readStarter(result.starter)|| (starterOffer?.draw?starterOffer:null);
      page=requestPage; hasMore=result.has_more===true;
      const pending=pendingRead();
      if(pending && !pending.banner && draws.some(row=>row?.draw_id===pending.id && row.draw_count===pending.count && Array.isArray(row.results) && row.results.length===pending.count)) pendingSave(null);
      message('');
    } catch(error) { if(isCurrent(user.id,epoch)){statusKnown=false;drawsEnabled=false;paidAvailable=false;message(error?.message || '残高情報を取得できませんでした。');} }
    finally { finishRequest(); }
    if(isCurrent(user.id,epoch))window.dispatchEvent?.(new Event('mushiverse:duel-inventory'));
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

  async function claimEarnedBonus(){
    if(busy||kids()||!statusKnown||bonusClaimed||!account)return;
    const epoch=accountEpoch;
    const user=await sessionUser();
    if(busy||!user||!isCurrent(user.id,epoch)||account!==user.id)return;
    busy=true;render();
    try{
      const result=await invoke({action:'claim_earned_bonus'});
      if(!isCurrent(user.id,epoch)||(await sessionUser())?.id!==user.id)return;
      if(result.ok!==true||!Number.isSafeInteger(result.free_balance)||result.free_balance<0||
         !Number.isSafeInteger(result.reward)||result.reward<0)throw Error('ボーナスの確認に失敗しました。再確認してください。');
      freeBalance=result.free_balance;balance=freeBalance+paidBalance;bonusClaimed=result.claimed===true;
      bonusDay=result.bonus_day;
      message('ログインボーナス：'+result.reward+' コイン');
    }catch(error){if(isCurrent(user.id,epoch))message(error?.message||'ボーナスを受け取れませんでした。');}
    finally{finishRequest();}
    if(isCurrent(user.id,epoch))await refresh();
  }

  async function draw(count, retry=false, banner='standard') {
    if(busy || kids() || !account || (!drawsEnabled && !retry)) return;
    const epoch=accountEpoch;
    const user=await sessionUser();
    if(busy || epoch!==accountEpoch) return;
    if(!user || user.id!==account || !isCurrent(user.id,epoch)) { resetAccountView();return; }
    let pending;
    try { pending=pendingRead(); } catch { message('未完了の抽選を確認できません。アプリを開き直してください。'); return; }
    if(!retry && (!drawsEnabled || usableBalance() < (count===1?50:450)))return;
    if(pending && !retry && (pending.banner||'standard')!==banner){message('前回と同じガチャの結果を再確認してください。');return;}
    if(pending && !retry && !canResubmit(pending,count)) { message('未確認のガチャがあります。再確認を押してください。');render();return; }
    if(!pending && retry) { await refresh(); return; }
    if(!pending) {
      if(!window.crypto?.randomUUID) { message('安全な抽選IDを生成できませんでした。');return; }
      pending={id:window.crypto.randomUUID(),count,...(banner==='valzenox'?{banner}:{})};
      try { pendingSave(pending); } catch { message('抽選IDを保存できません。もう一度お試しください。'); return; }
    }
    if(![1,10].includes(pending.count) || typeof pending.id!=='string') { message('未完了の抽選IDを確認できません。データを保持して再確認してください。');return; }
    const preceding=ownedBeforeShared(user.id);
    missingReceipt=null;
    busy=true;render();
    try {
      const receipt=pending.banner==='valzenox'
        ? await invoke({action:retry?'valzenox_receipt':'valzenox_draw',draw_id:pending.id,count:pending.count})
        : await invoke(retry
        ? {action:'unified_receipt',draw_id:pending.id,count:pending.count}
        : {action:'unified_draw',draw_id:pending.id,count:pending.count});
      if ((await sessionUser())?.id !== user.id || account !== user.id || !isCurrent(user.id,epoch)) return;
      if(retry && receipt.ok===false && receipt.error==='draw_receipt_not_found') {
        missingReceipt={owner:user.id,id:pending.id,count:pending.count};
        return;
      }
      if(receipt.error==='sold_out'){
        pendingSave(null); message('世界限定3枚の発行が終了しました。'); return;
      }
      if(!retry && receipt.error==='insufficient_balance') {
        pendingSave(null); message('利用可能なコインが不足しています。'); return;
      }
      if(!receipt.ok || receipt.draw_id!==pending.id || !Array.isArray(receipt.results) ||
          receipt.results.length!==pending.count || !Number.isSafeInteger(receipt.balance) || !Number.isSafeInteger(receipt.free_balance) || !Number.isSafeInteger(receipt.paid_balance) || receipt.free_balance<0 || receipt.paid_balance<0 || receipt.balance!==receipt.free_balance+receipt.paid_balance)
        throw Error('抽選結果の確認に失敗しました。同じ抽選IDで再確認してください。');
      // Always recover from the server ledger, never fabricate paid cards locally.
      if(albaBattleProof?.verdict==='not-owned')albaBattleProof=null;
      pendingSave(null);
      balance=receipt.balance;freeBalance=receipt.free_balance;paidBalance=receipt.paid_balance;
      try {
        // Use one neutral, tap-to-open presentation for every validated paid receipt.
        // This is after ledger settlement, never changes a debit or card award.
        {
          const serials=receipt.results.filter(card=>card?.rarity==='LR').map(card=>card.card_id===101&&Number.isInteger(card.edition)&&card.edition>=1&&card.edition<=3?card.edition:null);
          if(serials.includes(null)||new Set(serials).size!==serials.length)throw Error('Invalid LR receipt edition');
          // Presentation only: count verified historical copies once, and add
          // this receipt only if its ID was not already included. Unknown/
          // incomplete history must never be represented as level one.
          const receiptCounts=window.mushiverseDuelCardCounts();
          const existingReceipt=duelHistory().some(row=>typeof row?.draw_id==='string'&&row.draw_id.toLowerCase()===receipt.draw_id.toLowerCase());
          if(!existingReceipt)for(const result of receipt.results){
            const id=result?.card_id;
            if(!Number.isInteger(id)||id<1||id>100||!['N','R','SR','SSR'].includes(result.rarity))continue;
            const name=window.mushiverseClassicCards?.[id-1]?.name;
            if(name)receiptCounts.set(name,(receiptCounts.get(name)||0)+1);
          }
          const cards=receipt.results.map(card=>{
            const id=card?.card_id,isLR=card?.rarity==='LR';
            const name=isLR?'創世の白蝶・アルバセラフ':Number.isInteger(id)&&id>=1&&id<=100
              ?window.mushiverseClassicCards?.[id-1]?.name:null;
            if(!name||!['N','R','SR','SSR','LR'].includes(card.rarity))return null;
            const isNew=!retry&&receipt.replayed===false&&preceding.complete&&!preceding.names.has(name);
            preceding.names.add(name);recentConfirmedNames.add(name);
            return {name,rarity:card.rarity,isNew,...(isLR?{edition:card.edition}:{displayCopies:preceding.complete?(preceding.localCounts.get(name)||0)+(receiptCounts.get(name)||0):null})};
          });
          if(cards.every(Boolean))window.mushiversePresentSettledGacha?.(cards,{confirmEffects:!retry&&receipt.replayed===false});
        }
      }catch{/* Presentation never changes a settled receipt. */}
      const editions=receipt.valzenox_editions;
      message(editions?.length?'ヴァルゼノクス当選！ '+editions.map(n=>'No.00'+n+'/003').join('、'):'ムシコインガチャ '+pending.count+'回の結果を確認しました。');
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
    panel.setAttribute('aria-label','ムシコインガチャ');
    const heading=document.createElement('h2');heading.id='mvPaidTitle';heading.textContent='ムシコインガチャ';
    const intro=document.createElement('p');intro.id='mvPaidIntro';intro.textContent='新しく獲得する無料コインと購入コインは同じLR排出条件です。';
    const odds=document.createElement('p');
    odds.className='mvAlbaPaidOdds';
    odds.textContent='1枚ごとの排出率：SSR 0.1%、SR 1.9%、R 18%。残り80%はN枠です。10回とも同じ条件です。';
    const amount=document.createElement('strong');amount.id='mvPaidCoinBalance';
    const actions=document.createElement('div');actions.className='mvPaidCoinActions';
    const make=(id,label,handler)=>{
      const btn=document.createElement('button');btn.type='button';btn.id=id;btn.textContent=label;
      btn.addEventListener('click',handler);actions.append(btn);return btn;
    };
    const banner=document.createElement('details');
    const title=document.createElement('summary');
    title.textContent='蝕月甲帝ヴァルゼノクス専用ガチャ';
    const rules=document.createElement('p');
    rules.textContent='通常カードに加え、在庫がある間は1枚ごとに0.01％でLRを追加。世界3枚で終了。';
    banner.append(title,rules);
    for(const [count,cost] of [[1,50],[10,450]]){
      const button=document.createElement('button');
      button.type='button';button.textContent=count+'回 · '+cost+'コイン';
      button.addEventListener('click',()=>{if(usableBalance()<cost){message('利用可能なコインが不足しています。');return;}void draw(count,false,'valzenox');});
      banner.append(button);
    }
    actions.append(banner);
    const starterButton=make('mvStarterGacha','初回限定・無料で3回引く',claimStarter);starterButton.hidden=true;
    const starterInfo=document.createElement('p');starterInfo.id='mvStarterGachaInfo';starterInfo.hidden=true;
    starterButton.setAttribute('aria-describedby',starterInfo.id);
    make('mvEarnedBonusClaim','今日の無料コインを受け取る',()=>claimEarnedBonus());
    make('mvPaidCoinSingle','1回引く · 50コイン',()=>requestCabinetDraw(1)).hidden=true;
    make('mvPaidCoinTen','10回引く · 450コイン',()=>requestCabinetDraw(10)).hidden=true;
    make('mvPaidCoinRetry','未完了の有料ガチャを再確認',()=>draw(1,true));
    const refreshButton=make('mvPaidCoinRefresh','購入コイン残高を更新',()=>refresh());
    const moreButton=make('mvPaidCoinMore','過去の有料カードをもっと見る',()=>refresh(false));
    const status=document.createElement('p');status.id='mvPaidCoinMessage';status.setAttribute('role','status');
    const history=document.createElement('ul');history.id='mvPaidCoinHistory';history.hidden=true;
    const legacy=document.createElement('p');legacy.id='mvUnifiedLegacyNotice';legacy.textContent='旧端末コインは従来ガチャで利用できます（LR対象外）。';
    const oddsMore=document.createElement('details');
    const oddsLabel=document.createElement('summary');oddsLabel.id='mvOneOddsSummary';oddsLabel.textContent='排出率を見る';
    // Keep the account-only amount in optional details, not a second main balance.
    oddsMore.append(oddsLabel,amount,intro,odds,legacy,refreshButton,moreButton);
    panel.append(heading,actions,starterInfo,status,oddsMore,history);
    mountGachaPanel(gacha,panel);
    window.mushiverseCoinLinks?.install();
    const style=document.createElement('style');
    style.textContent='#mvPaidCoinPanel{margin:18px 0;padding:16px;border:1px solid #71967b;border-radius:16px;background:#102b22;color:#f3f9ee}#mvPaidCoinPanel h2{margin:0 0 10px;font-size:19px;color:#fff}#mvPaidCoinPanel p{line-height:1.6}#mvPaidCoinPanel strong{display:block;margin:12px 0;font-size:18px}.mvPaidCoinActions{display:flex;gap:8px;flex-wrap:wrap}.mvPaidCoinActions button{min-height:44px;border-radius:10px;border:1px solid #eadca4;background:#e3d1a5;color:#172a21;padding:10px;font-weight:700}.mvPaidCoinActions button:disabled{background:#c3cec1;color:#475949}.mvPaidCoinActions button[hidden]{display:none}#mvPaidCoinHistory{list-style:none;padding:0;display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}.mvPaidCoinCard{border:1px solid #537763;padding:8px;border-radius:12px;overflow-wrap:anywhere}.mvPaidCoinCard img{max-width:100%}body.mv128Kids #mvPaidCoinPanel{display:none!important}';
    style.textContent+='.mvLROwnerProofs{display:flex;flex-wrap:wrap;gap:.5rem;margin:.75rem 0}.mvLROwnerProofs button{min-height:44px;max-width:100%;white-space:normal}.mvLROwnerProofs[hidden],body.mv128Kids .mvLROwnerProofs{display:none!important}';
    style.textContent+='.mvLRPlatinum{border:2px solid #dce9ee;border-radius:14px;padding:.75rem;background:#21343a;color:#f5fbfe}.mvLRPlatinum strong{color:inherit}.mvLRPlatinum strong:before{content:"✦ ";color:#f7e9bc}.mvLROwnerProofs strong{flex-basis:100%}.mvLRShowcase{margin:1rem 0}.mvLRShowcase button{min-height:44px;white-space:normal}.mvLRShowcase img{display:block;width:min(100%,180px);height:auto}.mvLRShowcase[hidden],.mvLRShowcase [hidden],body.mv128Kids .mvLRShowcase{display:none!important}';

    style.textContent+='#gacha #mvPaidCoinPanel{margin-top:.65rem}body.mvOneGacha #mv101Machine :is(#mv77Draw,#mv77Ten,#mv77DrawHint,#mvImmersiveInstruction){display:none!important}#mv101Machine .mvWoodActions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#mv101Machine .mvWoodActions :is(#mvPaidCoinSingle,#mvPaidCoinTen){min-height:48px;white-space:normal;overflow-wrap:anywhere;background:#205744;color:#fff2d6;border-color:#d5b676}#mv101Machine .mvWoodActions :is(#mvPaidCoinSingle,#mvPaidCoinTen)[hidden]{display:none!important}#mv101Machine .mvWoodActions :is(#mvPaidCoinSingle,#mvPaidCoinTen):disabled{color:#d2e1d5;background:#293c34}';

    style.textContent+='#mvCabinetMessage{margin:.65rem 0;color:#f6e1a1;overflow-wrap:anywhere}#mvCabinetMessage[hidden],#mv101Machine #mvPaidCoinRetry[hidden]{display:none!important}#mv101Machine #mvPaidCoinRetry{grid-column:1/-1;min-height:44px}';
    style.textContent+='body.mvUnifiedAuthenticated #mv77Claim,body.mvUnifiedAuthenticated #mv77BonusProgress,body.mvUnifiedAuthenticated #mv77BonusSchedule,body.mvUnifiedAuthenticated #mv77Streak{display:none!important}';
    document.head.append(style);
    render();void refresh();
    // The cabinet and local eligibility can appear one DOM tick after the
    // wallet. Watch only control presence/state, not animation updates.
    const refreshControls=()=>{
      const lang=typeof globalPreferredLanguage==='function'?globalPreferredLanguage():'ja';
      renderDrawButtons(lang);
    };
    if(typeof MutationObserver!=='function')return;
    const controlsWatcher=new MutationObserver(entries=>{
      if(entries.some(entry=>entry.type==='attributes'
        ? ['mv77Draw','mv77Ten'].includes(entry.target.id)
        : !document.body.classList.contains('mvOneGacha')&&Array.from(entry.addedNodes).some(n=>n.id==='mv101Machine')))refreshControls();
    });
    controlsWatcher.observe(gacha,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
  // Welcome reward is server-settled, so only refresh the verified wallet.
  document.addEventListener('mushiverse:welcome-reward-credited',()=>{
    if(busy)refreshAfterSwitch=true;
    else void refresh();
  });
  document.addEventListener('mushiverse:shop-closed',()=>{
    if (busy) refreshAfterSwitch=true;
    else void refresh();
  });
  document.addEventListener('mushiverse:profile-account',()=>{
    if(window.user?.id!==account || kids()) {
      invalidateAccountView();
    }
    if(busy)refreshAfterSwitch=true;
    else void refresh();
  });
  document.addEventListener('click',event=>{
    if(event.target.closest?.('[data-tab="gacha"]')) {mount();void refresh();}
  },true);
  // Auth may switch before the profile event, including while a status
  // response is pending. Clear the prior owner synchronously; never use the
  // event payload as a verified wallet or grant any balance from it.
  let authRefreshTimer;
  window.db?.auth?.onAuthStateChange?.((event,session)=>{
    const next=event!=='SIGNED_OUT' && session?.access_token &&
      session?.user?.is_anonymous!==true ? session?.user?.id : null;
    if(!next || next!==account || next!==window.user?.id || kids())invalidateAccountView();
    if(busy) refreshAfterSwitch=true;
    else {
      clearTimeout(authRefreshTimer);
      // Run the verified session lookup after the SDK callback releases its auth lock.
      authRefreshTimer=setTimeout(()=>void refresh(),0);
    }
  });
  document.addEventListener('mushiverse:language-changed',render);
  document.addEventListener('mushiverse:gacha-result-closed',render);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
})();
