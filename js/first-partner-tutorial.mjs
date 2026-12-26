import {markTutorialSeen} from './solo-tutorial.mjs';
// First-partner flow: explicit verified signup evidence, then existing owner-local
// wallet, existing solo battle engine, no server-side award or payments.
const PREFIX='mushiverse-first-partner-signup-v1:';
export function recordFreshSignup(storage,user,now=Date.now()){
 const owner=user?.id,createdAt=user?.created_at,created=Date.parse(createdAt);
 // Supabase may return an obfuscated existing user with no identities.
 if(typeof owner!=='string'||!owner||user.is_anonymous===true||!Array.isArray(user.identities)||!user.identities.length||
    !Number.isFinite(created)||created<now-300000||created>now+60000)return false;
 try{
  const key=PREFIX+owner;
  if(storage.getItem(key)!==null)return hasFreshSignup(storage,user);
  storage.setItem(key,JSON.stringify({owner,createdAt}));
  return true;
 }catch{return false;}
}
export function hasFreshSignup(storage,user){
 if(typeof user?.id!=='string'||!user.id||user.is_anonymous===true||typeof user.created_at!=='string')return false;
 try{
  const proof=JSON.parse(storage.getItem(PREFIX+user.id));
  return proof?.owner===user.id&&proof.createdAt===user.created_at;
 }catch{return false;}
}
export function clearFreshSignup(storage,owner){
 try{storage.removeItem(PREFIX+owner);}catch{}
}
const copy={
 ja:['はじめての相棒！','むしカードを1枚プレゼント','このカードは端末に保存されます。コインは使いません。','相棒とバトルをはじめる','チュートリアルをスキップ','あとでつづける','はじめてのバトルをつづける','もう一度お試しください。'],
 en:['Your first partner!','One free insect card','This card is saved on this device. No coins are spent.','Battle with my partner','Skip tutorial','Later','Continue first battle','Please try again.'],
 ko:['첫 파트너!','곤충 카드 1장 선물','카드는 이 기기에 저장됩니다. 코인은 사용하지 않습니다.','파트너와 배틀 시작','튜토리얼 건너뛰기','나중에','첫 배틀 계속하기','다시 시도해 주세요.'],
 'zh-Hans':['第一位伙伴！','赠送一张昆虫卡','卡片保存在此设备，不消耗金币。','与伙伴开始战斗','跳过教程','稍后','继续首次战斗','请重试。'],
 'zh-Hant':['第一位夥伴！','贈送一張昆蟲卡','卡片儲存在此裝置，不消耗金幣。','與夥伴開始戰鬥','跳過教學','稍後','繼續首次戰鬥','請重試。'],
 es:['¡Tu primer compañero!','Una carta de insecto gratis','La carta se guarda en este dispositivo. No se gastan monedas.','Batalla con mi compañero','Omitir tutorial','Más tarde','Continuar primera batalla','Inténtalo de nuevo.'],
 fr:['Ton premier partenaire !','Une carte insecte offerte','Cette carte est enregistrée sur cet appareil. Aucune pièce dépensée.','Combattre avec mon partenaire','Passer le tutoriel','Plus tard','Continuer le premier combat','Réessaie.'],
 de:['Dein erster Partner!','Eine kostenlose Insektenkarte','Diese Karte wird auf diesem Gerät gespeichert. Keine Münzen werden verwendet.','Mit meinem Partner kämpfen','Tutorial überspringen','Später','Ersten Kampf fortsetzen','Bitte erneut versuchen.']
};
const words=()=>copy[typeof globalPreferredLanguage==='function'?globalPreferredLanguage():document.documentElement.lang]||copy.en;
function el(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
function button(label,run,className){const node=el('button',label,className);node.type='button';node.addEventListener('click',run);return node;}
function mount(){
 if(window.mushiverseFirstPartnerMounted)return;window.mushiverseFirstPartnerMounted=true;
 window.mushiverseRecordFreshSignup=user=>recordFreshSignup(localStorage,user);
 window.mushiverseHasFreshSignup=user=>hasFreshSignup(localStorage,user);
 window.mushiverseClearFreshSignup=owner=>clearFreshSignup(localStorage,owner);
 let activeOwner=null,declinedOwner=null,shownOwner=null,inFlight=false,pending=false,queued=false;
 const dialog=el('dialog',undefined,'mvFirstPartnerDialog');dialog.id='mvFirstPartnerDialog';
 const panel=el('section',undefined,'mvFirstPartnerPanel');dialog.append(panel);document.body.append(dialog);
 const close=()=>{if(dialog.open)dialog.close();};
 const own=()=>window.user?.id??null;
 const home=()=>document.body.dataset.screen==='profile';
 const resume=el('button',undefined,'mvFirstPartnerResume');resume.id='mvFirstPartnerResume';resume.type='button';resume.hidden=true;
 function removeResume(){resume.hidden=true;resume.remove();}
 function showResume(record,owner){
  if(record?.status!=='pending'||own()!==owner){removeResume();return;}
  const host=document.querySelector('#mv86ProfileBody,#mv86ProfileCard');
  if(host&&!resume.isConnected)host.append(resume);
  resume.textContent=words()[6];resume.hidden=false;
 }
 function show(record,owner){
  if(dialog.open||!home()||own()!==owner||record?.status!=='pending'||
     document.querySelector('dialog[open]:not(#mvFirstPartnerDialog)'))return false;
  const w=words();shownOwner=owner;dialog.lang=document.documentElement.lang;dialog.setAttribute('aria-label',w[0]);
  panel.replaceChildren(el('h2',w[0]),el('p',w[1],'mvFirstPartnerLead'));
  const art=window.mushiverseCardArt?.(record.card.name,record.card.rarity,true);
  const card=el('div',undefined,'mvFirstPartnerCard');
  card.append(el('strong',record.card.rarity),el('h3',record.card.name));if(art)card.append(art);
  const notice=el('p',w[2],'mvFirstPartnerNotice');notice.setAttribute('role','status');
  const start=button(w[3],async()=>{
   if(own()!==owner||start.disabled)return;
   start.disabled=true;declinedOwner=owner;close();
   let ok=false;
   try{ok=await window.mushiverseStartFirstPartnerBattle?.(owner)===true;}catch{}
   if(!ok&&own()===owner){declinedOwner=null;shownOwner=null;show(record,owner);const nextNotice=panel.querySelector('.mvFirstPartnerNotice');if(nextNotice)nextNotice.textContent=w[7];}
  },'mvFirstPartnerPrimary');
  start.dataset.firstPartnerStart='true';
  const skip=button(w[4],()=>{
   if(own()!==owner)return;
   if(window.mushiverseFirstPartnerFinish?.(owner,'skipped')===true){markTutorialSeen(localStorage,owner);close();removeResume();}
   else notice.textContent=w[7];
  },'mvFirstPartnerSecondary');skip.dataset.firstPartnerSkip='true';
  const later=button(w[5],()=>{declinedOwner=owner;close();showResume(record,owner);},'mvFirstPartnerSecondary');
  panel.append(card,notice,start,skip,later);dialog.showModal();start.focus({preventScroll:true});return true;
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();declinedOwner=own();close();});
 resume.addEventListener('click',()=>{
  const owner=own(),record=window.mushiverseFirstPartnerState?.(owner);
  if(owner&&record?.status==='pending')show(record,owner);
 });
 // Only a real, settled HP0 result may use this callback. The battle closes
 // before the separate invite UI opens. Persist first, emit exactly once.
 window.mushiverseFirstPartnerBattleFinish=(owner,status)=>{
  if(own()!==owner||!['completed','skipped'].includes(status)||window.mushiverseFirstPartnerFinish?.(owner,status)!==true)return false;
  close();removeResume();
  queueMicrotask(()=>{
   if(own()!==owner)return;
   document.querySelector('nav [data-tab="profile"]')?.click();
   if(status==='completed')document.dispatchEvent(new CustomEvent('mushiverse:first-tutorial-complete',{detail:{owner}}));
  });
  return true;
 };
 async function check(){
  queued=false;
  if(inFlight){pending=true;return;}
  inFlight=true;
  try{
   const owner=own();
   if(!owner||!home()||document.hidden){removeResume();return;}
   const reply=await window.db?.auth?.getSession?.();
   const session=reply?.data?.session;
   if(reply?.error||!session?.access_token||session.user?.id!==owner||session.user.is_anonymous===true||own()!==owner)return;
   let record=window.mushiverseFirstPartnerState?.(owner);
   if(!record&&hasFreshSignup(localStorage,session.user)&&window.mushiverseFirstPartnerServerEmpty?.(owner)===true){
    record=await window.mushiverseFirstPartnerAcquire?.(owner);
   }
   if(own()!==owner||!home()||record?.status!=='pending'){removeResume();return;}
   showResume(record,owner);
   if(shownOwner!==owner&&declinedOwner!==owner)show(record,owner);
  }catch{/* Failed reads are not proof of new ownership. */}
  finally{inFlight=false;if(pending){pending=false;schedule();}}
 }
 function schedule(){if(queued)return;queued=true;setTimeout(check,0);}
 document.addEventListener('mushiverse:profile-account',()=>{
  const owner=own();if(owner!==activeOwner){activeOwner=owner;shownOwner=null;declinedOwner=null;close();removeResume();}
  schedule();
 });
 document.addEventListener('mushiverse:duel-inventory',schedule);
 // Shared wallet refresh publishes on window; local acquisition publishes on document.
 window.addEventListener('mushiverse:duel-inventory',schedule);
 document.addEventListener('mushiverse:home-opened',schedule);
 document.addEventListener('mushiverse:battle-audio-close',schedule);
 window.addEventListener('pageshow',schedule);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
 window.addEventListener('pagehide',close);
 schedule();
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
}
