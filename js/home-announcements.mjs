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
 function render(){
  const visible=onHome();section.hidden=!visible;section.inert=!visible;if(!visible)return;
  const lang=currentLang(),copy=COPY[lang],records=selectHomeAnnouncements(HOME_ANNOUNCEMENTS,Date.now(),lang);
  caption.textContent=copy[0];
  const open=new Set(Array.from(contents.querySelectorAll('details[open]'),node=>node.dataset.noticeId));
  contents.replaceChildren();
  if(!records.length){
   const empty=make('p','mvHomeAnnouncementsEmpty');empty.textContent=copy[1];
   const help=make('p','mvHomeAnnouncementsHint');help.textContent=copy[2];
   contents.append(empty,help);return;
  }
  for(const record of records){
   const detail=make('details','mvHomeAnnouncement');detail.dataset.noticeId=record.id;detail.open=open.has(record.id);
   const summary=make('summary','mvHomeAnnouncementSummary');
   const category=make('span','mvHomeAnnouncementKind');category.dataset.kind=record.kind;category.textContent=copy[KINDS[record.kind]];
   const title=make('span','mvHomeAnnouncementTitle');title.textContent=record.title;
   const time=make('time','mvHomeAnnouncementDate');time.dateTime=record.publishedAt;
   try{time.textContent=new Intl.DateTimeFormat(lang,{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tokyo'}).format(record.published)}
   catch{time.textContent=record.publishedAt.slice(0,10)}
   summary.append(category,title,time);
   const body=make('p','mvHomeAnnouncementBody');body.textContent=record.body;
   detail.append(summary,body);contents.append(detail);
  }
 }
 new MutationObserver(render).observe(document.body,{attributes:true,attributeFilter:['data-screen','data-game-mode']});
 document.addEventListener('mushiverse:language-changed',render);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
 window.addEventListener('pageshow',render);
 render();
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
}
