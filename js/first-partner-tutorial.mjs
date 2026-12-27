import {markTutorialSeen} from './solo-tutorial.mjs';
// The RPC returns one durable receipt per verified new account.
export async function loadPartner(client, owner, action, currentOwner, catalogue){
 if(!owner||currentOwner()!==owner)return null;
 const session=await client.auth.getSession();
 if(session.error||session.data?.session?.user?.id!==owner||currentOwner()!==owner)return null;
 const {data,error}=await client.rpc('first_partner_v1',{action});
 if(error)throw new Error('first_partner_unavailable');
 if(currentOwner()!==owner||!data||data.rarity!=='N'||!['battle','invite','home'].includes(data.stage))return null;
 const card=catalogue.find(entry=>entry.id===data.cardId&&entry.rarity==='N');
 return card?{owner,stage:data.stage,card,status:data.stage==='battle'?'pending':'completed'}:null;
}
const copy={
 ja:['はじめての相棒！','むしカードを1枚プレゼント','このカードはアカウントに保存されます。コインは使いません。','相棒とバトルをはじめる','チュートリアルをスキップ','あとでつづける','はじめてのバトルをつづける','もう一度お試しください。'],
 en:['Your first partner!','One free insect card','This card is saved to your account. No coins are spent.','Battle with my partner','Skip tutorial','Later','Continue first battle','Please try again.'],
 ko:['첫 파트너!','곤충 카드 1장 선물','카드는 계정에 저장됩니다. 코인은 사용하지 않습니다.','파트너와 배틀 시작','튜토리얼 건너뛰기','나중에','첫 배틀 계속하기','다시 시도해 주세요.'],
 'zh-Hans':['第一位伙伴！','赠送一张昆虫卡','卡片保存在账户，不消耗金币。','与伙伴开始战斗','跳过教程','稍后','继续首次战斗','请重试。'],
 'zh-Hant':['第一位夥伴！','贈送一張昆蟲卡','卡片儲存在帳號，不消耗金幣。','與夥伴開始戰鬥','跳過教學','稍後','繼續首次戰鬥','請重試。'],
 es:['¡Tu primer compañero!','Una carta de insecto gratis','La carta se guarda en tu cuenta. No se gastan monedas.','Batalla con mi compañero','Omitir tutorial','Más tarde','Continuar primera batalla','Inténtalo de nuevo.'],
 fr:['Ton premier partenaire !','Une carte insecte offerte','Cette carte est enregistrée sur ton compte. Aucune pièce dépensée.','Combattre avec mon partenaire','Passer le tutoriel','Plus tard','Continuer le premier combat','Réessaie.'],
 de:['Dein erster Partner!','Eine kostenlose Insektenkarte','Diese Karte wird in deinem Konto gespeichert. Keine Münzen werden verwendet.','Mit meinem Partner kämpfen','Tutorial überspringen','Später','Ersten Kampf fortsetzen','Bitte erneut versuchen.']
};
const words=()=>copy[typeof globalPreferredLanguage==='function'?globalPreferredLanguage():document.documentElement.lang]||copy.en;
function el(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
function button(label,run,className){const node=el('button',label,className);node.type='button';node.addEventListener('click',run);return node;}
function mount(){
 if(window.mushiverseFirstPartnerMounted)return;window.mushiverseFirstPartnerMounted=true;
 let receipt=null;
 async function refresh(owner,action){
  const next=await loadPartner(window.db,owner,action,own,window.mushiverseClassicCards||[]);
  if(own()!==owner)return null;
  receipt=next;
  return next;
 }
 window.mushiverseFirstPartnerState=owner=>owner&&own()===owner&&receipt?.owner===owner?receipt:null;
 window.mushiverseStartFirstPartnerBattle=owner=>{
  const record=window.mushiverseFirstPartnerState(owner);
  if(record?.stage!=='battle'||!window.mushiverseBattle?.ratings)return false;
  const fighter=card=>({...card,stats:window.mushiverseBattle.ratings(card.name)});
  const opponents=window.mushiverseClassicCards.filter(card=>card.rarity==='N'&&card.id!==record.card.id).map(fighter);
  return window.mushiverseOpenBattlePreview?.([fighter(record.card)],{opponents,
   stillOwned:name=>window.mushiverseFirstPartnerState(owner)?.card.name===name,
   firstPartner:{owner,name:record.card.name,finish:status=>finish(owner,status)}});
 };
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
  card.append(el('strong',record.card.rarity),el('h3',record.card.name));
  const ratings=window.mushiverseBattle?.ratings(record.card.name);
  const power=ratings&&window.mushiverseSoloStats?.({...record.card,stats:ratings})?.power;
  if(Number.isFinite(power))card.append(el('p',(document.documentElement.lang==='ja'?'つよさ ':'Power ')+power));if(art)card.append(art);
  const notice=el('p',w[2],'mvFirstPartnerNotice');notice.setAttribute('role','status');
  const start=button(w[3],async()=>{
   if(own()!==owner||start.disabled)return;
   start.disabled=true;declinedOwner=owner;close();
   let ok=false;
   try{ok=await window.mushiverseStartFirstPartnerBattle?.(owner)===true;}catch{}
   if(!ok&&own()===owner){declinedOwner=null;shownOwner=null;show(record,owner);const nextNotice=panel.querySelector('.mvFirstPartnerNotice');if(nextNotice)nextNotice.textContent=w[7];}
  },'mvFirstPartnerPrimary');
  start.dataset.firstPartnerStart='true';
  const later=button(w[5],()=>{declinedOwner=owner;close();showResume(record,owner);},'mvFirstPartnerSecondary');
  panel.append(card,notice,start,later);dialog.showModal();start.focus({preventScroll:true});return true;
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();declinedOwner=own();close();});
 resume.addEventListener('click',()=>{
  const owner=own(),record=window.mushiverseFirstPartnerState?.(owner);
  if(owner&&record?.status==='pending')show(record,owner);
 });
 // Only a real, settled HP0 result may use this callback. The battle closes
 // before the separate invite UI opens. Persist first, emit exactly once.
 async function finish(owner,status){
  if(own()!==owner||!['completed','skipped'].includes(status))return false;
  try{
   const next=await refresh(owner,'finish_battle');
   if(!next||next.stage==='battle')return false;
   markTutorialSeen(localStorage,owner);close();removeResume();
   setTimeout(()=>{if(own()===owner){
    document.querySelector('nav [data-tab="profile"]')?.click();schedule();
   }},0);
   return true;
  }catch{return false;}
 }
 window.mushiverseFinishInvite=async owner=>(await refresh(owner,'finish_invite'))?.stage==='home';
 let invited=null;
 async function check(){
  queued=false;
  if(inFlight){pending=true;return;}
  inFlight=true;
  try{
   const owner=own();
   if(!owner||!home()||document.hidden){removeResume();return;}
   const record=await refresh(owner,'resume');
   if(record?.stage==='invite'&&own()===owner&&home()&&invited!==owner){
    invited=owner;
    document.dispatchEvent(new CustomEvent('mushiverse:first-tutorial-complete',{detail:{owner}}));
   }
   if(own()!==owner||!home()||record?.status!=='pending'){removeResume();return;}
   showResume(record,owner);
   if(shownOwner!==owner&&declinedOwner!==owner)show(record,owner);
  }catch{/* Failed reads are not proof of new ownership. */}
  finally{inFlight=false;if(pending){pending=false;schedule();}}
 }
 function schedule(){if(queued)return;queued=true;setTimeout(check,0);}
 document.addEventListener('mushiverse:profile-account',()=>{
  const owner=own();if(owner!==activeOwner){activeOwner=owner;receipt=null;invited=null;shownOwner=null;declinedOwner=null;close();removeResume();}
  schedule();
 });
 document.addEventListener('mushiverse:duel-inventory',schedule);
 // Shared wallet refresh publishes on window; local acquisition publishes on document.
 window.addEventListener('mushiverse:duel-inventory',schedule);
 document.addEventListener('mushiverse:home-opened',schedule);
 document.addEventListener('mushiverse:battle-audio-close',schedule);
 window.addEventListener('online',()=>{invited=null;schedule();});
 window.addEventListener('pageshow',schedule);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
 window.addEventListener('pagehide',close);
 schedule();
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
}
