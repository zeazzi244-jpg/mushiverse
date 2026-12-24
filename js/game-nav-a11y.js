// Keep VoiceOver/keyboard reading order aligned to the visible four-button game navigation.
// The original click handlers and 8-language navigation translator stay authoritative.
(() => {
 'use strict';
 function mount(){
  if(document.body.dataset.gameMode!=='gacha-battle')return;
  const nav=document.querySelector('nav.nav');
  if(!nav)return;
  const order=['[data-tab="profile"]','#mvBattleNav','[data-tab="gacha"]','[data-tab="collection"]'].map(selector=>nav.querySelector(selector));
  if(order.some(button=>!button))return;
  // Moving the existing elements retains icons, translated text, and listeners.
  for(const button of order)nav.append(button);
  const battle=order[1];battle.setAttribute('aria-haspopup','dialog');
  function sync(){
   for(const button of order){
    if(button!==battle&&button.dataset.tab===document.body.dataset.screen)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
   }
  }
  sync();
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-screen']});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
})();
