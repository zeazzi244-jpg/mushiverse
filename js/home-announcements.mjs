/* Official Home notices: bundled read-only content, not social notifications. */
import { HOME_ANNOUNCEMENTS } from './home-announcement-data.mjs';

const COPY=Object.freeze({
 ja:['お知らせ','現在、お知らせはありません。','アップデートやメンテナンス情報はこちらに表示します。','アップデート','メンテナンス','運営から'],
 en:['News','There are no announcements right now.','Update and maintenance information will appear here.','Update','Maintenance','News'],
 ko:['공지사항','현재 공지사항이 없습니다.','업데이트와 점검 안내가 여기에 표시됩니다.','업데이트','점검','공지'],
 'zh-Hans':['公告','目前没有公告。','更新和维护信息将在这里显示。','更新','维护','公告'],
 'zh-Hant':['公告','目前沒有公告。','更新及維護資訊將在這裡顯示。','更新','維護','公告'],
 es:['Avisos','No hay avisos por ahora.','Aquí aparecerán las actualizaciones y los avisos de mantenimiento.','Actualización','Mantenimiento','Aviso'],
 fr:['Annonces','Aucune annonce pour le moment.','Les informations sur les mises à jour et la maintenance apparaîtront ici.','Mise à jour','Maintenance','Annonce'],
 de:['Mitteilungen','Aktuell gibt es keine Mitteilungen.','Hier erscheinen Informationen zu Updates und Wartungen.','Update','Wartung','Mitteilung']
});
const KINDS=Object.freeze({update:3,maintenance:4,info:5});
const UTC=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
function validTime(value){
 if(typeof value!=='string'||!UTC.test(value)) return null;
 const ms=Date.parse(value);
 if(!Number.isFinite(ms)||new Date(ms).toISOString().replace('.000Z','Z')!==value)return null;
 return ms;
}
const validText=(value,max)=>typeof value==='string'&&value.trim().length>0&&[...value].length<=max;
function localized(values,lang,max){
 if(!values||typeof values!=='object'||Array.isArray(values))return null;
 for(const key of new Set([lang,lang==='ja'?'ja':'en','ja','en'])){
  if(Object.hasOwn(values,key)&&validText(values[key],max))return values[key].trim();
 }
 return null;
}
export function selectHomeAnnouncements(entries,now=Date.now(),locale='ja'){
 if(!Array.isArray(entries)||!Number.isFinite(now))return [];
 const lang=Object.hasOwn(COPY,locale)?locale:'ja';
 const allIds=new Map();
 for(const record of entries)if(record&&typeof record.id==='string')allIds.set(record.id,(allIds.get(record.id)||0)+1);
 const list=[];
 for(const record of entries){
  if(!record||record.published!==true||typeof record.id!=='string'||!(/^[a-z0-9][a-z0-9-]{0,47}$/.test(record.id))||allIds.get(record.id)!==1||!Object.hasOwn(KINDS,record.kind))continue;
  const published=validTime(record.publishedAt);
  if(published===null||published>now)continue;
  if(record.expiresAt!==undefined&&record.expiresAt!==null){
   const expiry=validTime(record.expiresAt);
   if(expiry===null||expiry<=published||expiry<=now)continue;
  }
  const title=localized(record.titles,lang,100),body=localized(record.bodies,lang,2400);
  if(!title||!body)continue;
  list.push({id:record.id,kind:record.kind,publishedAt:record.publishedAt,published,title,body});
 }
 return list.sort((a,b)=>b.published-a.published||a.id.localeCompare(b.id)).slice(0,20);
}

