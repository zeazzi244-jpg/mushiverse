import {markTutorialSeen} from './solo-tutorial.mjs';
import {appendTutorialCardDetails,developerReplayActive,mountDeveloperTutorialReplay} from './developer-tutorial-replay.mjs';
// The RPC returns one durable receipt per verified new account.
export async function loadPartner(client, owner, action, currentOwner, catalogue){
 if(!owner||currentOwner()!==owner||!client?.auth?.getSession||!client?.rpc)return null;
 const session=await client.auth.getSession();
 if(session.error||session.data?.session?.user?.id!==owner||currentOwner()!==owner)return null;
 const {data,error}=await client.rpc('first_partner_v1',{action});
 if(error)throw new Error('first_partner_unavailable');
 if(currentOwner()!==owner||!data||data.rarity!=='N'||!['battle','invite','home'].includes(data.stage))return null;
 const card=Array.isArray(catalogue)?catalogue.find(entry=>entry.id===data.cardId&&entry.rarity==='N'):null;
 return card?{owner,stage:data.stage,card,status:data.stage==='battle'?'pending':'completed'}:null;
}
// Sequence-aware, account-bound cache; a late resume cannot undo a completed
// stage, and A -> B -> A cannot reuse an earlier A request.
const stages=Object.freeze({battle:0,invite:1,home:2});
export function createPartnerReceiptState(){
 let activeOwner=null,generation=0,receipt=null;
 return {
  reset(owner){if(owner!==activeOwner){activeOwner=owner;generation++;receipt=null;return true;}return false;},
  token(owner){return owner===activeOwner?generation:null;},
  snapshot(owner){return owner===activeOwner?receipt:null;},
  apply(owner,token,next){
   if(owner!==activeOwner||token!==generation)return null;
   if(!next)return receipt;
   if(next.owner!==owner||!Object.hasOwn(stages,next.stage))return receipt;
   if(receipt&&(receipt.card.id!==next.card.id||stages[next.stage]<stages[receipt.stage]))return receipt;
   receipt=next;return receipt;
  }
 };
}
// Add exactly one server partner to the displayed inventory. Do not collapse
// genuine duplicate draws of that species; only remove prior synthetic rows.
export function mergeStarterReceipt(entries,record){
 const cards=Array.isArray(entries)?entries.filter(card=>card?.source!=='first-partner-receipt'):[];
 return record?.card?[...cards,{id:record.card.id,name:record.card.name,rarity:record.card.rarity,source:'first-partner-receipt'}]:cards;
}
export async function withPartnerTimeout(work,ms=8000){
 let timer;
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('first_partner_timeout')),ms)})]);}
 finally{clearTimeout(timer);}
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
 const state=createPartnerReceiptState();
 async function refresh(owner,action){
  if(own()!==owner)return null;
  state.reset(owner);
  const token=state.token(owner),before=state.snapshot(owner);
  const next=await withPartnerTimeout(loadPartner(window.db,owner,action,()=>state.token(owner)===token?own():null,window.mushiverseClassicCards||[]));
  if(own()!==owner||state.token(owner)!==token)return null;
  const receipt=state.apply(owner,token,next);
  if(receipt&&(!before||before.card.id!==receipt.card.id||before.stage!==receipt.stage)){
   document.dispatchEvent(new Event('mushiverse:first-partner-changed'));
  }
  return receipt;
 }
 window.mushiverseFirstPartnerState=owner=>owner&&own()===owner?state.snapshot(owner):null;
 window.mushiverseMergeFirstPartnerCards=entries=>mergeStarterReceipt(entries,state.snapshot(own()));
 window.mushiverseStartFirstPartnerBattle=owner=>{
  const record=window.mushiverseFirstPartnerState(owner);
  if(record?.stage!=='battle'||!window.mushiverseBattle?.ratings)return false;
  const fighter=card=>({...card,stats:window.mushiverseBattle.ratings(card.name)});
  const opponents=window.mushiverseClassicCards.filter(card=>card.rarity==='N'&&card.id!==record.card.id).map(fighter);
  return window.mushiverseOpenBattlePreview?.([fighter(record.card)],{opponents,
   stillOwned:name=>window.mushiverseFirstPartnerState(owner)?.card.name===name,
   firstPartner:{owner,name:record.card.name,finish:status=>finish(owner,status)}});
 };
 let activeOwner=null,declinedOwner=null,shownOwner=null,inFlight=false,pending=false,queued=false,paused=false;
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
  const w=words();dialog.lang=document.documentElement.lang;dialog.setAttribute('aria-label',w[0]);
  panel.replaceChildren(el('h2',w[0]),el('p',w[1],'mvFirstPartnerLead'));
  const art=window.mushiverseCardArt?.(record.card.name,record.card.rarity,true);
  const card=el('div',undefined,'mvFirstPartnerCard');
  card.append(el('strong',record.card.rarity),el('h3',record.card.name));
  if(art)card.append(art);
  appendTutorialCardDetails(card,record.card,document.documentElement.lang);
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
  panel.append(card,notice,start,later);dialog.showModal();shownOwner=owner;start.focus({preventScroll:true});return true;
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();declinedOwner=own();close();showResume(state.snapshot(own()),own());});
 resume.addEventListener('click',()=>{
  const owner=own(),record=window.mushiverseFirstPartnerState?.(owner);
  if(owner&&record?.status==='pending')show(record,owner);
 });
 // Only a real, settled HP0 result may advance the tutorial. The battle closes
 // before the separate invite UI opens. Persist first, emit exactly once.
 async function finish(owner,status){
  if(own()!==owner||status!=='completed')return false;
  try{
   const next=await refresh(owner,'finish_battle');
   if(!next||next.stage==='battle')return false;
   close();removeResume();
   setTimeout(()=>{if(own()===owner){
    document.querySelector('nav [data-tab="profile"]')?.click();schedule();
   }},0);
   return true;
  }catch{return false;}
 }
 window.mushiverseFinishInvite=async owner=>{
  if(own()!==owner)return false;
  const next=await refresh(owner,'finish_invite');
  if(own()!==owner||next?.stage!=='home')return false;
  markTutorialSeen(localStorage,owner);return true;
 };
 let invited=null;
 async function check(){
  queued=false;
  if(paused||developerReplayActive())return;
  if(inFlight){pending=true;return;}
  inFlight=true;
  try{
   const owner=own();
   if(!owner||document.hidden){removeResume();return;}
   const record=await refresh(owner,'resume');
   if(developerReplayActive())return;
   if(own()!==owner||!home()||document.hidden||paused){removeResume();return;}
   if(record?.stage==='invite'){
    removeResume();
    // Kids mode never exposes social rewards; treat this optional step as skipped.
    const kids=document.body.classList.contains('mv128Kids');
    if(kids){await window.mushiverseFinishInvite(owner);return;}
    if(invited!==owner&&!document.querySelector('dialog[open]')){
     const token=state.token(owner);
     const opened=await window.mushiverseOfferFirstReferral?.(owner);
     if(opened===true&&own()===owner&&state.token(owner)===token){
      invited=owner;
      document.dispatchEvent(new CustomEvent('mushiverse:first-tutorial-complete',{detail:{owner}}));
     }
    }
    return;
   }
   if(record?.stage==='home'){markTutorialSeen(localStorage,owner);removeResume();return;}
   if(record?.status!=='pending'){removeResume();return;}
   showResume(record,owner);
   if(shownOwner!==owner&&declinedOwner!==owner)show(record,owner);
  }catch{/* Failed reads are not proof of new ownership. */}
  finally{inFlight=false;if(pending){pending=false;schedule();}}
 }
 function schedule(){if(queued||developerReplayActive())return;queued=true;setTimeout(check,0);}
 document.addEventListener('mushiverse:profile-account',()=>{
  const owner=own();if(owner!==activeOwner){activeOwner=owner;state.reset(owner);invited=null;shownOwner=null;declinedOwner=null;close();removeResume();document.dispatchEvent(new Event('mushiverse:first-partner-changed'));}
  schedule();
 });
 document.addEventListener('mushiverse:duel-inventory',schedule);
 // Shared wallet refresh publishes on window; local acquisition publishes on document.
 window.addEventListener('mushiverse:duel-inventory',schedule);
 document.addEventListener('mushiverse:home-opened',schedule);
 document.addEventListener('mushiverse:battle-audio-close',schedule);
 // The invite/partner offer is not consumed while another modal is open.
 document.addEventListener('close',event=>{if(event.target?.tagName==='DIALOG')schedule();},true);
 window.addEventListener('online',schedule);
 window.addEventListener('pageshow',()=>{paused=false;schedule();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
 window.addEventListener('pagehide',()=>{paused=true;close();});
 mountDeveloperTutorialReplay();
 schedule();
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
}
