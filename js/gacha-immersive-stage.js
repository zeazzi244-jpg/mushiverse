/* MUSHIVERSE: immersive gacha stage (presentation only; draw and wallet logic remain unchanged). */
(()=>{'use strict';
const stageLanguages=['ko','zh-Hans','zh-Hant','es','fr','de'];
const stageCopy={
  "Gacha audio and effects": ["뽑기 소리 및 연출", "扭蛋音效与动画", "扭蛋音效與動畫", "Sonido y efectos del gacha", "Son et effets du gacha", "Ton und Effekte der Ziehung"],
  "Gacha battery saver": ["뽑기 절전 모드", "扭蛋省电模式", "扭蛋省電模式", "Ahorro de batería del gacha", "Économie de batterie du gacha", "Energiesparmodus für Ziehungen"],
  "Sound effects": ["효과음", "音效", "音效", "Efectos de sonido", "Effets sonores", "Soundeffekte"],
  "Mute": ["음소거", "静音", "靜音", "Silenciar", "Couper le son", "Stummschalten"],
  "✦ Open full-screen gacha": [
    "✦ 전체 화면으로 열기",
    "✦ 全屏打开扭蛋机",
    "✦ 全螢幕開啟扭蛋機",
    "✦ Abrir a pantalla completa",
    "✦ Ouvrir en plein écran",
    "✦ Im Vollbild öffnen"
  ],
  "Open the gacha machine full screen": [
    "뽑기 기계 전체 화면으로 열기",
    "全屏打开扭蛋机",
    "全螢幕開啟扭蛋機",
    "Abrir la máquina a pantalla completa",
    "Ouvrir la machine en plein écran",
    "Gacha-Automat im Vollbild öffnen"
  ],
  "× Close": [
    "× 닫기",
    "× 关闭",
    "× 關閉",
    "× Cerrar",
    "× Fermer",
    "× Schließen"
  ],
  "✦ Turn the handle to summon a capsule ✦": [
    "손잡이를 돌려 캡슐을 뽑으세요",
    "转动把手抽取扭蛋",
    "轉動把手抽取扭蛋",
    "Gira la manivela para sacar una cápsula",
    "Tournez la poignée pour obtenir une capsule",
    "Drehe die Kurbel für eine Kapsel"
  ],
  "✦ Mythical Insect Gacha": [
    "✦ 환상의 곤충 뽑기",
    "✦ 幻想昆虫扭蛋",
    "✦ 幻想昆蟲扭蛋",
    "✦ Gacha de insectos fantásticos",
    "✦ Gacha des insectes fantastiques",
    "✦ Gacha der fantastischen Insekten"
  ],
  "Drop rates per draw": [
    "1회당 등장 확률",
    "单次抽取概率",
    "單次抽取機率",
    "Probabilidades por tirada",
    "Probabilités par tirage",
    "Chancen pro Ziehung"
  ],
  "LR is not available in the free gacha.": [
    "무료 뽑기에는 LR이 나오지 않습니다.",
    "免费扭蛋不包含 LR。",
    "免費扭蛋不包含 LR。",
    "El gacha gratuito no incluye cartas LR.",
    "Le gacha gratuit ne contient pas de cartes LR.",
    "In kostenlosen Ziehungen gibt es keine LR-Karten."
  ],
  "View owned cards": [
    "보유 카드 보기",
    "查看已拥有的卡片",
    "查看已擁有的卡片",
    "Ver mis cartas",
    "Voir mes cartes",
    "Eigene Karten ansehen"
  ],
  "Gacha audio": [
    "뽑기 음량",
    "扭蛋音量",
    "扭蛋音量",
    "Volumen del gacha",
    "Volume du gacha",
    "Gacha-Lautstärke"
  ],
  "SSR · Mythical insect": [
    "SSR · 환상의 곤충",
    "SSR · 幻想昆虫",
    "SSR · 幻想昆蟲",
    "SSR · Insecto fantástico",
    "SSR · Insecte fantastique",
    "SSR · Fantastisches Insekt"
  ],
  "Drop rate 0.1% · Discover what awaits": [
    "등장 확률 0.1%",
    "出现概率 0.1%",
    "出現機率 0.1%",
    "Probabilidad del 0,1 %",
    "Probabilité de 0,1 %",
    "Chance: 0,1 %"
  ],
  "1 draw: 50 coins · 10 draws: 450 coins": [
    "1회 50코인 · 10회 450코인",
    "单抽50金币 · 十连450金币",
    "單抽50金幣 · 十連450金幣",
    "1 tirada: 50 monedas · 10: 450",
    "1 tirage : 50 pièces · 10 : 450",
    "1 Ziehung: 50 Münzen · 10: 450"
  ],
  "Draw once · 50 coins / 1 ticket": [
    "1회 뽑기 · 50코인 또는 티켓 1장",
    "抽1次 · 50金币或1张券",
    "抽1次 · 50金幣或1張券",
    "1 tirada · 50 monedas o 1 boleto",
    "1 tirage · 50 pièces ou 1 ticket",
    "1 Ziehung · 50 Münzen oder 1 Ticket"
  ],
  "Draw 10 · 450 coins": [
    "10회 뽑기 · 450코인",
    "抽10次 · 450金币",
    "抽10次 · 450金幣",
    "10 tiradas · 450 monedas",
    "10 tirages · 450 pièces",
    "10 Ziehungen · 450 Münzen"
  ],
  "Turn the handle in an arc, then release when it glows to draw once.": [
    "손잡이를 원호로 돌리다가 빛나면 놓으세요.",
    "沿弧线转动把手，发光时松开即可抽取一次。",
    "沿弧線轉動把手，發光時鬆開即可抽取一次。",
    "Gira la manivela en arco y suéltala cuando brille para sacar una cápsula.",
    "Tournez la poignée en arc de cercle et relâchez-la quand elle brille pour tirer une capsule.",
    "Drehe die Kurbel im Bogen und lass sie los, sobald sie leuchtet."
  ],
  "Gacha machine": [
    "뽑기 기계",
    "扭蛋机",
    "扭蛋機",
    "Máquina de gacha",
    "Machine à capsules",
    "Gacha-Automat"
  ],
  "Turn the handle for one draw": [
    "손잡이를 돌려 1회 뽑기",
    "转动把手抽1次",
    "轉動把手抽1次",
    "Girar para una tirada",
    "Tourner pour un tirage",
    "Kurbel für eine Ziehung drehen"
  ],
  "Gacha machine carved into a forest tree stump": [
    "숲의 그루터기를 깎아 만든 뽑기 기계",
    "用林间树桩雕成的扭蛋机",
    "用林間樹樁雕成的扭蛋機",
    "Máquina tallada en un tocón del bosque",
    "Machine sculptée dans une souche d’arbre",
    "Aus einem Baumstumpf geschnitzter Gacha-Automat"
  ]
};
const stageLanguage=()=>typeof globalPreferredLanguage==='function'?globalPreferredLanguage():document.documentElement.lang;
const tr=(ja,en)=>stageLanguage()==='ja'?ja:stageCopy[en]?.[stageLanguages.indexOf(stageLanguage())]??en;
const knownLabel=(value,ja,en)=>value===ja||value===en||stageCopy[en]?.includes(value);
const css=`
#mv101Machine.mvImmersive{position:fixed!important;inset:0!important;box-sizing:border-box!important;width:100%!important;max-width:none!important;height:100dvh!important;margin:0!important;padding:calc(env(safe-area-inset-top) + 56px) 14px calc(env(safe-area-inset-bottom) + 14px)!important;border-radius:0!important;z-index:2147483500!important;overflow-y:auto!important;overscroll-behavior:contain;background:radial-gradient(ellipse at 50% 30%,#295d3c 0%,#09251e 55%,#04130f 100%)!important;color:#f7f2d8!important;box-shadow:none!important;display:flex;flex-direction:column;align-items:center;gap:10px;isolation:isolate}
#mv101Machine.mvImmersive:before{content:"";position:fixed;inset:0;pointer-events:none;background:repeating-conic-gradient(from 0deg at 50% 42%,#eac2680b 0 9deg,transparent 9deg 21deg);animation:mvImmersiveRays 16s linear infinite;z-index:-1}
#mv101Machine.mvImmersive h2{color:#ffdfa0!important;font-size:clamp(22px,5vw,30px)!important;text-shadow:0 0 18px #dba85188}
#mv101Machine.mvImmersive .mvWoodMachine{width:min(100%,min(61dvh,520px))!important;flex:none;box-shadow:0 0 0 2px #f5d78a70,0 0 40px #efbf5688,0 24px 65px #0009!important;animation:mvImmersiveArrival .65s cubic-bezier(.18,.85,.18,1) both}
#mv101Machine.mvImmersive .mvWoodActions{width:min(100%,520px);display:flex;gap:8px}
#mv101Machine.mvImmersive .mvWoodActions button{flex:1;min-width:0;min-height:44px;touch-action:manipulation;white-space:normal;overflow-wrap:anywhere}
#mv101Machine.mvImmersive .mvWoodBalance{margin:0}
#mv101Machine.mvImmersive .mvGachaOdds,#mv101Machine.mvImmersive .mvWoodAudio,#mv101Machine.mvImmersive .mvGachaRarityHint{width:min(100%,520px)}
#mv101Machine.mvImmersive .mvWoodMachine img{width:100%!important}
#mvImmersiveOpen{margin:6px auto 10px;padding:12px 20px;border:1px solid #d4af62;border-radius:100px;background:linear-gradient(140deg,#174e39,#2e7653);color:#fff7d6;font-weight:900;min-height:44px;box-shadow:0 4px 12px #08271e35}
#mvImmersiveClose{position:fixed;top:calc(env(safe-area-inset-top) + 9px);right:14px;z-index:2147483550;min-height:44px;padding:9px 16px;border-radius:99px;border:1px solid #f0d99b;background:#0c3429;color:#fff;font-weight:900}
#mvImmersiveInstruction{font-weight:800;color:#fce2a2;letter-spacing:.04em;text-align:center}
#mv101Machine.mvImmersive #mvImmersiveOpen{display:none}
#mv101Machine.mvImmersive .mvWoodCollection{flex:none}
#mv101Machine .mvWoodMachine img{cursor:zoom-in}
#mv101Machine.mvImmersive .mvWoodMachine img{cursor:default}
#mv88Reveal:before,#mv88Reveal:after{content:"";position:fixed;inset:-35%;pointer-events:none;background:repeating-conic-gradient(from 0deg at 50% 50%,transparent 0deg 13deg,#e5d48112 14deg 18deg,transparent 19deg 34deg);animation:mvImmersiveRays 11s linear infinite;z-index:-1}
#mv88Reveal:after{inset:15%;border-radius:50%;background:radial-gradient(circle,transparent 25%,#d2ab4d20 42%,transparent 65%);animation:mvImmersiveBreath 1.6s ease-in-out infinite alternate}
#mv88Reveal .mv88Stage{min-height:min(42dvh,390px)}
#mv88Reveal .mv88Title{text-shadow:0 0 12px #ffe09b,0 0 36px #c29b61}
#mv88Reveal.mv88-SSR .mv88Title,#mv88Reveal.mv103Rare .mv88Title{animation:mvImmersiveBreath .55s ease-in-out infinite alternate;color:#ffe6a1}
/* Focus-only cabinet treatment: original forest art, restrained background,
   visible real odds and prices, one physical crank with a count setting. */
html body[data-screen="gacha"][data-game-mode="gacha-battle"] main > #gacha{
 background:radial-gradient(ellipse at 50% 32%,#183327,#081610 72%)!important;
}
#gacha.mvGachaMinimal #mv101Machine:not(.mvImmersive) .mvWoodMachine{
 width:min(100%,460px,56dvh);margin:5px auto 2px;background:none!important;
 border:0!important;border-radius:4px;
}
#gacha #mv101Machine .mvWoodMachine > img{
 -webkit-mask-image:radial-gradient(ellipse 64% 60% at 50% 48%,#000 63%,transparent 98%);
 mask-image:radial-gradient(ellipse 64% 60% at 50% 48%,#000 63%,transparent 98%);
}
#gacha #mv101Machine .mvCrankSelection{
 display:grid;grid-template-columns:auto 1fr 1fr;align-items:center;gap:6px;text-align:center;
 width:min(100%,440px);margin:6px auto;color:#cbd9c9;font-size:12px;
}
#gacha #mv101Machine .mvCrankSelection > button{
 min-height:44px;border-radius:10px;background:#18291e;border:1px solid #536958;color:#e8e6cf;
 font-size:15px;font-weight:750;touch-action:manipulation;
}
#gacha #mv101Machine .mvCrankSelection > button[aria-pressed="true"]{
 border-color:#e7c884;background:#51472a;color:#fff1bd;box-shadow:inset 0 0 0 1px #b8964e80;
}
#gacha #mv101Machine .mvCrankSelection small{white-space:normal;line-height:1.25}
#gacha #mv101Machine #mvFocusDraw{display:none!important}
#gacha #mv101Machine .mvWoodHeader #mvImmersiveOpen{
 margin:0;padding:5px 7px;min-width:44px;min-height:44px;font-size:.7rem;max-width:7rem;
 border-radius:10px;line-height:1.25;
}
#gacha #mv101Machine #mvFocusMute{
 flex:none;min-width:44px;min-height:44px;margin:0;padding:5px 8px;
 background:#18291e;border:1px solid #526958;border-radius:10px;color:#f2deb0;font-size:15px;
}
#gacha #mv101Machine #mvFocusMute[aria-pressed="true"]{opacity:.74}
#gacha #mv101Machine.mvImmersive{
 padding:calc(env(safe-area-inset-top) + 10px) 12px calc(env(safe-area-inset-bottom) + 12px)!important;
 background:radial-gradient(ellipse at 50% 35%,#173629,#081610 72%)!important;
 gap:5px!important;
}
#gacha #mv101Machine.mvImmersive:before{display:none!important}
#gacha #mv101Machine.mvImmersive #mvImmersiveClose{
 position:absolute;left:12px;right:auto;top:calc(env(safe-area-inset-top) + 10px);
 padding:5px 8px;min-height:44px;border-radius:10px;font-size:12px;
}
#gacha #mv101Machine.mvImmersive .mvWoodHeader{
 order:0;width:min(100%,440px);box-sizing:border-box;min-height:44px;
 padding-left:70px;margin:0;text-align:center;justify-content:center;
}
#gacha #mv101Machine.mvImmersive .mvWoodHeader h2{
 flex:1;font-size:clamp(16px,5vw,20px)!important;margin:0;text-shadow:none!important
}
#gacha #mv101Machine.mvImmersive .mvWoodClock{display:none}
#gacha #mv101Machine.mvImmersive .mvWoodBalance{order:1;margin:0 auto!important;max-width:100%}
#gacha #mv101Machine.mvImmersive #mvPreDrawOdds{
 order:2;width:min(100%,440px);margin:0 auto;padding:7px 9px;font-size:11px;flex:none;
}
#gacha #mv101Machine.mvImmersive .mvWoodMachine{
 order:3;width:min(100%,440px,47dvh)!important;flex:none;margin:0 auto!important;
 background:none!important;border:0!important;border-radius:0;box-shadow:none!important;animation:none!important;
}
@media(min-height:800px){
 #gacha #mv101Machine.mvImmersive .mvWoodMachine{order:2;width:min(100%,440px,47dvh)!important}
 #gacha #mv101Machine.mvImmersive #mvPreDrawOdds{order:3}
}
#gacha #mv101Machine.mvImmersive .mvCrankSelection{order:4;margin:0 auto}
#gacha #mv101Machine.mvImmersive #mvFocusDraw{
 order:5;display:block!important;width:min(100%,440px);min-height:54px;flex:none;
 background:linear-gradient(180deg,#f1d990,#c29a4e)!important;color:#1a271c!important;
 border:1px solid #f5dfa8;border-radius:12px;font-weight:850;font-size:15px;
}
#gacha #mv101Machine.mvImmersive #mvFocusDraw:disabled{opacity:.5}
#gacha #mv101Machine.mvImmersive .mvWoodActions{order:6;margin:0 auto!important}
#gacha #mv101Machine.mvImmersive .mvWoodActions > :is(#mv77Draw,#mv77Ten,#mvPaidCoinSingle,#mvPaidCoinTen){display:none!important}
#gacha #mv101Machine.mvImmersive #mvCabinetMessage{order:7;width:min(100%,440px);margin:3px auto}
#gacha #mv101Machine.mvImmersive :is(.mvGachaOdds,.mvWoodAudio,.mvGachaRarityHint,.mvWoodCollection,#mvGachaOptionsToggle,#mvImmersiveInstruction){display:none!important}
#gacha #mv101Machine.mvImmersive #mvWoodStatus{
 position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;
}
@media(max-height:760px){
 #gacha #mv101Machine.mvImmersive .mvWoodMachine{width:min(100%,380px,38dvh)!important}
 #gacha #mv101Machine.mvImmersive #mvPreDrawOdds{font-size:10px;padding:4px 7px}
}
@keyframes mvImmersiveRays{to{transform:rotate(360deg)}}@keyframes mvImmersiveArrival{from{transform:scale(.78) translateY(30px);opacity:.4}to{transform:scale(1) translateY(0);opacity:1}}@keyframes mvImmersiveBreath{to{filter:brightness(1.45);transform:scale(1.035)}}
@media(prefers-reduced-motion:reduce){#mv101Machine.mvImmersive:before,#mv101Machine.mvImmersive .mvWoodMachine,#mv88Reveal:before,#mv88Reveal:after,#mv88Reveal.mv88-SSR .mv88Title,#mv88Reveal.mv103Rare .mv88Title{animation:none!important}}
.forceReduce #mv101Machine.mvImmersive:before,.forceReduce #mv101Machine.mvImmersive .mvWoodMachine,.forceReduce #mv88Reveal:before,.forceReduce #mv88Reveal:after,.forceReduce #mv88Reveal.mv88-SSR .mv88Title,.forceReduce #mv88Reveal.mv103Rare .mv88Title{animation:none!important}
body.mvGachaEco #mv101Machine *,
body.mvGachaEco #mv101Machine:before,
body.mvGachaEco #mv101Machine:after,
body.mvGachaEco #mv88Reveal,
body.mvGachaEco #mv88Reveal *,
body.mvGachaEco #mv88Reveal:before,
body.mvGachaEco #mv88Reveal:after{
 animation:none!important;
 transition:none!important;
}
`;
const crankModeWords={
 ja:['ハンドル回数','1回','10連','ハンドルを回して1回引く','ハンドルを回して10連引く','音を消す','音を出す'],
 en:['Handle count','1 draw','10 draws','Turn the handle for one draw','Turn the handle for ten draws','Mute','Unmute'],
 ko:['핸들 횟수','1회','10회','핸들을 돌려 1회 뽑기','핸들을 돌려 10회 뽑기','음소거','음소거 해제'],
 'zh-Hans':['手柄次数','1次','10连','转动手柄抽1次','转动手柄抽10次','静音','取消静音'],
 'zh-Hant':['手柄次數','1次','10連','轉動手柄抽1次','轉動手柄抽10次','靜音','取消靜音'],
 es:['Tiradas','1','10','Gira la manivela una vez','Gira la manivela para 10 tiradas','Silenciar','Activar sonido'],
 fr:['Tirages','1','10','Tournez la poignée pour 1 tirage','Tournez la poignée pour 10 tirages','Muet','Activer le son'],
 de:['Ziehungen','1','10','Kurbel für 1 Ziehung drehen','Kurbel für 10 Ziehungen drehen','Stumm','Ton einschalten']
};
const compactOptionWords={
 ja:'排出率・設定・ボーナス',en:'Rates, settings & bonuses',ko:'확률 · 설정 · 보너스',
 'zh-Hans':'概率 · 设置 · 奖励','zh-Hant':'機率 · 設定 · 獎勵',
 es:'Probabilidades, ajustes y bonos',fr:'Taux, réglages et bonus',de:'Raten, Einstellungen und Boni'
};
// Keep all secondary functions reachable from one disclosure. Only switch
// to the minimal layout once the actual cabinet and its controls exist.
function compactOptions(unit){
 const section=unit.closest?.('#gacha');
 const status=unit.querySelector('#mvWoodStatus');
 const actions=unit.querySelector('.mvWoodActions');
 if(!section||!status||!actions)return;
 const button=document.createElement('button');
 button.id='mvGachaOptionsToggle';button.type='button';
 button.setAttribute('aria-expanded','false');
 for(const [selector,id] of [['.mvGachaOdds','mvGachaLocalRates'],['.mvWoodAudio','mvGachaAudioSettings']]){
  const node=unit.querySelector(selector);if(node)node.id=id;
 }
 const stock=section.querySelector(':scope > .mvAlbaseraph');if(stock)stock.id='mvGachaLegendaryDetails';
 button.setAttribute('aria-controls','mvGachaLocalRates mvGachaAudioSettings mvDailyGame mvPaidCoinPanel mvGachaLegendaryDetails');
 status.after(button);
 const paint=()=>{button.textContent=compactOptionWords[stageLanguage()]||compactOptionWords.en;};
 const setOpen=open=>{section.classList.toggle('mvGachaOptionsOpen',open);button.setAttribute('aria-expanded',String(open));};
 button.addEventListener('click',()=>setOpen(!section.classList.contains('mvGachaOptionsOpen')));
 document.querySelectorAll('nav [data-tab]').forEach(tab=>tab.addEventListener('click',()=>{if(tab.dataset.tab!=='gacha')setOpen(false)}));
 document.addEventListener('mushiverse:language-changed',paint);
 window.addEventListener('pageshow',paint);
 paint();section.classList.add('mvGachaMinimal');
 return {setOpen};
}
function init(){
 const unit=document.getElementById('mv101Machine');if(!unit||unit.dataset.immersiveReady)return;
 const machine=unit.querySelector('.mvWoodMachine');if(!machine)return;
 unit.dataset.immersiveReady='true';
 compactOptions(unit);
 const style=document.createElement('style');style.id='mvImmersiveStyle';style.textContent=css;document.head.append(style);
 const open=document.createElement('button');open.type='button';open.id='mvImmersiveOpen';
 const settings=unit.querySelector('.mvWoodAudio');
 const header=unit.querySelector('.mvWoodHeader');
 if(header)header.append(open);else if(settings)settings.append(open);else machine.before(open);
 const muteInput=unit.querySelector('.mvWoodMute');
 const soundButton=document.createElement('button');soundButton.type='button';soundButton.id='mvFocusMute';
 function paintSound(){
  if(!muteInput)return;
  const muted=!!muteInput.checked,copy=crankModeWords[stageLanguage()]||crankModeWords.en;
  soundButton.textContent=muted?'♪ ×':'♪';soundButton.setAttribute('aria-pressed',String(muted));
  soundButton.setAttribute('aria-label',muted?copy[6]:copy[5]);
 }
 if(header&&muteInput){
  header.append(soundButton);soundButton.addEventListener('click',()=>muteInput.click());
  muteInput.addEventListener('change',paintSound);paintSound();
 }
 const close=document.createElement('button');close.type='button';close.id='mvImmersiveClose';close.hidden=true;
 const instruction=document.createElement('p');instruction.id='mvImmersiveInstruction';instruction.hidden=true;
 machine.before(instruction);unit.prepend(close);
 const eco=unit.querySelector('.mvGachaEcoToggle');
 if(eco){
  const key='mushiverse-gacha-battery-saver';
  const apply=()=>document.body.classList.toggle('mvGachaEco',eco.checked);
  try{eco.checked=localStorage.getItem(key)==='true'}catch{}
  apply();
  eco.addEventListener('change',()=>{apply();try{localStorage.setItem(key,String(eco.checked))}catch{}});
 }
 function localize(){
  unit.lang=stageLanguage();
  open.textContent=tr('✦ 大画面でガチャを回す','✦ Open full-screen gacha');open.setAttribute('aria-label',tr('ガチャ筐体を全画面で開く','Open the gacha machine full screen'));
  close.textContent=tr('× 閉じる','× Close');instruction.textContent=tr('✦ ハンドルを回して運命のカプセルを召喚 ✦','✦ Turn the handle to summon a capsule ✦');
  const texts=[['h2','✦ 幻想昆虫ガチャ','✦ Mythical Insect Gacha'],['.mvGachaOdds summary','全レア度の排出率（1回あたり）','Drop rates per draw'],['.mvGachaOdds p','無料ガチャにはLRは含まれません。','LR is not available in the free gacha.'],['.mvWoodCollection','所持カード・図鑑を見る','View owned cards'],['.mvWoodAudio summary','ガチャの音量と演出','Gacha audio and effects'],['.mvGachaRarityHint strong','SSR · 幻の昆虫','SSR · Mythical insect'],['.mvGachaRarityHint small','出現率 0.1% · 何が出るかはお楽しみ','Drop rate 0.1% · Discover what awaits'],['.mvGachaPrice','1回50コイン · 10連450コイン','1 draw: 50 coins · 10 draws: 450 coins']];
  for(const [selector,ja,en] of texts){const node=unit.querySelector(selector);if(node&&knownLabel(node.textContent,ja,en))node.textContent=tr(ja,en)}
  for(const [id,ja,en] of [['mv77Draw','1回引く · 50コイン／券1枚','Draw once · 50 coins / 1 ticket'],['mv77Ten','10回引く · 450コイン','Draw 10 · 450 coins'],['mvWoodStatus','指でハンドルを弧を描くように回し、光ったら離すと1回引けます。','Turn the handle in an arc, then release when it glows to draw once.']]){const node=document.getElementById(id);if(node&&knownLabel(node.textContent,ja,en))node.textContent=tr(ja,en)}
  for(const [selector,ja,en] of [['.mvWoodVolumeText','効果音','Sound effects'],['.mvWoodMuteText','消音','Mute'],['.mvGachaEcoText','ガチャの省電力モード','Gacha battery saver']]){
   const node=unit.querySelector(selector);if(node)node.textContent=tr(ja,en);
  }
  const localRates=unit.querySelector('.mvGachaOdds summary');
  if(localRates)localRates.textContent=({'ja':'端末保存分の排出率','en':'On-device drop rates','ko':'기기 저장분 확률','zh-Hans':'设备抽取概率','zh-Hant':'裝置抽取機率','es':'Probabilidades locales','fr':'Taux sur cet appareil','de':'Lokale Ziehungsraten'})[stageLanguage()]||'On-device drop rates';
  unit.setAttribute('aria-label',tr('ガシャポン筐体イラスト','Gacha machine'));
  const crank=crankModeWords[stageLanguage()]||crankModeWords.en;
  const countLabel=unit.querySelector('.mvCrankCountLabel');if(countLabel)countLabel.textContent=crank[0];
  const one=unit.querySelector('[data-crank-count="1"]'),ten=unit.querySelector('[data-crank-count="10"]');
  if(one)one.textContent=crank[1];if(ten)ten.textContent=crank[2];
  unit.querySelector('.mvWoodHandle')?.setAttribute('aria-label',unit.dataset.crankCount==='10'?crank[4]:crank[3]);
  paintSound();
  machine.querySelector('img')?.setAttribute('alt',tr('森の切り株に作られたガチャ筐体','Gacha machine carved into a forest tree stump'));
 }
 document.addEventListener('mushiverse:language-changed',localize);
 document.addEventListener('mushiverse:gacha-crank-selection',localize);
 const languageObserver=new MutationObserver(localize);
 function resume(){
  localize();
  languageObserver.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 }
 resume();
 let oldOverflow='',lastFocus=null;
 function setOpen(value){
  const was=unit.classList.contains('mvImmersive');if(was===value)return;
  localize();
  if(value){lastFocus=document.activeElement;oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}
  else{document.body.style.overflow=oldOverflow;}
  unit.classList.toggle('mvImmersive',value);close.hidden=!value;instruction.hidden=!value;
  if(value){unit.scrollTop=0;close.focus({preventScroll:true});}
  else if(lastFocus?.isConnected){lastFocus.focus({preventScroll:true});}
 }
 open.addEventListener('click',()=>setOpen(true));
 machine.querySelector('img')?.addEventListener('click',()=>{if(!unit.classList.contains('mvImmersive'))setOpen(true)});
 close.addEventListener('click',()=>setOpen(false));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&unit.classList.contains('mvImmersive')&&!document.getElementById('mv88Reveal'))setOpen(false)});
 document.querySelectorAll('nav [data-tab]').forEach(tab=>tab.addEventListener('click',()=>{if(tab.dataset.tab!=='gacha')setOpen(false)}));
 // Existing draw and result events stay intact: fullscreen stage remains behind the reveal.
 window.addEventListener('pagehide',()=>{setOpen(false);languageObserver.disconnect()});
 window.addEventListener('pageshow',event=>{if(event.persisted)resume()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
const observer=new MutationObserver(()=>{
 const unit=document.getElementById('mv101Machine');
 if(unit&&!unit.dataset.immersiveReady)init();
 if(unit?.dataset.immersiveReady)observer.disconnect();
});
if(!document.getElementById('mv101Machine')?.dataset.immersiveReady){observer.observe(document.documentElement,{subtree:true,childList:true});window.addEventListener('pagehide',()=>observer.disconnect(),{once:true})}
})();
