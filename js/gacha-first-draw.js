(() => {
  'use strict';
  const words = {
    ja:['はじめてのガチャ','ボーナスでコインを貯める','ガチャを1回引く','図鑑で手に入れたカードを見る','まずは今日のボーナスを受け取ろう。購入は不要です。','今日は受け取り済み。ボーナスは明日また受け取れます。','準備OK！ 「1回引く」から始めよう。結果画面の「所持カードを見る」で図鑑を開けます。','ボーナスへ','1回引くボタンへ'],
    en:['Your first draw','Earn coins with the daily bonus','Draw one card','See your card in the collection','Start by claiming today’s bonus. No purchase needed.','You’ve claimed today’s bonus. Come back tomorrow for another.','You’re ready! Start with a single draw, then choose “View owned cards” in the results.','Go to daily bonus','Go to single draw'],
    ko:['첫 뽑기','매일 보너스로 코인 모으기','1회 뽑기','도감에서 얻은 카드 보기','오늘의 보너스부터 받으세요. 구매할 필요가 없어요.','오늘 보너스는 이미 받았어요. 내일 다시 받을 수 있어요.','준비됐어요! 1회 뽑기를 한 뒤 결과에서 보유 카드 보기를 선택하세요.','보너스로 이동','1회 뽑기 버튼으로 이동'],
    'zh-Hans':['第一次抽卡','领取每日奖励，积攒金币','抽卡一次','在图鉴中查看获得的卡片','先领取今天的奖励，无需购买。','今天的奖励已经领取，明天可以再领。','准备好了！先抽一次，再在结果中选择查看已拥有的卡片。','前往每日奖励','前往单抽按钮'],
    'zh-Hant':['第一次抽卡','領取每日獎勵，累積金幣','抽卡一次','在圖鑑中查看獲得的卡片','先領取今天的獎勵，無需購買。','今天的獎勵已領取，明天可再領。','準備好了！先抽一次，再在結果中選擇查看已擁有的卡片。','前往每日獎勵','前往單抽按鈕'],
    es:['Tu primera tirada','Consigue monedas con la recompensa diaria','Haz una tirada','Consulta tu carta en la colección','Recoge primero la recompensa de hoy. No hace falta comprar.','Ya recogiste la recompensa de hoy. Podrás recoger otra mañana.','¡Todo listo! Haz una tirada y elige ver tus cartas en los resultados.','Ir a la recompensa diaria','Ir al botón de una tirada'],
    fr:['Ton premier tirage','Gagne des pièces avec le bonus quotidien','Fais un tirage','Retrouve ta carte dans la collection','Commence par récupérer le bonus du jour. Aucun achat nécessaire.','Tu as déjà récupéré le bonus du jour. Reviens demain pour le suivant.','Tout est prêt ! Fais un tirage, puis choisis de voir tes cartes dans les résultats.','Aller au bonus quotidien','Aller au bouton de tirage'],
    de:['Dein erster Zug','Sammle Münzen mit dem Tagesbonus','Ziehe eine Karte','Sieh dir die Karte in der Sammlung an','Hol dir zuerst den heutigen Bonus. Kein Kauf nötig.','Den heutigen Bonus hast du schon abgeholt. Morgen gibt es den nächsten.','Alles bereit! Ziehe eine Karte und wähle in den Ergebnissen deine Karten aus.','Zum Tagesbonus','Zur Schaltfläche für einen Zug']
  };

  const get = id => document.getElementById(id);
  let ui;

  function mount(root) {
    const title=document.createElement('h2');
    title.id='mvFirstDrawGuideTitle';
    const steps=document.createElement('ol');
    const items=Array.from({length:3},()=>document.createElement('li'));
    steps.append(...items);
    const status=document.createElement('p');
    status.setAttribute('role','status');
    const link=document.createElement('button');
    link.type='button';
    link.addEventListener('click',()=>{
      const target=get(ui.target);
      if(!target||target.disabled||root.hidden)return;
      target.scrollIntoView?.({block:'center',inline:'nearest'});
      target.focus?.({preventScroll:true});
    });
    root.replaceChildren(title,steps,status,link);
    return {root,title,items,status,link,target:null,signature:null};
  }

  function render({hasCard,claimed,needsCoins,locale}) {
    const root=get('mvFirstDrawGuide');
    if(!root)return;
    root.hidden=hasCard;
    if(hasCard){
      if(ui?.root===root)ui.target=null;
      return;
    }
    if(ui?.root!==root)ui=mount(root);
    const lang=Object.hasOwn(words,locale)?locale:'en';
    const mode=needsCoins?(claimed?'tomorrow':'bonus'):'draw';
    ui.target=mode==='draw'?'mv77Draw':mode==='bonus'?'mv77Claim':null;
    const signature=lang+':'+mode;
    if(ui.signature===signature)return;
    ui.signature=signature;
    root.lang=lang;
    const [title,bonus,draw,collection,today,tomorrow,ready,goBonus,goDraw]=words[lang];
    ui.title.textContent=title;
    [bonus,draw,collection].forEach((word,i)=>{
      ui.items[i].textContent=word;
      if(i===(mode==='draw'?1:0))ui.items[i].setAttribute('aria-current','step');
      else ui.items[i].removeAttribute('aria-current');
    });
    ui.status.textContent=mode==='draw'?ready:mode==='bonus'?today:tomorrow;
    ui.link.hidden=!ui.target;
    ui.link.textContent=mode==='draw'?goDraw:mode==='bonus'?goBonus:'';
  }

  window.mushiverseGachaFirstDraw=Object.freeze({render});
})();
