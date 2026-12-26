// Disclosure only: no RNG, wallet operations or purchase changes.
(()=>{
'use strict';
const COPY={"ja":["購入・抽選前の基本排出率（1枚）","ムシコイン（アカウント）","旧端末コイン","選択不可","1回","10回","LRは排出ON・在庫あり（世界3枚）で0.01%、停止・完売時0%。Nは対応して79.99〜80%。","旧端末のみ30回以内SR以上・100回以内SSR以上の保証。発動時は基本率と異なります。","アカウントの天井は確認済みの残数表示に従います。未確認の保証はありません。","同一レア内は等確率。10連中にもLR在庫が変わる場合があります。特定カードは保証されません。"],"en":["Base odds before purchase or draw (per card)","Account MUSHI COIN","Legacy device coins","Unavailable","1 draw","10 draws","LR is 0.01% only while enabled and in stock (3 worldwide), otherwise 0%; N is 79.99–80% accordingly.","Legacy only: SR+ within 30 draws, SSR+ within 100. Base odds change when a guarantee applies.","Account guarantee depends on verified progress. Unconfirmed guarantees do not apply.","Cards within a rarity are equally likely. LR stock can change during ten draws. No specific card is guaranteed."],"ko":["구매·뽑기 전 기본 확률 (카드당)","계정 무시코인","기기 저장 코인","이용 불가","1회","10회","LR은 발행 중이며 재고가 있을 때만 0.01%(전 세계 3장), 중지·소진 시 0%. N은 79.99~80%.","기기 코인만 30회 이내 SR 이상, 100회 이내 SSR 이상 보장. 보장 적용 시 기본 확률이 달라집니다.","계정 보장은 확인된 남은 횟수를 따릅니다. 미확인 보장은 없습니다.","같은 희귀도 내 카드 확률은 동일합니다. 10회 중 LR 재고가 변할 수 있으며 특정 카드는 보장되지 않습니다."],"zh-Hans":["购买或抽取前的基础概率（每张）","账户金币","旧设备金币","不可用","单抽","十连","LR仅在开放且有库存时为0.01%（全球3张），暂停或售罄为0%；N相应为79.99–80%。","仅旧设备：30抽内保底SR或以上、100抽内保底SSR或以上；触发时基础概率改变。","账户保底以已确认进度为准，未确认的保底不适用。","同稀有度卡片等概率；十连期间LR库存可能变化，不保证特定卡片。"],"zh-Hant":["購買或抽取前的基礎機率（每張）","帳戶金幣","舊裝置金幣","不可用","單抽","十連","LR僅在開放且有庫存時為0.01%（全球3張），暫停或售罄為0%；N相應為79.99–80%。","僅舊裝置：30抽內保底SR以上、100抽內保底SSR以上；觸發時基礎機率改變。","帳戶保底以已確認進度為準，未確認的保底不適用。","同稀有度卡片等機率；十連期間LR庫存可能變化，不保證特定卡片。"],"es":["Probabilidades base antes de comprar o tirar (por carta)","Monedas de cuenta","Monedas antiguas","No disponible","1 tirada","10 tiradas","LR: 0,01% solo si está habilitada y quedan existencias (3 en total); si no, 0%. N: 79,99–80%.","Solo antiguas: SR+ en 30 tiradas, SSR+ en 100. Las garantías modifican las probabilidades base.","La garantía de cuenta sigue el progreso verificado; no se aplica una garantía no confirmada.","Las cartas de igual rareza son equiprobables. El stock LR puede cambiar durante diez tiradas. No se garantiza una carta concreta."],"fr":["Chances de base avant achat ou tirage (par carte)","Pièces du compte","Pièces anciennes","Indisponible","1 tirage","10 tirages","LR : 0,01 % uniquement si activée et en stock (3 au monde), sinon 0 %. N : 79,99–80 %.","Anciennes uniquement : SR+ en 30 tirages, SSR+ en 100. Une garantie modifie les chances de base.","La garantie du compte dépend de la progression vérifiée. Aucune garantie non confirmée.","Les cartes de même rareté sont équiprobables. Le stock LR peut changer pendant dix tirages. Aucune carte précise garantie."],"de":["Grundchancen vor Kauf oder Ziehung (pro Karte)","Kontomünzen","Alte Gerätemünzen","Nicht verfügbar","1 Ziehung","10 Ziehungen","LR: 0,01 % nur bei aktiver Ausgabe und Bestand (weltweit 3), sonst 0 %. N: 79,99–80 %.","Nur alte Münzen: SR+ in 30, SSR+ in 100 Ziehungen. Garantien ändern die Grundchancen.","Kontogarantie richtet sich nach bestätigtem Fortschritt. Keine unbestätigte Garantie.","Karten gleicher Seltenheit sind gleich wahrscheinlich. LR-Bestand kann sich in zehn Ziehungen ändern. Keine bestimmte Karte garantiert."]};
const set=(n,t)=>{if(n&&n.textContent!==t)n.textContent=t};
let panel,scheduled=false;
function render(){
 const machine=document.getElementById('mv101Machine');if(!machine)return;
 const handle=machine.querySelector('.mvWoodMachine');if(!handle)return;
 if(!panel||!panel.isConnected){
  panel=document.createElement('section');panel.id='mvPreDrawOdds';
  panel.innerHTML='<strong data-odds-title></strong><p data-odds-base></p><p data-odds-account></p><p data-odds-legacy></p><p data-odds-route></p><details><summary data-odds-more></summary><p data-odds-guarantee></p><p data-odds-account-progress></p><p data-odds-individual></p><p data-mv-alba-stock-odds hidden></p></details>';
  handle.before(panel);
  window.mushiverseAlbaStock?.render?.();
 }
 const pref=typeof globalPreferredLanguage==='function'?globalPreferredLanguage():'ja',lang=Object.hasOwn(COPY,pref)?pref:'en',c=COPY[lang],q=s=>panel.querySelector(s);
 panel.lang=lang;panel.setAttribute('aria-label',c[0]);set(q('[data-odds-title]'),c[0]);
 const pct=n=>new Intl.NumberFormat(lang,{maximumFractionDigits:4}).format(n)+'%';
 set(q('[data-odds-base]'),'SSR '+pct(.1)+' · SR '+pct(1.9)+' · R '+pct(18));
 set(q('[data-odds-account]'),c[1]+': N '+pct(79.99)+'–'+pct(80)+' · LR '+pct(0)+'–'+pct(.01));
 set(q('[data-odds-legacy]'),c[2]+': N '+pct(80)+' · LR '+pct(0));
 const src=id=>{
   const btn=document.getElementById(id),source=btn?.dataset.drawSource;
   return source==='shared'?c[1]:source==='legacy'?c[2]:c[3];
 };
 const account=document.body.classList.contains('mvOneGacha');
 const single=account?src('mvPaidCoinSingle'):c[2],ten=account?src('mvPaidCoinTen'):c[2];
 set(q('[data-odds-route]'),c[4]+': '+single+' / '+c[5]+': '+ten);
 set(q('[data-odds-more]'),c[6]);set(q('[data-odds-guarantee]'),c[7]);
 const verified=document.getElementById('mvAccountPity');
 set(q('[data-odds-account-progress]'),verified?.textContent||c[8]);
 const accountRate=c[1]+': SSR '+pct(.001)+' / SR '+pct(.019)+' / R '+pct(.18)+' / N '+pct(.7999)+'–'+pct(.8);
 const pool=window.mushiverseGachaCatalogue||[],rates={SSR:.1,SR:1.9,R:18,N:80};
 const legacyRate=Object.entries(rates).map(([tier,rate])=>{let count=pool.filter(c=>c[1]===tier).length;return count?tier+' '+pct(rate/count)+' (1/'+count+')':null}).filter(Boolean).join(' / ');
 set(q('[data-odds-individual]'),c[9]+' '+accountRate+'; '+c[2]+': '+legacyRate);
}
function queue(){if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;render()})}
function init(){
 const style=document.createElement('style');style.textContent='#gacha #mvPreDrawOdds{border:1px solid #749a7d;border-radius:10px;background:#142b20;color:#f5f7ec;text-align:left;margin:6px 0;padding:8px;line-height:1.35;font-size:12px;overflow-wrap:anywhere}#gacha #mvPreDrawOdds strong{display:block;color:#fff0bd;font-size:13px}#gacha #mvPreDrawOdds p{margin:2px 0;color:#f5f7ec}#gacha #mvPreDrawOdds details{margin:4px 0}#gacha #mvPreDrawOdds summary{color:#ffe4a0;cursor:pointer;font-weight:600}';document.head.append(style);
 new MutationObserver(records=>{if(records.some(r=>(r.type==='attributes'&&(r.attributeName==='data-draw-source'||r.target===document.body))||!panel?.isConnected||r.target.id==='mvAccountPity'))queue()}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-draw-source','data-screen','class']});
 for(const event of ['mushiverse:language-changed','mushiverse:profile-account','mushiverse:gacha-drawn'])document.addEventListener(event,queue);
 render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