// Only notice-read IDs are stored; separate guest/account scopes on this device.
// This is intentionally not a synchronized server notification inbox.
const READ_PREFIX='mushiverse-home-notice-read-v1:';
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(id);
const MAX_READ=256;
export function homeAnnouncementReadKey(owner){
 return READ_PREFIX+(typeof owner==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(owner)?'user:'+owner:'guest');
}
export function parseHomeAnnouncementReadIds(raw){
 try{const data=JSON.parse(raw??'[]');if(!Array.isArray(data))return [];
  return [...new Set(data.filter(validId))].slice(-MAX_READ);
 }catch{return []}
}
export function rememberHomeAnnouncementRead(ids,id){
 return [...new Set([...ids.filter(validId),...(validId(id)?[id]:[])])].slice(-MAX_READ);
}
export function countUnreadHomeAnnouncements(records,readIds){
 const read=new Set(readIds);return records.reduce((total,record)=>total+(read.has(record.id)?0:1),0);
}
const UNREAD={
 ja:n=>'未読 '+n+' 件',en:n=>n+' unread',ko:n=>'읽지 않음 '+n+'개',
 'zh-Hans':n=>'未读 '+n+' 条','zh-Hant':n=>'未讀 '+n+' 則',es:n=>n+' sin leer',
 fr:n=>n+' non lues',de:n=>n+' ungelesen'
};
const currentLang=()=>{const lang=window.globalPreferredLanguage?.()||document.documentElement.lang;return Object.hasOwn(COPY,lang)?lang:'ja'};
const onHome=()=>document.body?.dataset.gameMode==='gacha-battle'&&document.body.dataset.screen==='profile';
const make=(tag,className)=>{const node=document.createElement(tag);if(className)node.className=className;return node;};
function mount(){
 if(document.body?.dataset.gameMode!=='gacha-battle'||document.getElementById('mvHomeAnnouncements'))return;
 const hud=document.getElementById('mv116Hud');if(!hud)return;
 const section=make('section','mvHomeAnnouncements');section.id='mvHomeAnnouncements';
 section.setAttribute('aria-labelledby','mvHomeAnnouncementsTitle');section.hidden=true;section.inert=true;
 const heading=make('h2','mvHomeAnnouncementsHeading');heading.id='mvHomeAnnouncementsTitle';
 const bell=make('span','mvHomeAnnouncementsBell');bell.textContent='🛎️';bell.setAttribute('aria-hidden','true');
 const caption=make('span');heading.append(bell,caption);
 const contents=make('div','mvHomeAnnouncementsContent');section.append(heading,contents);
 hud.after(section);
 const button=make('button','mvHeaderButton');button.type='button';button.id='mvHomeAnnouncementsOpen';
 button.setAttribute('aria-controls',section.id);button.setAttribute('aria-expanded','false');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [name,value] of Object.entries({viewBox:'0 0 24 24',width:'22',height:'22',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(name,value);
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0');
 svg.append(path);
 const badge=make('span','mvHomeAnnouncementsBadge');badge.hidden=true;badge.setAttribute('aria-hidden','true');
 button.append(svg,badge);
 let key=homeAnnouncementReadKey(window.user?.id),expanded=false,records=[],lang='ja',welcome={owner:null,visible:false,ready:false},onboarding=null;
 // Session fallback is isolated by the same key when storage is blocked.
 const inMemory=new Map();
 function readIds(){
  try{
   const stored=parseHomeAnnouncementReadIds(window.localStorage.getItem(key));
   return [...new Set([...stored,...(inMemory.get(key)||[])])].slice(-MAX_READ);
  }catch{return inMemory.get(key)||[]}
 }
 function updateBadge(){
  const n=countUnreadHomeAnnouncements(records,readIds())+(welcome.ready&&welcome.owner&&welcome.owner===window.user?.id?1:0),label=COPY[lang][0];
  badge.textContent=n>0?String(n):'';badge.hidden=n===0;
  button.setAttribute('aria-label',n?label+' · '+UNREAD[lang](n):label);
  button.title=label;
  for(const detail of contents.querySelectorAll('details[data-notice-id]')){
   detail.dataset.unread=readIds().includes(detail.dataset.noticeId)?'false':'true';
  }
 }
 function markRead(id,expectedKey){
  // Only a currently visible, actually opened item can mark itself read.
  if(expectedKey!==key||key!==homeAnnouncementReadKey(window.user?.id)||!onHome()||section.hidden||document.hidden||!records.some(row=>row.id===id))return;
  const seen=readIds();if(seen.includes(id))return;
  const next=rememberHomeAnnouncementRead(seen,id);
  inMemory.set(key,next);
  try{window.localStorage.setItem(key,JSON.stringify(next))}catch{}
  updateBadge();
 }
 function render(){
  const nextKey=homeAnnouncementReadKey(window.user?.id);
  const changed=nextKey!==key;
  if(changed){key=nextKey;expanded=false;contents.replaceChildren();if(welcome.owner!==window.user?.id)welcome={owner:null,visible:false,ready:false};if(onboarding?.owner!==window.user?.id)onboarding=null;}
  const home=onHome();
  if(!home){expanded=false;onboarding=null;}
  if(onboarding&&(Date.now()>onboarding.until||onboarding.owner!==window.user?.id))onboarding=null;
  if(home&&onboarding&&welcome.ready&&welcome.owner===onboarding.owner&&!document.hidden&&!document.querySelector('dialog[open]')){
   // One contextual view after successful onboarding; never call a claim.
   expanded=true;onboarding=null;
  }
  button.hidden=!home;button.inert=!home;
  // Normally collapsed behind the header bell. Retain the notice corner if
  // an older or partially loaded header has no button mount point.
  const visible=home&&(expanded||!button.isConnected);
  section.hidden=!visible;section.inert=!visible;
  button.setAttribute('aria-expanded',String(visible));
  lang=currentLang();
  const copy=COPY[lang];records=selectHomeAnnouncements(HOME_ANNOUNCEMENTS,Date.now(),lang);
  caption.textContent=copy[0];updateBadge();
  if(!visible)return;
  const opened=new Set(Array.from(contents.querySelectorAll('details[open]'),node=>node.dataset.noticeId));
  contents.replaceChildren();
  if(!records.length){
   const empty=make('p','mvHomeAnnouncementsEmpty');empty.textContent=copy[1];
   const help=make('p','mvHomeAnnouncementsHint');help.textContent=copy[2];
   if(welcome.visible&&welcome.owner===window.user?.id)contents.append(help);else contents.append(empty,help);return;
  }
  for(const record of records){
   const detail=make('details','mvHomeAnnouncement');detail.dataset.noticeId=record.id;detail.open=opened.has(record.id);
   const summary=make('summary','mvHomeAnnouncementSummary');
   const category=make('span','mvHomeAnnouncementKind');category.dataset.kind=record.kind;category.textContent=copy[KINDS[record.kind]];
   const title=make('span','mvHomeAnnouncementTitle');title.textContent=record.title;
   const time=make('time','mvHomeAnnouncementDate');time.dateTime=record.publishedAt;
   try{time.textContent=new Intl.DateTimeFormat(lang,{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tokyo'}).format(record.published)}
   catch{time.textContent=record.publishedAt.slice(0,10)}
   summary.append(category,title,time);
   const body=make('p','mvHomeAnnouncementBody');body.textContent=record.body;
   const expectedKey=key;
   detail.addEventListener('toggle',()=>{if(detail.open&&detail.isConnected)markRead(record.id,expectedKey);});
   detail.append(summary,body);contents.append(detail);
  }
  updateBadge();
 }
 button.addEventListener('click',()=>{if(!onHome())return;onboarding=null;expanded=!expanded;render();if(expanded)document.dispatchEvent(new Event('mushiverse:home-announcements-open'));});
 document.addEventListener('mushiverse:onboarding-home-ready',event=>{
  const owner=window.user?.id;if(!owner||event.detail?.owner!==owner||!onHome()||document.hidden)return;
  onboarding={owner,until:Date.now()+15000};render();
 });
 document.addEventListener('mushiverse:welcome-notice-state',event=>{
  const v=event.detail;if(!v||v.owner!==window.user?.id)return;
  const next={owner:v.owner,visible:v.visible===true,ready:v.visible===true&&v.ready===true};
  if(next.owner===welcome.owner&&next.visible===welcome.visible&&next.ready===welcome.ready)return;
  welcome=next;render();
 });
 function attachBell(){
  const profile=hud.querySelector('.mvHeaderTools [data-mv-header-action="profile"]');
  if(!profile)return false;
  if(button.parentElement!==profile.parentElement||button.nextElementSibling!==profile)profile.before(button);
  return true;
 }
 // The existing compact header owns the profile/settings/friend shortcuts.
 // Insert one separate official bell immediately left of Profile.
 if(!attachBell()){
  const watch=new MutationObserver(()=>{if(attachBell()){watch.disconnect();render();}});
  watch.observe(hud,{childList:true,subtree:true});
 }
 new MutationObserver(render).observe(document.body,{attributes:true,attributeFilter:['data-screen','data-game-mode']});
 document.addEventListener('mushiverse:profile-account',render);
 document.addEventListener('mushiverse:language-changed',render);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
 window.addEventListener('pageshow',render);
 window.addEventListener('storage',event=>{if(event.key===key)render()});
 render();
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
}
