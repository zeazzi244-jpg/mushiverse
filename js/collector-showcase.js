/* Private display only: derive progress from existing cards; no rewards or network writes. */
(() => {
  'use strict';
  const copy = {
    ja:['採集家の実績','称号','実績','図鑑を{n}種収集','図鑑コンプリート','お気に入りの展示（この端末のみ）','所持カードをお気に入りにするとここに並びます。','見習い採集家','森の観察者','翅の研究者','森の守り手','図鑑の達人'],
    en:['Collector achievements','Title','Achievements','Collect {n} species','Complete the catalogue','Favorite card display (this device only)','Favorite an owned card to display it here.','Apprentice Collector','Forest Observer','Wing Scholar','Forest Guardian','Catalogue Master'],
    ko:['수집가 업적','칭호','업적','도감 {n}종 수집','도감 완성','즐겨찾기 전시 (이 기기만)','보유 카드를 즐겨찾기에 추가하면 여기에 표시됩니다.','견습 수집가','숲의 관찰자','날개 연구자','숲의 수호자','도감 달인'],
    'zh-Hans':['收藏家成就','称号','成就','收集 {n} 种图鉴卡片','集齐图鉴','展示收藏卡片（仅此设备）','将已拥有的卡片加入收藏即可在此展示。','见习收藏家','森林观察者','翅翼研究者','森林守护者','图鉴大师'],
    'zh-Hant':['收藏家成就','稱號','成就','收集 {n} 種圖鑑卡片','集齊圖鑑','展示收藏卡片（僅此裝置）','將已擁有的卡片加入收藏即可在此展示。','見習收藏家','森林觀察者','翅翼研究者','森林守護者','圖鑑大師'],
    es:['Logros de colección','Título','Logros','Colecciona {n} especies','Completa el catálogo','Mostrar favoritas (solo este dispositivo)','Marca como favorita una carta que poseas para mostrarla aquí.','Aprendiz de colección','Observador del bosque','Especialista en alas','Guardián del bosque','Maestría del catálogo'],
    fr:['Succès de collection','Titre','Succès','Collectionnez {n} espèces','Complétez le catalogue','Exposer ses favoris (sur cet appareil seulement)','Ajoutez une carte possédée aux favoris pour l’exposer ici.','Apprenti collectionneur','Observateur de la forêt','Spécialiste des ailes','Gardien de la forêt','Maître du catalogue'],
    de:['Sammler-Erfolge','Titel','Erfolge','Sammle {n} Arten','Vervollständige den Katalog','Lieblingskarten zeigen (nur dieses Gerät)','Markiere eine eigene Karte als Favorit, um sie hier zu zeigen.','Sammlerlehrling','Waldbeobachter','Flügelforscher','Waldhüter','Katalogmeister']
  };
  const order = ['N','R','SR','SSR']; // The certified LR display remains separate.
  const milestones = [1,10,25,50,100,200,300];
  const artLimit = 3;
  const quarterLabels = {
    ja:'図鑑達成率バッジ', en:'Collection milestone badges', ko:'도감 달성 배지',
    'zh-Hans':'图鉴里程碑徽章', 'zh-Hant':'圖鑑里程碑徽章',
    es:'Insignias de colección', fr:'Badges de collection', de:'Sammlungsabzeichen'
  };
  // These cosmetic badges are derived from actual unique catalogue ownership.
  // They are neither persistent grants nor rewards with monetary value.
  function quarterMilestones(count,total) {
    if(!Number.isSafeInteger(total)||total<1||!Number.isSafeInteger(count)||count<0||count>total)return [];
    return [25,50,75,100].map(percent=>{
      const target=percent===25?Math.ceil(total/4):percent===50?Math.ceil(total/2):percent===75?total-Math.floor(total/4):total;
      return {percent,target,earned:count>=target};
    });
  }
  const renderCache = new WeakMap();

  function summarize(catalogue,cards,favorites){
    const canonical = new Map();
    for(const item of catalogue){
      const [name,rarity]=item;
      if(typeof name==='string' && name && !canonical.has(name))canonical.set(name,rarity);
    }
    const owned=new Set();
    for(const card of cards)if(canonical.has(card?.name))owned.add(card.name);
    const total=canonical.size, count=owned.size;
    let tier='N';
    const favoriteCards=[];
    for(const [name,rarity] of canonical){
      if(!owned.has(name)||!order.includes(rarity))continue;
      if(order.indexOf(rarity)>order.indexOf(tier))tier=rarity;
      if(favorites.has(name))favoriteCards.push({name,rarity});
    }
    favoriteCards.sort((a,b)=>order.indexOf(b.rarity)-order.indexOf(a.rarity));
    const goals=total?[...milestones.filter(n=>n<total),total]:[];
    const achieved=goals.filter(n=>n<=count).length;
    const title=total&&count===total?4:count>=100?3:count>=25?2:count>=1?1:0;
    return {count,total,tier,title,goals,achieved,favoriteCards:favoriteCards.slice(0,artLimit)};
  }

  function strings(locale){
    const lang=Object.hasOwn(copy,locale)?locale:'en';
    return {lang,labels:copy[lang],format:new Intl.NumberFormat(lang).format};
  }

  function element(tag,text){
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    return el;
  }

  function renderProfile(host,data,locale,storage,owner,onCard){
    if(!host)return;
    let panel=host.querySelector('.mvCollectorShowcase');
    if(!panel){
      panel=element('section');
      panel.className='mvCollectorShowcase';
      host.append(panel);
    }
    panel.hidden=!data.total;
    if(!data.total){panel.replaceChildren();renderCache.delete(panel);return;}
    const {lang,labels,format}=strings(locale);
    // Opt-in, separated across accounts. No share/public action.
    const setting='mushiverse-show-favorites:'+(owner?'user:'+owner:'guest');
    let show=false;
    try{show=storage.getItem(setting)==='true'}catch{}
    const fingerprint=JSON.stringify([owner,lang,data,show]);
    if(renderCache.get(panel)===fingerprint)return;
    renderCache.set(panel,fingerprint);
    panel.replaceChildren();
    panel.lang=lang;
    panel.dataset.tier=data.tier;
    panel.append(element('h3',labels[0]),element('p',labels[1]+' · '+labels[7+data.title]));
    const summary=window.mushiverseCollectionLanguage?.forLocale(lang)?.collectorSummary(
      window.mushiverseCollectionTools?.collectorProgress(data.count,data.total));
    if(summary)panel.append(element('p',summary));
    const progress=element('progress');
    progress.max=data.total; progress.value=data.count;
    progress.setAttribute('aria-label',format(data.count)+' / '+format(data.total));
    panel.append(progress);
    const achievements=element('details');
    achievements.append(element('summary',labels[2]+' · '+format(data.achieved)+' / '+format(data.goals.length)));
    const goals=element('ul');
    for(const goal of data.goals){
      const label=goal===data.total?labels[4]:labels[3].replace('{n}',format(goal));
      goals.append(element('li',(goal<=data.count?'✓ ':'○ ')+label));
    }
    achievements.append(goals);
    panel.append(achievements);
    const badges=element('details');
    const quarters=quarterMilestones(data.count,data.total);
    if(quarters.length){
      const percentFormat=new Intl.NumberFormat(lang,{style:'percent'});
      const heading=quarterLabels[lang]||quarterLabels.en;
      const earned=quarters.filter(item=>item.earned).length;
      badges.className='mvCollectorMilestones';
      badges.append(element('summary',heading+' · '+format(earned)+' / '+format(quarters.length)));
      const list=element('ul');
      for(const item of quarters){
        const label=percentFormat.format(item.percent/100);
        const row=element('li',(item.earned?'✓ ':'○ ')+label+' · '+format(Math.min(data.count,item.target))+' / '+format(item.target));
        row.dataset.earned=String(item.earned);
        list.append(row);
      }
      badges.append(list);
      panel.append(badges);
    }
    const toggle=element('button',labels[5]); toggle.type='button';
    toggle.setAttribute('aria-pressed',String(show));
    const featured=element('div');featured.className='mvCollectorFeatured';
    function paint(){
      featured.replaceChildren();
      featured.hidden=!show;
      toggle.setAttribute('aria-pressed',String(show));
      if(!show)return;
      if(!data.favoriteCards.length){featured.append(element('p',labels[6]));return;}
      for(const card of data.favoriteCards){
        const button=element('button');button.type='button';button.dataset.tier=card.rarity;
        const name=element('span',card.name);name.lang='ja';
        const image=window.mushiverseCardArt?.(card.name,card.rarity);
        if(image){image.setAttribute('aria-hidden','true');button.append(image);}
        button.append(name);
        if(onCard)button.addEventListener('click',()=>onCard(card));
        featured.append(button);
      }
    }
    toggle.addEventListener('click',()=>{
      const active=window.user?.id??null;
      if(active!==owner)return;
      show=!show;
      try{storage.setItem(setting,String(show))}catch{}
      renderCache.delete(panel);
      paint();
    });
    panel.append(toggle,featured);
    paint();
  }

  function catalogueLabel(data,locale) {
    if(!data?.total)return '';
    const {labels,format}=strings(locale);
    return labels[1]+' · '+labels[7+data.title]+'  |  '+labels[2]+' '+format(data.achieved)+' / '+format(data.goals.length);
  }

  function unlockLabel(data,locale) {
    if(!data?.achieved)return '';
    const {labels,format}=strings(locale);
    const goal=data.goals[data.achieved-1];
    return labels[2]+' · '+(goal===data.total?labels[4]:labels[3].replace('{n}',format(goal)));
  }
  window.mushiverseCollectorShowcase=Object.freeze({summarize,renderProfile,unlockLabel,catalogueLabel,quarterMilestones});
})();
