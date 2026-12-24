(() => {
 'use strict';
 // EDIT ONLY THIS LIST for official in-app notices. No network, user data,
 // push notifications or production settings are involved.
 const announcements=[
  {id:'friends-intro',title:{ja:'フレンドについて',en:'About friends',ko:'친구 안내','zh-Hans':'好友说明','zh-Hant':'好友說明',es:'Sobre amigos',fr:'À propos des amis',de:'Über Freunde'},
   body:{ja:'お互いに承認するとフレンドになります。',en:'Friendship requires mutual approval.',ko:'서로 승인하면 친구가 됩니다.','zh-Hans':'双方同意后成为好友。','zh-Hant':'雙方同意後成為好友。',es:'La amistad requiere aceptación mutua.',fr:'Les deux personnes doivent accepter.',de:'Beide müssen zustimmen.'}}
 ];
 const labels={ja:['お知らせ','承認待ち'],en:['News','Awaiting approval'],ko:['공지','승인 대기'],'zh-Hans':['公告','等待确认'],'zh-Hant':['公告','等待確認'],es:['Avisos','Por aceptar'],fr:['Actualités','À accepter'],de:['Neuigkeiten','Offene Anfragen']};
 let news,summary,rows,pending,button,state={incoming:0,visible:false};
 const el=(tag)=>document.createElement(tag);
 const language=()=>window.globalPreferredLanguage?.()||document.documentElement.lang||'ja';
 function paint(){
  if(!news)return;
  const lang=language(),t=labels[lang]||labels.en;
  summary.textContent='🔔 '+t[0];rows.replaceChildren();
  for(const entry of announcements){
   const article=el('article'),h=el('strong'),p=el('p');h.textContent=entry.title[lang]||entry.title.en;p.textContent=entry.body[lang]||entry.body.en;article.append(h,p);rows.append(article);
  }
  pending.hidden=!state.visible||!state.incoming;button.textContent=t[1]+' '+state.incoming;
 }
 function update({incoming=0,visible=false}={}){state={incoming,visible};paint();}
 function mount(){
  const intro=document.querySelector('#profile>.mvSectionIntro');if(!intro||news)return;
  news=el('details');news.id='mvHomeNews';summary=el('summary');rows=el('div');pending=el('div');button=el('button');button.type='button';button.addEventListener('click',()=>window.mushiverseFriends?.open());pending.append(button);news.append(summary,rows,pending);intro.append(news);
  document.addEventListener('mushiverse:language-changed',paint);paint();
 }
 window.mushiverseHomeNews=Object.freeze({mount,update});
})();
