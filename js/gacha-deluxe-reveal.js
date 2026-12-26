/* Deluxe reveal layer. Effects only: cannot charge, select rarities or change rewards. */
(()=>{'use strict';
const languages=['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
const captions={
 result_lrConfirmed: ["LR確定！","LR confirmed!","LR 확정!","LR已确定！","LR已確定！","¡LR confirmado!","LR confirmé !","LR bestätigt!"],
 result_legendSerial: ["世界限定3枚 · シリアル {n}","Worldwide limit: 3 · Serial {n}","세계 한정 3장 · 일련번호 {n}","全球限量3张 · 编号 {n}","全球限量3張 · 編號 {n}","Límite mundial: 3 · Serie {n}","Limite mondiale : 3 · Série {n}","Weltweit auf 3 begrenzt · Serie {n}"],
 result_ssrConfirmed: ["SSR確定！","SSR confirmed!","SSR 확정!","SSR已确定！","SSR已確定！","¡SSR confirmado!","SSR confirmé !","SSR bestätigt!"],
 result_capsuleColor: ["カプセルがレア度の色に変わる","The capsule changes to the rarity color","캡슐이 희귀도 색으로 변한다","胶囊变为对应稀有度的颜色","膠囊變為對應稀有度的顏色","La cápsula cambia al color de la rareza","La capsule prend la couleur de la rareté","Die Kapsel nimmt die Farbe der Seltenheit an"],
 result_forest: ["森の共鳴","Forest Resonance","숲의 공명","森林共鸣","森林共鳴","Resonancia del bosque","Résonance de la forêt","Waldresonanz"],
 result_stardust: ["星屑の召喚","Stardust Summoning","별가루 소환","星尘召唤","星塵召喚","Invocación estelar","Invocation stellaire","Sternenstaub-Beschwörung"],
 result_ruins: ["古代遺跡の覚醒","Awakening of the Ruins","고대 유적의 각성","古代遗迹觉醒","古代遺跡覺醒","El despertar de las ruinas","L’éveil des ruines","Erwachen der Ruinen"],
 result_moon: ["月光の点灯","Moonlit glow","달빛 점등","月光点亮","月光點亮","Resplandor lunar","Lueur au clair de lune","Mondscheinleuchten"],
 result_oneDraw: ["1回","1 draw","1회","单抽","單抽","1 tirada","1 tirage","1 Ziehung"],
 result_tenDraws: ["10連","10 draws","10회","十连","十連","10 tiradas","10 tirages","10 Ziehungen"],
 result_phase: ["第{n}段階","Stage {n}","{n}단계","第{n}阶段","第{n}階段","Fase {n}","Étape {n}","Phase {n}"],
 result_life: ["小さな命が目覚める","A tiny life awakens","작은 생명이 깨어난다","小小的生命苏醒","小小的生命甦醒","Despierta una pequeña vida","Une petite vie s’éveille","Ein kleines Leben erwacht"],
 result_change: ["カプセルに光が集まる","Light gathers inside the capsule","캡슐 안에 빛이 모인다","光芒汇聚在胶囊内","光芒匯聚在膠囊內","La luz se concentra en la cápsula","La lumière se concentre dans la capsule","In der Kapsel sammelt sich Licht"],
 result_legendaryHatch: ["伝説の羽化！","A legend emerges!","전설의 우화!","传说羽化！","傳說羽化！","¡Emerge una leyenda!","Une légende prend son envol !","Eine Legende schlüpft!"],
 result_capsule: ["丸いカプセルが出てきた","A round capsule rolls out","둥근 캡슐이 나왔다","圆形胶囊滚了出来","圓形膠囊滾了出來","Sale una cápsula redonda","Une capsule ronde sort de la machine","Eine runde Kapsel rollt heraus"],
 result_resonance: ["共鳴が強まる","Resonance intensifies","공명이 강해진다","共鸣增强","共鳴增強","La resonancia aumenta","La résonance s’intensifie","Die Resonanz wird stärker"],
 result_rareHatch: ["希少な羽化！","A rare emergence!","희귀한 우화!","稀有羽化！","稀有羽化！","¡Una eclosión excepcional!","Une éclosion rare !","Ein seltener Schlupf!"],
 result_glimmer: ["光の判定","A glimmer takes shape","빛의 형태가 드러난다","光芒逐渐成形","光芒逐漸成形","Un destello toma forma","Une lueur prend forme","Ein Schimmer nimmt Form an"],
 result_discovery: ["新たな発見！","A new discovery!","새로운 발견!","新发现！","新發現！","¡Un nuevo hallazgo!","Une nouvelle découverte !","Eine neue Entdeckung!"],
 result_rainbow: ["逆転覚醒 · 虹色の羽化！","Surprise awakening · Rainbow emergence!","반전 각성 · 무지갯빛 우화!","逆转觉醒 · 彩虹羽化！","逆轉覺醒 · 彩虹羽化！","Despertar sorpresa · ¡Eclosión iridiscente!","Éveil inattendu · Éclosion irisée !","Unerwartetes Erwachen · Regenbogenschlupf!"],
 result_prelude: ["ハンドルを回して、カプセルを取り出す…","The handle turns and a capsule appears…","손잡이가 돌아가고 캡슐이 나온다…","转动手柄，胶囊出现了…","轉動手柄，膠囊出現了…","La manivela gira y aparece una cápsula…","La manivelle tourne et une capsule apparaît…","Der Griff dreht sich und eine Kapsel erscheint…"],
 result_dialog: ["ガチャ結果","Gacha results","뽑기 결과","扭蛋结果","扭蛋結果","Resultados de la tirada","Résultats du tirage","Ziehungsergebnisse"],
 result_wait: ["光が集まっている…","Light is gathering…","빛이 모이고 있어요…","光芒正在汇聚…","光芒正在匯聚…","La luz se concentra…","La lumière se rassemble…","Das Licht sammelt sich…"],
 result_openCapsule: ["カプセル {n} を開ける","Open capsule {n}","캡슐 {n} 열기","打开第 {n} 个胶囊","打開第 {n} 個膠囊","Abrir cápsula {n}","Ouvrir la capsule {n}","Kapsel {n} öffnen"],
 result_openedCapsule: ["開封済みカプセル {n}","Opened capsule {n}","열린 캡슐 {n}","已打开第 {n} 个胶囊","已打開第 {n} 個膠囊","Cápsula {n} abierta","Capsule {n} ouverte","Geöffnete Kapsel {n}"],
 result_tapCapsule: ["カプセルをタップして開けよう","Tap a capsule to open it","캡슐을 탭해서 열어요","点击胶囊打开","點擊膠囊打開","Toca una cápsula para abrirla","Touchez une capsule pour l’ouvrir","Tippe auf eine Kapsel zum Öffnen"],
 result_opening: ["カプセルを開封中…","Opening capsule…","캡슐 여는 중…","正在打开胶囊…","正在打開膠囊…","Abriendo cápsula…","Ouverture de la capsule…","Kapsel wird geöffnet…"],
 result_individualLabel: ["カプセルを1個ずつ開ける","Open capsules individually","캡슐 하나씩 열기","逐个打开胶囊","逐個打開膠囊","Abrir cápsulas una a una","Ouvrir les capsules une à une","Kapseln einzeln öffnen"],
 result_individualProgress: ["{n} / 10 枚目","Card {n} / 10","{n} / 10장","第 {n} / 10 张","第 {n} / 10 張","Carta {n} / 10","Carte {n} / 10","Karte {n} / 10"],
 result_individualNext: ["次のカプセルを開ける","Open next capsule","다음 캡슐 열기","打开下一个胶囊","打開下一個膠囊","Abrir siguiente cápsula","Ouvrir la capsule suivante","Nächste Kapsel öffnen"],
 result_individualDone: ["すべての結果を見る","View all results","모든 결과 보기","查看全部结果","查看全部結果","Ver todos los resultados","Voir tous les résultats","Alle Ergebnisse anzeigen"],
 result_skip: ["演出をスキップして結果を見る","Skip animation and view results","연출을 건너뛰고 결과 보기","跳过动画并查看结果","略過動畫並查看結果","Saltar animación y ver resultados","Passer l’animation et voir les résultats","Animation überspringen und Ergebnisse sehen"],
 result_back: ["ガチャに戻る","Back to gacha","뽑기로 돌아가기","返回扭蛋","返回扭蛋","Volver a la máquina","Revenir au gacha","Zurück zur Ziehung"],
 result_again: ["もう1回引く · 50コイン／券1枚","Draw again · 50 coins or 1 ticket","한 번 더 뽑기 · 50코인 또는 티켓 1장","再抽一次 · 50金币或1张券","再抽一次 · 50金幣或1張券","Tirar otra vez · 50 monedas o 1 boleto","Tirer encore · 50 pièces ou 1 ticket","Erneut ziehen · 50 Münzen oder 1 Ticket"],
 result_ten: ["10回引く · 450コイン","Draw 10 · 450 coins","10회 뽑기 · 450코인","抽10次 · 450金币","抽10次 · 450金幣","Tirar 10 veces · 450 monedas","10 tirages · 450 pièces","10-mal ziehen · 450 Münzen"],
 result_owned: ["所持カードを見る","View owned cards","보유 카드 보기","查看已拥有的卡片","查看已擁有的卡片","Ver mis cartas","Voir mes cartes","Eigene Karten ansehen"],
 result_fairness: ["獲得カードは抽選時に確定済みです。演出・スキップ操作で結果や排出率は変わりません。","Cards are decided when you draw. Skipping the animation does not change results or odds.","카드는 뽑는 순간 결정돼요. 연출을 건너뛰어도 결과나 확률은 바뀌지 않아요.","卡片在抽取时已确定。跳过动画不会改变结果或概率。","卡片在抽取時已確定。略過動畫不會改變結果或機率。","Las cartas se deciden al tirar. Saltar la animación no cambia el resultado ni las probabilidades.","Les cartes sont déterminées au tirage. Passer l’animation ne change ni les résultats ni les probabilités.","Die Karten stehen bei der Ziehung fest. Das Überspringen der Animation ändert weder Ergebnis noch Chancen."],
 result_saveError: ["保存に失敗しました。ブラウザの保存設定を確認してください。","Could not save. Check your browser’s storage settings.","저장하지 못했어요. 브라우저의 저장 설정을 확인해 주세요.","保存失败。请检查浏览器的存储设置。","儲存失敗。請檢查瀏覽器的儲存設定。","No se pudo guardar. Revisa los ajustes de almacenamiento del navegador.","Enregistrement impossible. Vérifiez le stockage dans votre navigateur.","Speichern fehlgeschlagen. Prüfe die Speichereinstellungen deines Browsers."],
 result_insufficient: ["コインまたはチケットが足りません。","Not enough coins or tickets.","코인이나 티켓이 부족해요.","金币或抽奖券不足。","金幣或抽獎券不足。","No tienes suficientes monedas o boletos.","Vous manquez de pièces ou de tickets.","Du hast nicht genug Münzen oder Tickets."],
 result_earn: ["今日のボーナスを受け取って、コインを集めよう。","Claim today’s bonus to earn coins.","오늘의 보너스를 받아 코인을 모으세요.","领取今日奖励来收集金币。","領取今日獎勵來收集金幣。","Reclama el bono de hoy para conseguir monedas.","Réclamez le bonus du jour pour gagner des pièces.","Hol dir den Tagesbonus, um Münzen zu sammeln."],
 result_need: ["ガチャ1回まであと {n} コイン。","You need {n} more coins for one draw.","1회 뽑기에 {n}코인이 더 필요해요.","还差 {n} 金币即可抽一次。","還差 {n} 金幣即可抽一次。","Te faltan {n} monedas para una tirada.","Il vous manque {n} pièces pour un tirage.","Dir fehlen noch {n} Münzen für eine Ziehung."],
 legend: ["✦ 幻の存在、降臨 ✦", "✦ A legendary presence awakens ✦", "✦ 전설의 존재가 깨어난다 ✦", "✦ 传说中的生灵觉醒 ✦", "✦ 傳說中的生靈覺醒 ✦", "✦ Despierta un ser legendario ✦", "✦ Un être légendaire s’éveille ✦", "✦ Ein legendäres Wesen erwacht ✦"],
 rare: ["✦ 希少な輝きを発見 ✦", "✦ A rare brilliance discovered ✦", "✦ 희귀한 빛을 발견했다 ✦", "✦ 发现稀有光芒 ✦", "✦ 發現稀有光芒 ✦", "✦ Un destello excepcional ✦", "✦ Un éclat rare apparaît ✦", "✦ Ein seltener Glanz erstrahlt ✦"],
 ten: ["✦ 10連召喚、完了 ✦", "✦ Ten summons complete ✦", "✦ 10회 소환 완료 ✦", "✦ 十连召唤完成 ✦", "✦ 十連召喚完成 ✦", "✦ Diez invocaciones completadas ✦", "✦ Dix invocations terminées ✦", "✦ Zehn Beschwörungen abgeschlossen ✦"],
 companion: ["✦ 新たな仲間を発見 ✦", "✦ A new companion discovered ✦", "✦ 새로운 동료를 발견했다 ✦", "✦ 发现新伙伴 ✦", "✦ 發現新夥伴 ✦", "✦ Un nuevo compañero ✦", "✦ Un nouveau compagnon ✦", "✦ Ein neuer Gefährte ✦"],
 gate: ["Ⅰ · 森の扉、起動", "Ⅰ · The forest gate opens", "Ⅰ · 숲의 문이 열린다", "Ⅰ · 森林之门开启", "Ⅰ · 森林之門開啟", "Ⅰ · Se abre la puerta del bosque", "Ⅰ · La porte de la forêt s’ouvre", "Ⅰ · Das Waldtor öffnet sich"],
 stars: ["Ⅱ · 星のエネルギー集中", "Ⅱ · Starlight gathers", "Ⅱ · 별빛이 모인다", "Ⅱ · 星光汇聚", "Ⅱ · 星光匯聚", "Ⅱ · Se reúne la luz de las estrellas", "Ⅱ · La lumière des étoiles se rassemble", "Ⅱ · Sternenlicht sammelt sich"],
 emerge: ["Ⅲ · 筐体の色が変わる","Ⅲ · The machine changes color","Ⅲ · 기계의 색이 바뀐다","Ⅲ · 扭蛋机变色","Ⅲ · 扭蛋機變色","Ⅲ · La máquina cambia de color","Ⅲ · La machine change de couleur","Ⅲ · Der Automat wechselt die Farbe"],
 one: ["カード1枚を獲得", "1 card obtained", "카드 1장 획득", "获得1张卡片", "獲得1張卡片", "1 carta obtenida", "1 carte obtenue", "1 Karte erhalten"],
 many: ["{n}枚のカードを獲得", "{n} cards obtained", "카드 {n}장 획득", "获得{n}张卡片", "獲得{n}張卡片", "{n} cartas obtenidas", "{n} cartes obtenues", "{n} Karten erhalten"]
};
function caption(key,count){
 const preference=typeof globalPreferredLanguage==='function'?globalPreferredLanguage():document.documentElement.lang;
 const index=languages.indexOf(preference);
 const phrase=captions[key][index<0?1:index];
 return count===undefined?phrase:phrase.replace('{n}',String(count));
}
const reduceMotion=()=>document.body.classList.contains('mvGachaEco')||document.body.classList.contains('forceReduce')||
 !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const CSS=`
#mv88Reveal{--deluxe:#7affe3}
#mv88Reveal[data-variant="0"]{--deluxe:#86ffb1}
#mv88Reveal[data-variant="1"]{--deluxe:#9ad6ff}
#mv88Reveal[data-variant="2"]{--deluxe:#ffc677}
#mv88Reveal[data-variant="3"]{--deluxe:#c3b5ff}
#mv88Reveal.mv88-R{--deluxe:#73c6ff}
#mv88Reveal.mv88-SR{--deluxe:#e4a6ff}
#mv88Reveal:is(.mv88-SSR,.mv88GoldScene){--deluxe:#d4af37}
#mv88Reveal .mvDeluxeBackdrop{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:-1;background:radial-gradient(ellipse 70% 50% at 50% 56%,color-mix(in srgb,var(--deluxe) 21%,transparent),transparent 70%)}
#mv88Reveal .mvDeluxeBackdrop::before,#mv88Reveal .mvDeluxeBackdrop::after{content:"";position:absolute;inset:-80%;background:repeating-conic-gradient(from 0deg,transparent 0 16deg,color-mix(in srgb,var(--deluxe) 20%,transparent) 17deg 19deg,transparent 21deg 36deg);animation:mvDeluxeSpin 35s linear infinite}
#mv88Reveal .mvDeluxeBackdrop::after{animation-direction:reverse;animation-duration:22s;opacity:.35;filter:blur(18px)}
#mv88Reveal .mvDeluxeChapter{position:relative;margin:0 auto 12px;max-width:390px;display:flex;align-items:center;justify-content:center;gap:8px;z-index:2}
#mv88Reveal .mvDeluxeChapter span{width:22px;height:5px;display:block;border-radius:10px;background:#ffffff40;transition:width .35s ease,background .35s ease;box-shadow:0 0 0 transparent}
#mv88Reveal .mvDeluxeChapter span.mvDeluxeActive{width:64px;background:var(--deluxe);box-shadow:0 0 15px var(--deluxe)}
#mv88Reveal .mvDeluxeChapter span.mvDeluxeDone{background:#dafbdf}
#mv88Reveal:is(.mv88-SSR,.mv88GoldScene) .mvDeluxeChapter span.mvDeluxeDone{background:#a47b2f}
#mv88Reveal .mvDeluxeSceneLabel{font-weight:900;font-size:clamp(13px,3.4vw,17px);letter-spacing:.12em;color:var(--deluxe);text-shadow:0 0 18px var(--deluxe);text-align:center;min-height:1.7em;margin:0 auto 12px}
#mv88Reveal .mvDeluxePortal{position:absolute;inset:10% 2%;border-radius:50%;pointer-events:none;box-shadow:inset 0 0 85px color-mix(in srgb,var(--deluxe) 20%,transparent);background:repeating-conic-gradient(from 0deg,transparent 0deg 25deg,color-mix(in srgb,var(--deluxe) 24%,transparent) 26deg 27deg,transparent 28deg 44deg);-webkit-mask-image:radial-gradient(ellipse,transparent 20%,black 48%,transparent 71%);mask-image:radial-gradient(ellipse,transparent 20%,black 48%,transparent 71%);animation:mvDeluxeSpin 14s linear infinite;z-index:0}
#mv88Reveal .mvDeluxeGlyphs{position:absolute;inset:0;pointer-events:none;z-index:1}
#mv88Reveal .mvDeluxeGlyph{position:absolute;left:var(--lx);top:var(--ly);font-size:var(--fs);color:var(--deluxe);filter:drop-shadow(0 0 8px var(--deluxe));opacity:.8;animation:mvDeluxeRune var(--dur) ease-in-out var(--delay) infinite alternate}
#mv88Reveal .mvDeluxeCapsuleGlow{position:absolute;width:clamp(155px,50vw,250px);aspect-ratio:1;border-radius:50%;top:50%;left:50%;transform:translate(-50%,-55%);pointer-events:none;z-index:1;background:radial-gradient(circle,#ffffff77 0%,color-mix(in srgb,var(--deluxe) 80%,transparent) 12%,transparent 67%);filter:blur(25px);animation:mvDeluxePulse 1.2s ease-in-out infinite alternate}
#mv88Reveal[data-phase="3"] .mvDeluxePortal{animation-duration:3s;filter:brightness(1.7)}
/* Leave wood and metal unchanged; only the round shell carries a rarity color. */
#mv88Reveal .mv88CapsuleScene { position:relative; z-index:2; flex:none; display:grid; place-items:center }
#mv88Reveal .mv88MachinePaint {
 grid-area:1 / 1; overflow:hidden; inline-size:min(72vw,16rem,36vh); aspect-ratio:1; opacity:.40;
 border-radius:.9rem; border:1px solid #f6d9a66b; background:#13291f;
}
#mv88Reveal .mv88MachinePaint img { display:block;inline-size:100%;block-size:100%;object-fit:cover }
#mv88Reveal .mv88CapsuleOrb {
 --shell:#aebbc1; --shellShade:#44545c; --shellGlow:#d4e0df66;
 grid-area:1 / 1; position:relative; z-index:1; box-sizing:border-box;
 inline-size:min(48vw,26vh,11rem); aspect-ratio:1; border-radius:50%; pointer-events:none;
 /* The capsule must remain a visible sphere even before rarity is known. */
 opacity:1; visibility:visible;

}
/* A separate wooden crank rotates around the real cabinet axle. Cosmetic only. */
#mv88Reveal .mvWoodPrelude:not([hidden])::before {
 content:"";position:absolute;inset:auto;left:55.5%;top:62.5%;width:22%;aspect-ratio:1;z-index:1;
 border-radius:50%;clip-path:none;transform:translate(-50%,-50%);animation:none;
 background:repeating-conic-gradient(from 20deg,#ffe2a917 0 5deg,#270e0918 8deg 12deg),
 radial-gradient(circle at 45% 42%,#94511f 0 53%,#44220d 55%,#e0ad64 62%,#6c3814 71%);
 border:1px solid #935c2a;box-shadow:0 2px 4px #1b0e05b8,inset 0 1px 3px #ffe3a9;
}
#mv88Reveal .mvWoodPrelude:not([hidden])::after {
 content:"";position:absolute;left:55.5%;top:62.5%;width:26%;aspect-ratio:1;z-index:2;
 background:url("assets/gacha/wood-crank.svg") center/contain no-repeat;
 border-radius:0;box-shadow:none;transform:translate(-50%,-50%);transform-origin:center;
 filter:drop-shadow(2px 3px 2px #241005c7);animation:mvWoodAxleSpin .78s cubic-bezier(.3,.72,.25,1) both;
}

/* A ten-draw opens actual capsules in receipt order. The same ten positions
   remain visible; an opened shell changes appearance, not the award. */
#mv88Reveal[data-individual="true"] .mv88Stage{
 display:flex!important;flex-direction:column;align-items:center;gap:7px;
 min-height:0!important;height:auto!important;padding:5px 0!important;
}
#mv88Reveal[data-individual="true"] .mv88Stage[hidden]{display:none!important}
#mv88Reveal[data-individual="true"] .mv88CapsuleScene{
 position:relative!important;inset:auto!important;min-height:0!important;
 width:min(100%,290px)!important;height:auto!important;aspect-ratio:auto!important;overflow:visible!important;
}
#mv88Reveal[data-individual="true"] .mv88MachinePaint,#mv88Reveal[data-individual="true"] .mv88Halo{display:none!important}
#mv88Reveal[data-individual="true"] .mv88CapsuleGrid{
 position:relative!important;inset:auto!important;transform:none!important;
 grid-template-columns:repeat(5,minmax(0,1fr));gap:4px!important;
 width:100%!important;max-width:none!important;padding:0!important;
}
#mv88Reveal[data-individual="true"] .mv88CapsuleGrid .mv88CapsuleCell{min-height:0!important;gap:2px!important}
#mv88Reveal[data-individual="true"] .mv88CapsuleGrid .mv88CapsuleOrb{width:clamp(24px,8vw,36px)!important;height:auto!important;aspect-ratio:1;animation:none!important;transition:none!important;box-shadow:none}
#mv88Reveal[data-individual="true"] .mv88CapsuleLabel{font-size:10px!important;}
#mv88Reveal[data-individual="true"] .mv88CapsuleCell[data-open-state="opened"] .mv88CapsuleOrb{opacity:.42;clip-path:polygon(0 48%,100% 48%,100% 100%,0 100%);transform:translateY(-5px)}
#mv88Reveal[data-individual="true"] .mv88CapsuleCell[data-open-state="current"] .mv88CapsuleOrb{animation:mvIndividualShell .28s ease-out both!important;clip-path:polygon(0 48%,100% 48%,100% 100%,0 100%);filter:brightness(1.5);transform:translateY(-5px)}
#mv88Reveal .mv88Individual[hidden]{display:none!important}
#mv88Reveal .mv88Individual{width:min(100%,310px);display:grid;justify-items:center;gap:7px}
#mv88Reveal .mv88IndividualCard{position:relative;display:grid;justify-items:center;gap:4px;width:100%;min-width:0;color:#fff;--individual:#95a49c}
#mv88Reveal .mv88IndividualCard[data-tier="R"]{--individual:#81bfd8}
#mv88Reveal .mv88IndividualCard[data-tier="SR"]{--individual:#bf9af5}
#mv88Reveal .mv88IndividualCard[data-tier="SSR"]{--individual:#e9c55a}
#mv88Reveal .mv88IndividualCard[data-tier="LR"]{--individual:#e9efff}
#mv88Reveal .mv88Card-LR{border:2px solid #e9efff;box-shadow:0 0 9px #eceeff77}
#mv88Reveal .mv88LegendSerial{display:block;font-size:12px;font-weight:750;color:#f3f4ff;text-align:center;overflow-wrap:anywhere}
#mv88Reveal .mv88IndividualCard[data-new="true"]{filter:drop-shadow(0 0 8px color-mix(in srgb,var(--individual),transparent 50%))}
#mv88Reveal .mv88IndividualName{font-size:clamp(13px,4.3vw,19px);margin:0;text-align:center;line-height:1.2;overflow-wrap:anywhere}
#mv88Reveal .mv88IndividualTier{color:var(--individual);font-weight:900;line-height:1.1}
#mv88Reveal .mv88IndividualArt{position:relative!important;width:min(62vw,190px,23dvh)!important;max-width:none!important;height:auto!important;margin:0!important;border:2px solid var(--individual);border-radius:11px;box-shadow:0 2px 18px #0008;overflow:hidden;animation:mvIndividualCard .27s ease-out both}
#mv88Reveal .mv88IndividualArt img{display:block;width:100%;height:auto;object-fit:contain}
#mv88Reveal .mv88IndividualCard .mv88New{position:absolute;top:0;right:0;font-size:14px;z-index:3}
#mv88Reveal .mv88IndividualNext{width:100%;min-height:44px;border-radius:9px;border:1px solid #c5ad71;background:#24342b;color:#f5e9c2;font-weight:750}
#mv88Reveal[data-individual="true"] .mv88Close{min-height:44px}
@keyframes mvIndividualCard{from{transform:scale(.82);opacity:.3}to{transform:scale(1);opacity:1}}
@keyframes mvIndividualShell{from{clip-path:none;transform:translateY(0) scale(1)}to{clip-path:polygon(0 48%,100% 48%,100% 100%,0 100%);transform:translateY(-5px) scale(.94)}}
@media(prefers-reduced-motion:reduce){#mv88Reveal .mv88IndividualArt,#mv88Reveal .mv88CapsuleCell[data-open-state="current"] .mv88CapsuleOrb{animation:none!important}}
#mv88Reveal[data-motion="still"] *,#mv88Reveal[data-motion="still"] *::before,#mv88Reveal[data-motion="still"] *::after{animation:none!important;transition:none!important}
#mv88Reveal[data-motion="still"][data-individual="true"] .mv88CapsuleCell[data-open-state="current"] .mv88CapsuleOrb{animation:none!important}
@keyframes mvWoodAxleSpin {
 0%{transform:translate(-50%,-50%) rotate(0deg)}
 66%{transform:translate(-50%,-50%) rotate(338deg)}
 85%{transform:translate(-50%,-50%) rotate(369deg)}
 100%{transform:translate(-50%,-50%) rotate(360deg)}
}
/* The post-settlement crank scene uses the original cabinet image large
   and the actual count of silver, still-unrevealed capsules. */
#mv88Reveal .mvWoodPrelude:not([hidden]){
 width:min(100%,420px,48dvh);margin:5px auto;aspect-ratio:1;border:0;
 background:radial-gradient(ellipse at 51% 46%,transparent 49%,#07140f 100%),url("assets/gacha/forest-machine.webp") center/cover;
 border-radius:12px;
}
#mv88Reveal:not([data-phase]) .mv88Inner{border:0!important;box-shadow:none!important;padding:8px}
#mv88Reveal:not([data-phase]) .mvDeluxeBackdrop{opacity:.16}
#mv88Reveal:not([data-phase])::before,#mv88Reveal:not([data-phase])::after{opacity:.12;animation:none!important}
#mv88Reveal .mvWoodRollout{position:absolute;inset:0;z-index:3;pointer-events:none;contain:layout paint}
#mv88Reveal .mvDeluxeDrop{
 position:absolute;left:var(--roll-x);top:var(--roll-y);width:var(--roll-size);
 aspect-ratio:1;border-radius:50%;pointer-events:none;opacity:1;
 border:1px solid #eef7e7c0;transform:translate(-50%,-50%);
 background:radial-gradient(ellipse 20% 7% at 32% 22%,#fff,transparent),
 radial-gradient(ellipse at 56% 20%,transparent 44%,#15233169 78%,#080f1bdd 100%),
 radial-gradient(circle at 34% 30%,#e2eae7,#8c9d9d 54%,#25383d 92%);
 box-shadow:inset -2px -3px 7px #10232d9a,0 3px 8px #040b09b0;
 animation:mvDeluxeShellDrop .38s var(--roll-delay,590ms) cubic-bezier(.22,.72,.27,1) both;
}
#mv88Reveal .mvDeluxeDrop::after{
 content:"";position:absolute;inset:0;border-radius:50%;pointer-events:none;
 background:linear-gradient(175deg,transparent 43%,#eaf8f36b 46%,#253333b3 49%,transparent 54%);
}
@keyframes mvDeluxeShellDrop {
 0% {transform:translate(calc(-50% + var(--roll-dx)),calc(-50% + var(--roll-dy))) scale(.26);opacity:0}
 25% {transform:translate(calc(-50% + var(--roll-dx)*.8),calc(-50% + var(--roll-dy)*.7 + 14%)) scale(.67) rotate(18deg);opacity:1}
 72% {transform:translate(calc(-50% + var(--roll-dx)*.13),calc(-50% + var(--roll-dy)*.13 + 10%)) scale(1.04) rotate(104deg);opacity:1}
 100% {transform:translate(-50%,-50%) scale(1) rotate(180deg);opacity:1}
}
#mv88Reveal .mv88CapsuleOrb {
 border:1px solid #f0ffefbf;
 background:
  radial-gradient(ellipse 17% 6% at 28% 19%,#fff 0 19%,#ffffffd1 36%,transparent 92%),
  radial-gradient(ellipse 4% 6% at 73% 24%,#fff9 0 26%,transparent 84%),
  radial-gradient(ellipse 35% 25% at 38% 26%,#ffffff5e,transparent 89%),
  radial-gradient(ellipse at 56% 20%,transparent 42%,#15233169 78%,#080f1bdd 100%),
  linear-gradient(165deg,#f2fffd34 0 43%,#14222c3d 47% 54%,transparent 57%),
  radial-gradient(circle at 40% 35%,var(--shell) 12%,var(--shellShade) 77%);
 box-shadow:inset 2px 2px 5px #ffffffa1,inset -6px -7px 12px #071520ab,
   0 .55rem 1.2rem -.3rem #060c19da,0 0 1rem var(--shellGlow);
}
/* Bring the capsule forward from the wooden machine's lower outlet, then
   settle at the center. Presentation only: never changes the awarded card. */
#mv88Reveal[data-phase="1"] .mv88CapsuleOrb {
 animation:mvWoodCapsuleEmerge .75s cubic-bezier(.18,.8,.28,1) both;
}
@keyframes mvWoodCapsuleEmerge {
 0% {transform:translate(0,38%) scale(.24);opacity:0}
 45% {transform:translate(0,22%) scale(.58);opacity:1}
 78% {transform:translate(0,-7%) scale(1.05);opacity:1}
 100% {transform:none;opacity:1}
}
@media(prefers-reduced-motion:reduce) {
 #mv88Reveal[data-phase="1"] .mv88CapsuleOrb {animation:none!important}
}
#mv88Reveal .mv88CapsuleOrb::before {
 inset:-17% -7% 46%;border-bottom:2px solid #102431b8;
 background:linear-gradient(132deg,#effff93b,transparent 28% 59%,#f3fffc42 78%,transparent);
 box-shadow:0 1px 0 #f1ffeecc,0 4px 5px #0b182297,inset 0 -2px 4px #ffffff75;
}
#mv88Reveal .mv88CapsuleOrb::after {
 content:"";position:absolute;inset:8%;border-radius:50%;pointer-events:none;
 background:radial-gradient(ellipse 24% 5% at 58% 87%,#e7fff369,transparent),
 radial-gradient(circle 2px at 74% 62%,#fafcebaf,transparent),
 radial-gradient(circle 1px at 80% 69%,#fafceba8,transparent);
 box-shadow:inset -.18rem -.17rem .45rem #def5ff28;
}
body:is(.forceReduce,.mvGachaEco) #mv88Reveal :is(.mvWoodPrelude::after,.mvDeluxeDrop){animation:none!important}
@media (prefers-reduced-motion:reduce) {
 #mv88Reveal .mvWoodPrelude::after,#mv88Reveal .mvDeluxeDrop{animation:none!important}
}
#mv88Reveal .mv88CapsuleOrb[data-capsule-tone="charge"] { --shell:#c7dada; --shellShade:#527174; --shellGlow:#eefdf9b0 }
#mv88Reveal .mv88CapsuleOrb[data-capsule-tone="N"] { --shell:#44bc83; --shellShade:#13553d; --shellGlow:#74efa8a6 }
#mv88Reveal .mv88CapsuleOrb[data-capsule-tone="R"] { --shell:#429fea; --shellShade:#163e84; --shellGlow:#5fb8ffbd }
#mv88Reveal .mv88CapsuleOrb[data-capsule-tone="SR"] { --shell:#b484e3; --shellShade:#543378; --shellGlow:#be73ffbf }
#mv88Reveal .mv88CapsuleOrb[data-capsule-tone="SSR"] { --shell:#f2c464; --shellShade:#8b510f; --shellGlow:#ffda6cbd }
/* Ten settled cards share the cabinet and the existing effects, but each
   card receives a separate visual capsule. A single draw stays unchanged. */
#mv88Reveal .mv88CapsuleGrid{
 grid-area:1/1;position:relative;z-index:2;box-sizing:border-box;
 display:grid;grid-template-columns:repeat(5,minmax(0,1fr));align-items:center;
 gap:clamp(6px,1.7vw,10px);padding:12px 8px;
 width:min(76vw,21rem);max-width:100%;border:1px solid #d3c89670;
 border-radius:16px;background:#071620bd;box-shadow:0 4px 18px #0008;
}
#mv88Reveal .mv88CapsuleCell{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}
#mv88Reveal .mv88CapsuleGrid .mv88CapsuleOrb{
 grid-area:auto;inline-size:100%;max-inline-size:58px;flex:none;
}
#mv88Reveal .mv88CapsuleLabel{
 font-size:clamp(10px,2.8vw,12px);font-weight:800;line-height:1.2;
 min-height:1.2em;color:#dcebe8;white-space:nowrap;
}
#mv88Reveal .mv88CapsuleLabel[data-tier="N"]{color:#a4ffbf}
#mv88Reveal .mv88CapsuleLabel[data-tier="R"]{color:#b2deff}
#mv88Reveal .mv88CapsuleLabel[data-tier="SR"]{color:#e7c4ff}
#mv88Reveal .mv88CapsuleLabel[data-tier="SSR"]{color:#ffe6a0}
#mv88Reveal .mv88CapsuleGrid .mv88CapsuleOrb[data-capsule-tone="SSR"]{
 outline:2px solid #fff2bd;outline-offset:2px;
}
/* Only existing compositor effects, once per group; no tenfold particle DOM. */
#mv88Reveal[data-phase="1"] .mv88CapsuleGrid .mv88CapsuleOrb{
 animation-duration:.52s;animation-delay:var(--capsule-delay,0ms);
}
#mv88Reveal[data-count="10"] .mv88RankBurst{z-index:1;opacity:.7}
body:is(.forceReduce,.mvGachaEco) #mv88Reveal .mv88CapsuleGrid .mv88CapsuleOrb{animation:none!important;transition:none!important}
@media(prefers-reduced-motion:reduce){#mv88Reveal .mv88CapsuleGrid .mv88CapsuleOrb{animation:none!important;transition:none!important}}
#mv88Reveal .mv88CapsuleOrb[data-capsule-signal="confirmed"] { border-color:#fff1b9 }
#mv88Reveal .mv88CapsuleOrb[data-capsule-tone="LR"] {
 --shell:#f9f6ff; --shellShade:#9faacb; --shellGlow:#f8efffff;
 border-color:#fff;box-shadow:inset 2px 2px 7px #fff,inset -5px -7px 12px #7587a0a6,0 0 24px #ffffffd9,0 0 46px #e1caffb5;
}
#mv88Reveal[data-phase="2"] .mv88CapsuleOrb[data-capsule-signal="confirmed"] {
 animation:mvGuaranteedCapsuleCharge .85s ease-in-out infinite alternate;
}
@keyframes mvGuaranteedCapsuleCharge {
 from{transform:scale(1);filter:brightness(1)}
 to{transform:scale(1.09);filter:brightness(1.6)}
}
@media(prefers-reduced-motion:reduce){#mv88Reveal[data-phase="2"] .mv88CapsuleOrb[data-capsule-signal="confirmed"]{animation:none!important}}

/* One visual pass for every settled rarity. Only the final phase exposes rank,
   except the existing, valid SSR confirmation. Nothing here controls a draw. */
#mv88Reveal .mv88RankBurst{--spark:#e7ffef;--ring:#a6d5c178;--reach:clamp(60px,25vw,112px);position:absolute;inset:0;z-index:6;display:grid;place-items:center;isolation:isolate;pointer-events:none}
#mv88Reveal .mv88RankBurst[hidden]{display:none!important}
#mv88Reveal .mv88RankBurst[data-tier="N"]{--spark:#b4ffc4;--ring:#66e8ad8c}
#mv88Reveal .mv88RankBurst[data-tier="R"]{--spark:#b2ecff;--ring:#3caafbba}
#mv88Reveal .mv88RankBurst[data-tier="SR"]{--spark:#f3cdff;--ring:#c888ffcc;--reach:clamp(68px,26vw,125px)}
#mv88Reveal .mv88RankBurst[data-tier="SSR"]{--spark:#fff4bd;--ring:#e9b642e6;--reach:clamp(74px,29vw,142px)}
#mv88Reveal .mv88RankBurst::before,#mv88Reveal .mv88RankBurst::after{content:"";position:absolute;border:2px solid var(--ring);border-radius:50%;width:clamp(88px,35vw,160px);aspect-ratio:1;box-shadow:0 0 15px var(--ring),inset 0 0 12px var(--ring)}
#mv88Reveal .mv88RankBurst::after{border-style:dotted;transform:scale(1.2)}
#mv88Reveal .mv88RankBurst[data-tier="N"]::after,#mv88Reveal .mv88RankBurst[data-tier="charge"]::after{display:none}
#mv88Reveal .mv88RankBurst i{position:absolute;z-index:1;width:8px;aspect-ratio:1;transform:rotate(var(--angle)) translateX(var(--reach)) rotate(45deg);background:var(--spark);border-radius:1px;box-shadow:0 0 10px var(--spark)}
#mv88Reveal .mv88RankBurst[data-tier="N"] i:nth-child(even),#mv88Reveal .mv88RankBurst[data-tier="charge"] i:nth-child(even){display:none}
#mv88Reveal[data-phase="2"] .mv88RankBurst:not([hidden])::before{animation:mv88PulseRing .85s ease-out both}
#mv88Reveal[data-phase="3"] .mv88RankBurst:not([hidden])::before{animation:mv88ReleaseRing 1.05s ease-out both}
#mv88Reveal[data-phase="3"] .mv88RankBurst i{animation:mv88LaunchSpark .75s var(--beat) ease-out both}
@keyframes mv88PulseRing{from{transform:scale(.55);opacity:.2}to{transform:scale(1.08);opacity:.75}}
@keyframes mv88ReleaseRing{from{transform:scale(.7);opacity:.2}to{transform:scale(1.34);opacity:.7}}
@keyframes mv88LaunchSpark{from{opacity:0;transform:rotate(var(--angle)) translateX(22px) rotate(0deg) scale(.45)}to{opacity:.9;transform:rotate(var(--angle)) translateX(var(--reach)) rotate(45deg) scale(1)}}
body.forceReduce #mv88Reveal .mv88RankBurst,body.mvGachaEco #mv88Reveal .mv88RankBurst,#mv88Reveal.mvSpectacleSuspended .mv88RankBurst,#mv88Reveal.mvSpectacleHidden .mv88RankBurst{display:none!important}
@media(prefers-reduced-motion:reduce){#mv88Reveal .mv88RankBurst{display:none!important}}
#mv88Reveal .mv88GoldScarab { position:absolute; z-index:8; inset:45% auto auto 50%; width:clamp(124px,47vw,202px); height:auto; transform:translate(-50%,-68%); filter:grayscale(1) sepia(1) saturate(1.85) drop-shadow(0 5px 12px #d4af3788); pointer-events:none }
#mv88Reveal .mv88GoldScarab[hidden]{display:none!important}
#mv88Reveal .mv88GoldScarab:not([hidden]){animation:mv88ScarabEnter .48s ease-out both}
@keyframes mv88ScarabEnter {from{opacity:0;transform:translate(-50%,-35%) scale(.75)}to{opacity:1;transform:translate(-50%,-68%) scale(1)}}
@media(prefers-reduced-motion:reduce){#mv88Reveal .mv88GoldScarab{animation:none!important}}

body:not(.forceReduce):not(.mvGachaEco) #mv88Reveal[data-phase="3"]:not(.mvSpectacleSuspended):not(.mvSpectacleHidden) .mv88CapsuleOrb {
 animation:mvCapsuleColorPulse .57s ease-out both;
}
@keyframes mvCapsuleColorPulse {0%,100%{transform:none}55%{transform:scale(1.1)}}
@media(prefers-reduced-motion:reduce){#mv88Reveal .mv88CapsuleOrb{animation:none!important}}
@media(max-height:680px) { #mv88Reveal .mv88Stage {height:auto;min-height:13rem} }
#mv88Reveal.mv103Rare .mvDeluxeBackdrop{filter:saturate(1.6)}
#mv88Reveal .mvDeluxeFinal{font-weight:1000;letter-spacing:.1em;font-size:clamp(16px,5vw,27px);margin:10px auto;color:#fff1c0;text-shadow:0 0 22px var(--deluxe);text-align:center;animation:mvDeluxeFinal .55s ease-out both}
#mv88Reveal.mv88-SSR .mvDeluxeFinal{color:#f1c85c}
#mv88Reveal .mvDeluxeResultCount{font-weight:750;color:#d3ede2;letter-spacing:.08em;font-size:13px;margin:5px 0 10px}
#mv88Reveal .mvDeluxeSpotlight{position:fixed;inset:0;background:radial-gradient(circle at 50% 40%,#ffffffdb 0%,color-mix(in srgb,var(--deluxe) 45%,transparent) 25%,transparent 65%);pointer-events:none;z-index:10;animation:mvDeluxeFlash .85s ease-out forwards}
#mv88Reveal .mv88Results .mv88Card{transform-origin:50% 90%;backface-visibility:hidden}
#mv88Reveal .mv88Results .mv88Card:focus-visible{outline:3px solid #fff}
#mv88Reveal .mv88Results .mv88Card-SSR{background:linear-gradient(135deg,#462f0b,#6f4d12,#100e05);border-width:3px}
#mv88Reveal .mv88Results .mv88Card-SR{background:linear-gradient(135deg,#34204a,#271739,#0b0a1e)}
#mv88Reveal .mv88Results .mv88Card-R{background:linear-gradient(135deg,#113e57,#0e2135)}
#mv88Reveal .mv88Results .mv88Card-N{background:linear-gradient(135deg,#193a31,#0d2520)}
#mv88Reveal .mv88Results .mv88Card>strong{position:relative;z-index:2}
#mv88Reveal .mv88Results .mv88Card::after{content:"✦";position:absolute;right:9px;top:5px;color:#ffe9a9;opacity:.5}
#mv88Reveal .mv88Results .mv88Card-SSR::after{content:"✦ LEGEND ✦";font-size:10px;letter-spacing:.04em;opacity:1}
@keyframes mvDeluxeSpin{to{transform:rotate(360deg)}}
@keyframes mvDeluxeRune{from{opacity:.15;transform:translateY(8px) rotate(-15deg) scale(.75)}to{opacity:1;transform:translateY(-15px) rotate(15deg) scale(1.25)}}
@keyframes mvDeluxePulse{to{filter:blur(40px) brightness(1.5);opacity:.65}}
@keyframes mvDeluxeFinal{from{opacity:0;transform:translateY(30px) scale(.7)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes mvDeluxeFlash{0%{opacity:.95}100%{opacity:0}}
@media(prefers-reduced-motion:reduce){#mv88Reveal .mvDeluxeBackdrop::before,#mv88Reveal .mvDeluxeBackdrop::after,#mv88Reveal .mvDeluxePortal,#mv88Reveal .mvDeluxeGlyph,#mv88Reveal .mvDeluxeCapsuleGlow,#mv88Reveal .mvDeluxeFinal,#mv88Reveal .mvDeluxeSpotlight{animation:none!important}#mv88Reveal .mvDeluxeSpotlight{display:none}#mv88Reveal .mvDeluxeChapter span{transition:none}}
.forceReduce #mv88Reveal .mvDeluxeSpotlight{display:none}
#mv88Reveal:is([data-deluxe-complete],.mvSpectacleSuspended,.mvSpectacleHidden) .mvDeluxeBackdrop::before,
#mv88Reveal:is([data-deluxe-complete],.mvSpectacleSuspended,.mvSpectacleHidden) .mvDeluxeBackdrop::after,
#mv88Reveal.mvSpectacleSuspended :is(.mvDeluxePortal,.mvDeluxeGlyph,.mvDeluxeCapsuleGlow){animation-play-state:paused}

/* Tap-to-open capsules. The two real hemisphere elements are separated in
   the plane of the screen; the shell has specular reflections and a visible
   translucent top, but its neutral contents never expose an unopened award. */
#mv88Reveal[data-individual="true"]{align-items:flex-start;padding:12px;overflow:auto}
#mv88Reveal[data-individual="true"] .mv88Inner{margin:auto;max-width:410px}
#mv88Reveal[data-individual="true"] .mv88CapsuleScene{width:min(100%,320px)!important;min-height:0!important}
#mv88Reveal .mv88CapsuleCell{border:1px solid transparent;background:none;padding:4px 1px;color:#fff;cursor:pointer;min-width:0;min-height:44px;border-radius:8px;touch-action:manipulation}
#mv88Reveal .mv88CapsuleCell:disabled{cursor:default;opacity:1}
#mv88Reveal .mv88CapsuleCell:not(:disabled){border-color:#f7d978;background:#fff7bc15;box-shadow:0 0 9px #f9e7a56b}
#mv88Reveal .mv88CapsuleCell:focus-visible{outline:3px solid #fff6aa;outline-offset:1px}
#mv88Reveal .mv88SingleCapsule{position:relative;grid-area:1/1;width:min(100%,240px);display:grid;place-items:center}
#mv88Reveal .mv88SingleCapsule .mv88CapsuleCell{min-width:145px;min-height:125px;padding:10px}
#mv88Reveal .mv88CapsuleOrb,#mv88Reveal .mv88ManualShell{
 --shell:#aebbc1;--shellShade:#44545c;--shellGlow:#d4e0df66;
 display:block;position:relative;isolation:isolate;overflow:visible;border:0;background:none;box-shadow:none;
 clip-path:none!important;transform:none!important;filter:none!important;opacity:1!important
}
#mv88Reveal .mv88CapsuleOrb::before,#mv88Reveal .mv88CapsuleOrb::after{content:none!important}
#mv88Reveal .mv88CapsuleOrb .mv88ShellTop,#mv88Reveal .mv88ManualShell .mv88ShellTop,
#mv88Reveal .mv88CapsuleOrb .mv88ShellBottom,#mv88Reveal .mv88ManualShell .mv88ShellBottom{
 position:absolute;left:0;width:100%;height:50%;box-sizing:border-box;border:1px solid #effffbe0;
 transition:transform .7s cubic-bezier(.2,.7,.2,1),background .3s ease;pointer-events:none
}
#mv88Reveal .mv88ShellTop{
 top:0;border-radius:50% 50% 9% 9% / 100% 100% 8% 8%;
 background:radial-gradient(ellipse 34% 18% at 29% 40%,#ffffffdb 0%,#ffffff60 40%,transparent 100%),
 linear-gradient(135deg,#ffffffc9 0%,#ebfff433 16%,transparent 30%,#defaff58 58%,#182b3a9c 99%),
 radial-gradient(ellipse at 36% 30%,color-mix(in srgb,var(--shell) 78%,#fffe) 0%,color-mix(in srgb,var(--shell) 63%,transparent) 50%,var(--shellShade) 100%);
 box-shadow:inset 2px 2px 4px #fff9,inset -3px -2px 7px #152734aa,0 2px 4px #102b27;
}
#mv88Reveal .mv88ShellBottom{
 top:50%;border-radius:9% 9% 50% 50% / 8% 8% 100% 100%;
 background:radial-gradient(ellipse at 32% 8%,#fff8,transparent 42%),
 linear-gradient(130deg,var(--shell) 4%,var(--shellShade) 96%);
 box-shadow:inset 1px 2px 4px #effff788,inset -5px -5px 8px #14252c9e,0 4px 7px #0008;
}
#mv88Reveal .mv88ShellTop::after,#mv88Reveal .mv88ShellBottom::before{
 content:"";position:absolute;left:2%;right:2%;height:16%;border-radius:50%;
 background:linear-gradient(180deg,#c1dee2,#486270 46%,#314353 65%,#d8e9ef);
 box-shadow:0 0 2px #fff6;
}
#mv88Reveal .mv88ShellTop::after{bottom:-6%}
#mv88Reveal .mv88ShellBottom::before{top:-6%}
#mv88Reveal .mv88CapsuleCell:is([data-open-state="opening"],[data-open-state="opened"]) .mv88ShellTop,
#mv88Reveal .mv88ManualShell[data-open-state="opening"] .mv88ShellTop{transform:translateY(-70%) rotate(-8deg)}
#mv88Reveal .mv88CapsuleCell:is([data-open-state="opening"],[data-open-state="opened"]) .mv88ShellBottom,
#mv88Reveal .mv88ManualShell[data-open-state="opening"] .mv88ShellBottom{transform:translateY(70%) rotate(8deg)}
#mv88Reveal[data-individual="true"] .mv88CapsuleGrid{gap:5px!important;padding:6px 1px!important}
#mv88Reveal[data-individual="true"] .mv88CapsuleGrid .mv88CapsuleCell{min-height:55px!important}
#mv88Reveal[data-individual="true"] .mv88CapsuleGrid .mv88CapsuleOrb{width:clamp(21px,7vw,34px)!important;height:auto!important;animation:none!important}
#mv88Reveal[data-individual="true"] .mv88CapsuleGrid .mv88CapsuleCell:is([data-open-state="opening"],[data-open-state="opened"]) .mv88CapsuleOrb{clip-path:none!important;transform:none!important;filter:none!important;opacity:1!important}
#mv88Reveal .mv88ManualShell{margin:42px auto;inline-size:min(42vw,19vh,118px);aspect-ratio:1;filter:drop-shadow(0 0 12px var(--shellGlow))!important}
#mv88Reveal[data-individual="true"] .mv88CapsuleOrb{animation:none!important}
#mv88Reveal .mv88ManualShell[data-open-state="opening"] .mv88ShellTop{animation:mvManualHalfTop 1.2s cubic-bezier(.24,.6,.25,1) both}
#mv88Reveal .mv88ManualShell[data-open-state="opening"] .mv88ShellBottom{animation:mvManualHalfBottom 1.2s cubic-bezier(.24,.6,.25,1) both}
@keyframes mvManualHalfTop{0%,20%{transform:none}100%{transform:translateY(-70%) rotate(-8deg)}}
@keyframes mvManualHalfBottom{0%,20%{transform:none}100%{transform:translateY(70%) rotate(8deg)}}
#mv88Reveal .mv88ManualShell[data-open-state="opening"]{animation:mvManualArrival .72s both}
@keyframes mvManualArrival{0%{opacity:.8;transform:scale(.7)}100%{opacity:1;transform:scale(1)}}
#mv88Reveal :is(.mv88CapsuleOrb,.mv88ManualShell)[data-capsule-tone="N"]{--shell:#44bc83;--shellShade:#13553d;--shellGlow:#74efa8a6}
#mv88Reveal :is(.mv88CapsuleOrb,.mv88ManualShell)[data-capsule-tone="R"]{--shell:#429fea;--shellShade:#163e84;--shellGlow:#5fb8ffbd}
#mv88Reveal :is(.mv88CapsuleOrb,.mv88ManualShell)[data-capsule-tone="SR"]{--shell:#d6a7fc;--shellShade:#663091;--shellGlow:#da8dff}
#mv88Reveal :is(.mv88CapsuleOrb,.mv88ManualShell)[data-capsule-tone="SSR"]{--shell:#ffe180;--shellShade:#926115;--shellGlow:#ffda68}
#mv88Reveal :is(.mv88CapsuleOrb,.mv88ManualShell)[data-capsule-tone="LR"]{--shell:#fbfbff;--shellShade:#ada2cf;--shellGlow:#eecbff}
#mv88Reveal :is(.mv88CapsuleOrb,.mv88ManualShell)[data-capsule-tone="LR"] .mv88ShellTop,
#mv88Reveal :is(.mv88CapsuleOrb,.mv88ManualShell)[data-capsule-tone="LR"] .mv88ShellBottom{
 background:linear-gradient(125deg,#fff9 7%,#fbd8f7 19%,#dce8ff 35%,#a6f4f7 48%,#f8ebad 64%,#e8bfff 80%,#fff 93%);
 border-color:#fff;box-shadow:inset 0 0 8px #fff,0 0 12px #f1e7ff;
}
#mv88Reveal .mv88RankBurst[data-tier="LR"]{--spark:#f8e5ff;--ring:#e9dcff;--reach:clamp(74px,29vw,142px)}
#mv88Reveal .mv88RankBurst[data-tier="LR"] i:nth-child(3n){background:#f9e49a;box-shadow:0 0 10px #ffe5a1}
#mv88Reveal .mv88RankBurst[data-tier="LR"] i:nth-child(3n+1){background:#c6f9ff;box-shadow:0 0 10px #a6f5ff}
#mv88Reveal[data-opening-index][data-active-tier="SR"] .mv88Individual,
#mv88Reveal[data-opening-index][data-active-tier="SSR"] .mv88Individual,
#mv88Reveal[data-opening-index][data-active-tier="LR"] .mv88Individual{position:relative}
#mv88Reveal[data-opening-index][data-active-tier="SR"] :is(.mv88Individual,.mv88SingleCapsule)::before,
#mv88Reveal[data-opening-index][data-active-tier="SSR"] :is(.mv88Individual,.mv88SingleCapsule)::before,
#mv88Reveal[data-opening-index][data-active-tier="LR"] :is(.mv88Individual,.mv88SingleCapsule)::before{
 content:"";position:absolute;inset:0;pointer-events:none;
 background:radial-gradient(ellipse,#f8cdff9e,transparent 72%);animation:mvCapsuleRadiance 1.25s ease-out both;
}
#mv88Reveal[data-opening-index][data-active-tier="SSR"] :is(.mv88Individual,.mv88SingleCapsule)::before{background:radial-gradient(ellipse,#ffec8ebd,transparent 72%)}
#mv88Reveal[data-opening-index][data-active-tier="SSR"] :is(.mv88Individual,.mv88SingleCapsule)::after{
 content:"";position:absolute;inset:6% 5%;pointer-events:none;z-index:2;
 background:linear-gradient(145deg,transparent 10%,#ffdf70 11% 13%,#fff8bd 14%,transparent 15% 54%,#fff 56%,transparent 58%);
 clip-path:polygon(11% 0,43% 38%,25% 42%,51% 75%,44% 43%,66% 39%,40% 0,50% 0,78% 43%,59% 49%,75% 100%,27% 40%,42% 37%,0 0);
 animation:mvCapsuleLightning .8s ease-out both;filter:drop-shadow(0 0 8px #ffdf64)
}
#mv88Reveal[data-opening-index][data-active-tier="LR"] :is(.mv88Individual,.mv88SingleCapsule)::before{
 background:conic-gradient(from 10deg,#ffb9ce7f,#ffe59a8c,#b5ffda7f,#9eeaff7f,#bbb3ff7f,#ffb9ce7f);
 border-radius:50%;-webkit-mask-image:radial-gradient(ellipse,#000 0%,transparent 72%);mask-image:radial-gradient(ellipse,#000 0%,transparent 72%);animation:mvCapsuleRadiance 1.5s ease-out both
}
@keyframes mvCapsuleRadiance{0%{opacity:.2;transform:scale(.65)}35%{opacity:1;transform:scale(1.1)}100%{opacity:.35;transform:scale(1)}}
@keyframes mvCapsuleLightning{0%{opacity:0}30%{opacity:.95}100%{opacity:.15}}
#mv88Reveal[data-individual="true"] .mvDeluxeChapter,#mv88Reveal[data-individual="true"] .mvDeluxeSceneLabel{display:none!important}
#mv88Reveal[data-individual="true"] .mv88IndividualCard{min-height:0}
#mv88Reveal[data-individual="true"] .mv88IndividualCard:not([data-card-index]):empty{display:none}
#mv88Reveal[data-individual="true"] .mv88IndividualArt{max-height:min(27vh,190px);width:auto;max-width:100%;object-fit:contain}
#mv88Reveal[data-motion="still"] :is(.mv88ShellTop,.mv88ShellBottom){transition:none!important}
#mv88Reveal[data-motion="still"] :is(.mv88Individual,.mv88SingleCapsule)::before,#mv88Reveal[data-motion="still"] :is(.mv88Individual,.mv88SingleCapsule)::after{display:none!important}
`;
function build(overlay){
 if(overlay.dataset.deluxeReady)return;
 const inner=overlay.querySelector('.mv88Inner');
 const stage=overlay.querySelector('.mv88Stage');
 const result=overlay.querySelector('.mv88Results');
 const title=overlay.querySelector('.mv88Title');
 if(!inner||!stage||!result||!title)return;
 overlay.dataset.deluxeReady='1';
 const backdrop=document.createElement('div');backdrop.className='mvDeluxeBackdrop';backdrop.setAttribute('aria-hidden','true');overlay.prepend(backdrop);
 const chapter=document.createElement('div');chapter.className='mvDeluxeChapter';chapter.setAttribute('aria-hidden','true');
 for(let i=0;i<3;i++){const dot=document.createElement('span');chapter.append(dot)}
 title.after(chapter);
 const label=document.createElement('div');label.className='mvDeluxeSceneLabel';label.setAttribute('aria-live','off');chapter.after(label);
 const portal=document.createElement('div');portal.className='mvDeluxePortal';portal.setAttribute('aria-hidden','true');stage.prepend(portal);
 const glow=document.createElement('div');glow.className='mvDeluxeCapsuleGlow';glow.setAttribute('aria-hidden','true');stage.prepend(glow);
 if(!reduceMotion()&&overlay.dataset.motion!=='still'){
  const glyphs=document.createElement('div');glyphs.className='mvDeluxeGlyphs';glyphs.setAttribute('aria-hidden','true');
  for(let i=0;i<12;i++){
   const p=document.createElement('span');p.className='mvDeluxeGlyph';p.textContent=i%3===0?'✧':i%3===1?'✦':'✳';
   p.style.setProperty('--lx', (5+(i*47)%86)+'%');p.style.setProperty('--ly',(7+(i*29)%74)+'%');
   p.style.setProperty('--fs',(12+(i%5)*5)+'px');
   p.style.setProperty('--dur',(1.5+(i%4)*.45)+'s');
   p.style.setProperty('--delay',(-i*.22)+'s');glyphs.append(p);
  }
  stage.prepend(glyphs);
 }
 const final=document.createElement('div');final.className='mvDeluxeFinal';final.hidden=true;
 const count=document.createElement('div');count.className='mvDeluxeResultCount';count.hidden=true;
 result.before(final,count);
 let completed=false,seenPhase='',flashTimer;
 const rootObserver=new MutationObserver(sync);
 function sync(){
  const done=!result.hidden;
  const phase=overlay.dataset.phase||'0';
  if(done){
   if(completed)return;completed=true;
   overlay.dataset.deluxeComplete='1';
   const cards=[...result.querySelectorAll('.mv88Card')];
   const rarity=cards.some(x=>x.classList.contains('mv88Card-LR'))?'LR':cards.some(x=>x.classList.contains('mv88Card-SSR'))?'SSR':cards.some(x=>x.classList.contains('mv88Card-SR'))?'SR':cards.some(x=>x.classList.contains('mv88Card-R'))?'R':'N';
   final.textContent=(rarity==='SSR'||rarity==='LR')?caption('legend'):rarity==='SR'?caption('rare'):cards.length===10?caption('ten'):caption('companion');
   count.textContent=caption(cards.length===1?'one':'many',cards.length);
   final.hidden=false;count.hidden=false;chapter.hidden=true;label.hidden=true;
   if(!reduceMotion()&&overlay.dataset.motion!=='still'&&!document.hidden){
    const flash=document.createElement('div');flash.className='mvDeluxeSpotlight';flash.setAttribute('aria-hidden','true');overlay.append(flash);
    const removeFlash=()=>{clearTimeout(flashTimer);flash.remove()};
    flash.addEventListener('animationend',removeFlash,{once:true});
    flash.addEventListener('animationcancel',removeFlash,{once:true});
    flashTimer=setTimeout(removeFlash,1000);
   }
   return;
  }
  if(phase===seenPhase)return;seenPhase=phase;
  chapter.hidden=false;label.hidden=false;
  const current=Math.min(3,Math.max(1,Number(phase)||1));
  [...chapter.children].forEach((dot,i)=>{dot.className=i+1<current?'mvDeluxeDone':i+1===current?'mvDeluxeActive':''});
  label.textContent=current===1?caption('gate'):current===2?caption('stars'):caption('emerge');
 }
 rootObserver.observe(overlay,{subtree:true,attributes:true,attributeFilter:['data-phase','hidden'],childList:true});
 sync();
 const cleanObserver=new MutationObserver(()=>{if(!overlay.isConnected){cleanObserver.disconnect();rootObserver.disconnect();clearTimeout(flashTimer)}});
 cleanObserver.observe(document.body,{childList:true});
}
function start(){
 function scan(){
  const overlay=document.getElementById('mv88Reveal');
  if(overlay)build(overlay);
 }
 const observer=new MutationObserver(scan);
 function resume(){
  observer.observe(document.body,{childList:true});
  scan();
 }
 resume();
 window.addEventListener('pagehide',()=>observer.disconnect());
 window.addEventListener('pageshow',event=>{if(event.persisted)resume()});
}
window.mushiverseGachaResultText=(key,count)=>Object.hasOwn(captions,'result_'+key)?caption('result_'+key,count):undefined;
const s=document.createElement('style');s.id='mvDeluxeEffects';s.textContent=CSS;document.head.append(s);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
