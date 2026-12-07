/* Display only. Amounts and claims are owned by the existing game. */
(() => {
  'use strict';
  const copy = {
    ja: ['{total}日分の報酬を見る','受取 {done} / {total}日','本日','次回','次の周回','{day}日目','{coins}コイン','受取済み'],
    en: ['View {total} days of rewards','Claimed {done} / {total} days','Today','Next','Next cycle','Day {day}','{coins} coins','Claimed'],
    ko: ['{total}일 보상 보기','{total}일 중 {done}일 수령','오늘','다음','다음 주기','{day}일차','{coins}코인','수령 완료'],
    'zh-Hans': ['查看{total}天的奖励','已领取 {done} / {total} 天','今天','下次','下一轮','第{day}天','{coins}金币','已领取'],
    'zh-Hant': ['查看{total}天的獎勵','已領取 {done} / {total} 天','今天','下次','下一輪','第{day}天','{coins}金幣','已領取'],
    es: ['Ver las recompensas de {total} días','{done} de {total} días reclamados','Hoy','Próximo','Próximo ciclo','Día {day}','{coins} monedas','Reclamado'],
    fr: ['Voir les récompenses de {total} jours','{done} jours sur {total} récupérés','Aujourd’hui','Prochaine fois','Prochain cycle','Jour {day}','{coins} pièces','Récupéré'],
    de: ['Belohnungen für {total} Tage ansehen','{done} von {total} Tagen abgeholt','Heute','Als Nächstes','Nächster Zyklus','Tag {day}','{coins} Münzen','Abgeholt']
  };
  const previews = new WeakMap();

  function updateList(schedule, preview) {
    if (!preview.options || (preview.disclosure && !preview.disclosure.open)) return;
    const {done,total,nextDay,labels,format,reward,locale}=preview.options;
    const cacheKey=locale+':'+done+':'+total;
    if(preview.cacheKey===cacheKey && preview.reward===reward)return;
    const entries=Array.from({length:total},(_,index)=>{
      const item=document.createElement('li');
      const day=index+1;
      item.textContent=format(labels[5],{day})+' · '+format(labels[6],{coins:reward(day)})+
        (day<=done?' · '+labels[7]:'');
      if(done<total && day===nextDay)item.setAttribute('aria-current','step');
      return item;
    });
    schedule.replaceChildren(...entries);
    preview.cacheKey=cacheKey;
    preview.reward=reward;
  }

  function render({completed,total,claimed,reward,schedule,progress,locale,ownerKey}) {
    if(!schedule || !progress || !Number.isInteger(total) || total<1 || total>366 || typeof reward!=='function')return;
    locale=Object.hasOwn(copy,locale)?locale:'en';
    const labels=copy[locale];
    const numbers=new Intl.NumberFormat(locale);
    const format=(template,values)=>template.replace(/\{(\w+)\}/gu,(_,key)=>numbers.format(values[key]));
    const done=Number.isInteger(completed)?Math.max(0,Math.min(total,completed)):0;
    const nextDay=done%total+1;
    const when=(done===total?labels[4]+' · ':'')+labels[claimed?3:2];
    progress.lang=locale;
    progress.textContent=format(labels[1],{done,total})+' · '+when+' · '+format(labels[5],{day:nextDay})+
      ' · '+format(labels[6],{coins:reward(nextDay)});
    const season = window.mushiverseWinterEvent?.seasonStatus(locale, Date.now());
    if (season) progress.textContent += ' · ' + season;
    let preview=previews.get(schedule);
    if(!preview){
      const disclosure=schedule.closest('details');
      preview={disclosure,label:disclosure?.querySelector('summary')};
      previews.set(schedule,preview);
      disclosure?.addEventListener('toggle',()=>updateList(schedule,preview));
    }
    if(preview.label){
      preview.label.lang=locale;
      preview.label.textContent=format(labels[0],{total});
    }
    const viewKey=locale+':'+done+':'+total;
    if(preview.cacheKey!==undefined && (preview.owner!==ownerKey || preview.cacheKey!==viewKey || preview.reward!==reward)){
      if(preview.disclosure && !preview.disclosure.open)schedule.replaceChildren();
      preview.cacheKey=undefined;
    }
    preview.owner=ownerKey;
    schedule.lang=locale;
    preview.options={done,total,nextDay,labels,format,reward,locale};
    updateList(schedule,preview);
  }

  window.mushiverseLoginBonusPreview=Object.freeze({render});
})();
