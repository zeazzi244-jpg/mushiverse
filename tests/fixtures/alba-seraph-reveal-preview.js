/* Offline presentation fixture. Not bundled with any app build. */
(() => {
  'use strict';
  const owner = 'isolated-alba-preview';
  window.user = Object.freeze({id:owner});
  let index = 0;
  for(const button of document.querySelectorAll('[data-lr-count]')){
    button.addEventListener('click',()=>{
      const count = Number(button.dataset.lrCount);
      const edition = Number(document.getElementById('lr-fixture-serial').value);
      const reduced = document.getElementById('lr-fixture-reduce').checked;
      const status = document.getElementById('lr-fixture-status');
      if (![1,10].includes(count) || ![1,2,3].includes(edition)) return;
      document.body.classList.toggle('forceReduce',reduced);
      const results = Array.from({length:count},()=>({card_id:1,rarity:'N'}));
      results[count-1] = {card_id:101,rarity:'LR',edition};
      const demo = {draw_id:'offline-preview-'+ ++index,ok:true,replayed:false,results};
      const shown = window.mushiverseShowAlbaSeraph?.(demo,owner);
      status.textContent = shown ? 'テスト演出を表示しました。' : 'この環境では演出を表示できません。';
    });
  }
})();
