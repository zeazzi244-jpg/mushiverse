/* Read-only introduction. Reuses the encounter art and stock UI; cannot draw or grant cards. */
(() => {
  'use strict';
  const copy = {
    ja:['アルバセラフの伝承を見る','創世の白蝶','神話級 LR','世界に3枚だけ','夜明けの境で六つの翅を広げると、天空に白金の光輪が現れるという。この架空の昆虫は、最初の光を運ぶ存在として語り継がれている。','イラストを拡大','拡大を戻す','閉じる','図鑑・自分の所有証明へ','白金の光輪を背に六つの翅を広げる神話級の昆虫'],
    en:['Discover ALBA SERAPH','The Dawnwing','Legendary Rare','Only 3 worldwide','Legend says that when its six wings open at dawn, a platinum halo appears in the sky. This mythical insect is said to carry the first light.','Enlarge artwork','Reset zoom','Close','Go to the catalogue and my certificate','A mythical insect spreads six wings before a platinum halo'],
    ko:['알바 세라프 이야기 보기','창세의 흰 나비','신화 등급 LR','전 세계 3장 한정','새벽에 여섯 날개를 펼치면 하늘에 백금빛 고리가 나타난다고 전해진다. 이 가상의 곤충은 첫 빛을 나르는 존재로 알려져 있다.','그림 확대','확대 초기화','닫기','도감 및 내 소유 증명 보기','백금빛 고리 앞에서 여섯 날개를 펼친 신화 속 곤충'],
    'zh-Hans':['探索阿尔巴炽天使','创世白蝶','神话稀有 LR','全球限量3张','传说它在黎明张开六翼时，天空会浮现白金色光环。这只虚构昆虫被视为最初曙光的使者。','放大插画','还原大小','关闭','前往图鉴与我的持有证明','神话昆虫在白金色光环前展开六翼'],
    'zh-Hant':['探索阿爾巴熾天使','創世白蝶','神話稀有 LR','全球限量3張','傳說牠在黎明張開六翼時，天空會浮現白金色光環。這隻虛構昆蟲被視為最初曙光的使者。','放大插畫','還原大小','關閉','前往圖鑑與我的持有證明','神話昆蟲在白金色光環前展開六翼'],
    es:['Descubre ALBA SERAPH','La mariposa del alba','Rareza legendaria','Solo 3 en el mundo','Cuenta la leyenda que al abrir sus seis alas al amanecer aparece un halo de platino. Se dice que este insecto mítico lleva la primera luz.','Ampliar ilustración','Restablecer zoom','Cerrar','Ir al catálogo y a mi certificado','Un insecto mítico abre seis alas ante un halo de platino'],
    fr:['Découvrir ALBA SERAPH','Le papillon de l’aube','Rareté légendaire','3 exemplaires au monde','D’après la légende, un halo de platine apparaît lorsque ses six ailes se déploient à l’aube. Cet insecte mythique serait porteur de la première lumière.','Agrandir l’illustration','Réinitialiser le zoom','Fermer','Ouvrir le catalogue et mon certificat','Un insecte mythique déploie six ailes devant un halo de platine'],
    de:['ALBA SERAPH entdecken','Der Falter der Morgenröte','Legendäre Seltenheit','Weltweit nur 3 Exemplare','Der Sage nach erscheint ein Platinhalo am Himmel, wenn er im Morgengrauen seine sechs Flügel ausbreitet. Dieses mythische Insekt soll das erste Licht bringen.','Illustration vergrößern','Zoom zurücksetzen','Schließen','Zum Katalog und zu meinem Nachweis','Ein mythisches Insekt breitet seine sechs Flügel vor einem Platinhalo aus']
  };
  const dialog=document.getElementById('mvAlbaGuide');
  if (!dialog || typeof dialog.showModal!=='function') return;
  const fields=Object.fromEntries([...dialog.querySelectorAll('[data-alba-guide]')].map(node=>[node.dataset.albaGuide,node]));
  const triggers=[...document.querySelectorAll('[data-mv-alba-guide-open]')];
  let origin, zoomed=false;

  function translate() {
    const desired=typeof globalPreferredLanguage==='function' ? globalPreferredLanguage() : 'ja';
    const locale=Object.hasOwn(copy,desired) ? desired : 'en';
    const [open,subtitle,rarity,limit,lore,zoom,reset,close,catalogue,alt]=copy[locale];
    dialog.lang=locale;
    for(const trigger of triggers){trigger.lang=locale;trigger.textContent=open;}
    for(const [key,value] of Object.entries({subtitle,rarity,limit,lore,close,catalogue})) fields[key].textContent=value;
    fields.art.alt=alt;
    fields.zoom.textContent=zoomed?reset:zoom;
    fields.zoom.setAttribute('aria-pressed',String(zoomed));
    dialog.dataset.zoom=String(zoomed);
  }

  for(const trigger of triggers)trigger.addEventListener('click',()=>{
    if(dialog.open)return;
    origin=trigger;
    translate();
    dialog.showModal();
    window.mushiverseAlbaStock?.render?.();
    window.mushiverseAlbaStock?.refresh?.();
    fields.close.focus({preventScroll:true});
  });
  fields.zoom.addEventListener('click',()=>{zoomed=!zoomed;translate();});
  // On a touch screen the enlarged illustration itself also reduces it.
  // The separate existing button remains the keyboard/assistive-tech action.
  fields.art.addEventListener('click',()=>{if(zoomed){zoomed=false;translate();fields.zoom.focus({preventScroll:true});}});
  fields.close.addEventListener('click',()=>dialog.close());
  fields.catalogue.addEventListener('click',()=>{
    const tab=document.querySelector('nav [data-tab="collection"]');
    const entry=document.querySelector('#collection .mvAlbaseraph');
    if(!tab || !entry)return;
    origin=undefined;
    dialog.close();
    tab.click();
    entry.open=true;
    entry.querySelector('summary')?.focus({preventScroll:true});
    entry.scrollIntoView?.({block:'nearest'});
  });
  dialog.addEventListener('close',()=>{
    zoomed=false;
    translate();
    if(origin?.isConnected)origin.focus({preventScroll:true});
    origin=undefined;
  });
  document.addEventListener('mushiverse:language-changed',translate);
  window.addEventListener('pagehide',()=>{if(dialog.open){origin=undefined;dialog.close();}});
  translate();
})();
