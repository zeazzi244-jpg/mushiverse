/* Compact game header: navigation only. Wallet/auth/referral owners retain their existing state and handlers. */
(()=>{
'use strict';
const get=id=>document.getElementById(id);
const kids=()=>document.body.classList.contains('mv128Kids');
const copy={
 ja:['プロフィール','設定','フレンド','招待','収集ランキング','フレンド申請通知'],
 en:['Profile','Settings','Friends','Invite','Collection ranking','Friend requests'],
 ko:['프로필','설정','친구','초대','수집 순위','친구 요청'],
 'zh-Hans':['个人资料','设置','好友','邀请','收集排行','好友申请'],
 'zh-Hant':['個人資料','設定','好友','邀請','收藏排行','好友申請'],
 es:['Perfil','Ajustes','Amigos','Invitar','Clasificación','Solicitudes'],
 fr:['Profil','Réglages','Amis','Inviter','Classement','Demandes d’amis'],
 de:['Profil','Einstellungen','Freunde','Einladen','Sammlungsrang','Anfragen']
};
const currentLanguage=()=>window.globalPreferredLanguage?.()||document.documentElement.lang;
const labels=()=>copy[currentLanguage()]||copy.en;
const languageLabels={ja:'表示言語',en:'Language',ko:'표시 언어','zh-Hans':'显示语言','zh-Hant':'顯示語言',es:'Idioma',fr:'Langue',de:'Sprache'};
const iconPaths={
 profile:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.2 2.2m9.8 9.8 2.2 2.2M19.1 4.9l-2.2 2.2m-9.8 9.8-2.2 2.2"/>',
 notification:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
 friends:'<circle cx="10" cy="8" r="3"/><path d="M4 19v-2a6 6 0 0 1 12 0v2m1-14a3 3 0 0 1 0 6m2 3a5 5 0 0 1 2 4v1"/>',
 ranking:'<path d="M8 3h8v7a4 4 0 0 1-8 0V3zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v5m-4 1h8"/>'
};
let parts=null,availability={available:false,count:0,pendingCount:0},v2={available:false,count:0,pendingCount:0},watch=null;
function safeCount(value){return Number.isSafeInteger(value)&&value>=0?value:0;}
function available(value,next){value.hidden=!next;value.inert=!next;}
function setLabel(button,label,short=false){button.setAttribute('aria-label',label);button.title=label;if(!short)button.querySelector('span').textContent=label;}
function makeButton(name,handler,withText=false){
 const b=document.createElement('button');b.type='button';b.className='mvHeaderButton';b.dataset.mvHeaderAction=name;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','22');svg.setAttribute('height','22');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.innerHTML=iconPaths[name];b.append(svg);
 if(withText){const label=document.createElement('span');b.append(label);}
 b.addEventListener('click',handler);return b;
}
function route(tab,target,expand=false){
 const nav=document.querySelector('nav.nav [data-tab="'+tab+'"]');if(!nav)return;
 nav.click();
 if(expand){const toggle=get('mv86AdvancedToggle');if(toggle?.getAttribute('aria-expanded')!=='true')toggle?.click();}
 requestAnimationFrame(()=>{const el=get(target);if(!el||!el.getClientRects().length)return;el.scrollIntoView({block:'start',behavior:'auto'});el.tabIndex=-1;el.focus({preventScroll:true});});
}
function openFriends(view){
 if(!(v2.available||availability.available)||!window.user?.id||kids())return;
 document.dispatchEvent(new CustomEvent('mushiverse:friends-open',{detail:{view}}));
}
function syncLanguage(){
 const setup=get('mv128Settings'),select=get('globalLanguage');if(!setup||!select)return;
 let label=get('mvHeaderLanguage');
 if(!label){label=document.createElement('label');label.id='mvHeaderLanguage';label.htmlFor=select.id;
  const caption=document.createElement('span');label.append(caption,select);setup.append(label);
  // Move the live select; keep its original listener and configure its existing options.
  if(select.options.length<8)window.configureGlobalLanguageSelect?.(select);
  // Legacy scripts may not have reached their listener after a partial init.
  // Run the existing language setter only if the original handler did not act.
  select.addEventListener('change',()=>queueMicrotask(()=>{if(currentLanguage()!==select.value)window.setGlobalLanguage?.(select.value);}));
 }
 const words=languageLabels[currentLanguage()]||languageLabels.en;
 const caption=label.querySelector('span');if(caption.textContent!==words)caption.textContent=words;
 const duplicate=get('profileGlobalLanguage')?.closest('label');if(duplicate){duplicate.hidden=true;duplicate.inert=true;}
 if(!document.body.classList.contains('mvCompactHeaderLanguageReady'))document.body.classList.add('mvCompactHeaderLanguageReady');
}
function sync(){
 if(!parts)return;
 syncLanguage();
 const [profile,settings,friends,invite,ranking,notice]=labels();
 const a=v2.available?v2:availability;
 const active=a.available&&!!window.user?.id&&!kids();
 const n=a.pendingCount;
 const c=a.count;
 setLabel(parts.profile,profile,true);setLabel(parts.settings,settings,true);
 setLabel(parts.friends,friends+(active?' '+c:''));parts.friends.dataset.mvHeaderFriends='';
 setLabel(parts.notice,notice+(n?' '+n:''),true);
 parts.badge.textContent=n>99?'99+':String(n);parts.badge.hidden=!n;
 available(parts.friends,active);available(parts.notice,active);
 setLabel(parts.invite,invite);available(parts.invite,v2.available&&active);
 setLabel(parts.ranking,ranking);available(parts.ranking,!kids()&&!!get('mv104Ranking'));
 const referral=get('mvReferralHome');if(referral){if(referral.parentElement!==parts.actions)parts.actions.insertBefore(referral,parts.ranking);const button=get('mvReferralHomeOpen');if(button){button.textContent=invite;button.setAttribute('aria-label',invite);button.title=invite;}if(watch&&get('mv104Ranking')){watch.disconnect();watch=null;}}
}
function mount(){
 if(parts||document.body.dataset.gameMode!=='gacha-battle')return;
 const hud=get('mv116Hud');if(!hud)return;
 const brand=document.createElement('div');brand.className='mvCompactBrand';
 const mark=document.createElement('div');mark.className='mvHeaderMark';
 const image=document.createElement('img');image.src='assets/battle-icon-192.png';image.alt='';image.width=30;image.height=30;
 const word=document.createElement('strong');word.textContent='MUSHIVERSE';mark.append(image,word);
 const tools=document.createElement('div');tools.className='mvHeaderTools';
 const profile=makeButton('profile',()=>route('profile','mv86ProfileCard'));
 const settings=makeButton('settings',()=>{syncLanguage();route('profile','mv128Settings',true);});
 const notice=makeButton('notification',()=>openFriends('incoming'));
 const badge=document.createElement('small');badge.className='mvHeaderBadge';badge.hidden=true;notice.append(badge);
 tools.append(profile,notice,settings);brand.append(mark,tools);
 const actions=document.createElement('div');actions.className='mvCompactActions';
 const friends=makeButton('friends',()=>openFriends('friends'),true);
 const invite=document.createElement('button');invite.type='button';invite.className='mvHeaderButton';invite.dataset.mvHeaderAction='social-v2-invite';invite.append(document.createElement('span'));invite.hidden=true;invite.addEventListener('click',()=>{if(v2.available&&!kids()&&window.user?.id)document.dispatchEvent(new CustomEvent('mushiverse:social-v2-open',{detail:{view:'referral'}}))});
 const ranking=makeButton('ranking',()=>{if(!kids()&&get('mv104Ranking'))route('gacha','mv104Ranking');},true);
 actions.append(friends,invite,ranking);
 hud.prepend(brand);hud.append(actions);document.body.classList.add('mvCompactHeaderReady');parts={profile,settings,notice,badge,friends,invite,ranking,actions};
 // Transfer the actual already-gated referral element, not a second button;
 // its click, owner validation, refresh and hidden state remain untouched.
 if(!get('mvReferralHome')||!get('mv104Ranking')){watch=new MutationObserver(()=>{if(get('mvReferralHome')&&get('mv104Ranking')){watch.disconnect();watch=null;sync();}});watch.observe(document.body,{childList:true,subtree:true});}
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class','data-screen']});
 sync();
}
document.addEventListener('mushiverse:friends-availability',event=>{
 const value=event.detail;
 availability={available:value?.available===true,count:safeCount(value?.count),pendingCount:safeCount(value?.pendingCount)};sync();
});
document.addEventListener('mushiverse:social-v2-availability',event=>{const value=event.detail;v2={available:value?.available===true,count:safeCount(value?.count),pendingCount:safeCount(value?.pendingCount)};sync();});
document.addEventListener('mushiverse:profile-account',()=>{availability={available:false,count:0,pendingCount:0};v2={available:false,count:0,pendingCount:0};sync();});
document.addEventListener('mushiverse:language-changed',sync);
document.addEventListener('DOMContentLoaded',()=>{mount();sync();},{once:true});
if(document.readyState!=='loading')mount();
})();