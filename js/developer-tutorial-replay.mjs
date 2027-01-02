// Read-only owner capability and ephemeral developer replay. The server's
// auth.getUser response, not email/query/local user metadata, is authoritative.
// A trusted administrator must explicitly provision the dedicated app_metadata
// flag for the single intended owner before this tool becomes visible.
const CLAIM='mushiverse_developer_tutorial_replay';
const HANDS=['グー','チョキ','パー'];
const EN_HANDS=['Rock','Scissors','Paper'];
let activeTicket=null, closingReplay=false;
export function developerReplayActive(){return activeTicket!==null||closingReplay;}
export function authorizedDeveloperReplay(ticket,owner){
 return !!ticket&&ticket===activeTicket&&ticket.owner===owner;
}
export async function verifiedReplayOwner(client,expected,current){
 if(!expected||current()!==expected||typeof client?.auth?.getUser!=='function')return false;
 let timer;
 try{
  const response=await Promise.race([client.auth.getUser(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),8000)})]);
  const user=response?.data?.user;
  return current()===expected&&!!user&&user.id===expected&&!response.error&&user.is_anonymous===false&&
   !!(user.email_confirmed_at||user.phone_confirmed_at)&&user.app_metadata?.[CLAIM]===true;
 }catch{return false;}finally{clearTimeout(timer);}
}
export function tutorialCardInfo(card,lang='ja',scope=globalThis.window){
 const ratings=scope?.mushiverseBattle?.ratings?.(card?.name);
 if(!Array.isArray(ratings)||ratings.length!==3||!ratings.every(Number.isFinite))return null;
 const fighter={...card,stats:ratings},s=scope.mushiverseSoloStats?.(fighter),m=scope.mushiverseSoloMove?.(fighter);
 if(!s||![s.power,s.hp,s.attack,s.defense].every(Number.isFinite)||!Number.isInteger(m?.key)||m.key<0||m.key>2)return null;
 const ja=lang==='ja',hand=(ja?HANDS:EN_HANDS)[m.key];
 return {fighter,hand,handKey:['rock','scissors','paper'][m.key],power:s.power,hp:s.hp,attack:s.attack,defense:s.defense,move:ja?m.name:m.en};
}
function el(tag,label,cls){const e=document.createElement(tag);if(label!==undefined)e.textContent=label;if(cls)e.className=cls;return e;}
export function appendTutorialCardDetails(cardBox,card,lang){
 const data=tutorialCardInfo(card,lang);
 if(!data)return false;
 const ja=lang==='ja',details=el('div',undefined,'mvTutorialCardDetails');
 const hand=el('strong',(ja?'とくいな手：':'Preferred hand: ')+data.hand,'mvTutorialPreferredHand');
 hand.dataset.preferredHand=data.handKey;
 details.append(hand);
 const list=el('dl',undefined,'mvTutorialStatGrid');
 for(const [name,value,key] of [[ja?'つよさ':'Power',data.power,'power'],['HP',data.hp,'hp'],[ja?'こうげき':'ATK',data.attack,'attack'],[ja?'ぼうぎょ':'DEF',data.defense,'defense']]){
  const row=el('div');row.dataset.tutorialStat=key;row.append(el('dt',name),el('dd',String(value)));list.append(row);
 }
 details.append(list,el('p',(ja?'ひっさつわざ：':'Special: ')+data.move,'mvTutorialMove'));
 details.append(el('small',ja?'HPは体力・こうげきはダメージ・ぼうぎょは受けるダメージを減らす力だよ。':'HP is health, ATK deals damage and DEF reduces incoming damage.'));
 cardBox.append(details);return true;
}
export function mountDeveloperTutorialReplay(){
 if(typeof document==='undefined'||document.getElementById('mvDeveloperTutorialReplayDialog'))return;
 const root=document.getElementById('profile');
 if(!root)return;
 const own=()=>window.user?.id??null,home=()=>document.body.dataset.screen==='profile',kids=()=>document.body.classList.contains('mv128Kids');
 const lang=()=>typeof globalPreferredLanguage==='function'?globalPreferredLanguage():document.documentElement.lang;
 const tr=(ja,en)=>lang()==='ja'?ja:en;
 const section=el('section',undefined,'panel');section.id='mvDeveloperTutorialReplay';
 const button=el('button',tr('チュートリアルをもう一度遊ぶ','Play the tutorial again'),'mvFirstPartnerPrimary');
 button.id='mvDeveloperTutorialReplayOpen';button.type='button';section.append(button);
 const dialog=el('dialog',undefined,'mvFirstPartnerDialog');dialog.id='mvDeveloperTutorialReplayDialog';
 const panel=el('section',undefined,'mvFirstPartnerPanel');dialog.append(panel);document.body.append(dialog);
 let generation=0,verified=null,lastOwner=null,checking=false,handoff=false;
 const hide=()=>{verified=null;section.remove();};
 const current=token=>()=>token===generation?own():null;
 async function authorize(owner,token){
  return !kids()&&await verifiedReplayOwner(window.db,owner,current(token))&&token===generation&&!kids();
 }
 function resetReplay(){
  activeTicket=null;handoff=false;closingReplay=true;
  setTimeout(()=>{closingReplay=false;},0);
 }
 function dismiss(){if(dialog.open)dialog.close();else resetReplay();}
 function closeAll(){
  if(dialog.open)dismiss();
  else if(activeTicket){window.mushiverseCloseDeveloperTutorialBattle?.(activeTicket);resetReplay();}
 }
 function visible(){
  if(verified===own()&&verified&&!kids()){
   const toggle=document.getElementById('mv86AdvancedToggle');
   if(toggle?.parentNode===root&&!section.isConnected)toggle.after(section);
   else if(!section.isConnected)root.append(section);
  }else section.remove();
 }
 async function check(){
  const owner=own();
  if(!owner||kids()||document.hidden||!home()){hide();return;}
  const token=++generation;hide();
  if(await authorize(owner,token)){verified=owner;visible();}
 }
 async function open(){
  if(checking||!home()||!root.classList.contains('mv86Expanded')||dialog.open||
     document.querySelector('dialog[open]')||activeTicket)return;
  const owner=own(),token=++generation;checking=true;button.disabled=true;
  try{
   if(!owner||verified!==owner||!await authorize(owner,token)){hide();return;}
   if(token!==generation||own()!==owner||!home()||document.querySelector('dialog[open]'))return;
   const cards=(window.mushiverseClassicCards||[]).filter(c=>c.rarity==='N'&&tutorialCardInfo(c,lang()));
   if(cards.length<2)return;
   const card=cards[0],info=tutorialCardInfo(card,lang());
   const opponents=cards.slice(1).map(c=>tutorialCardInfo(c,lang()).fighter);
   const ticket=Object.freeze({owner,name:card.name});
   activeTicket=ticket;handoff=false;
   dialog.lang=lang();dialog.setAttribute('aria-label',tr('開発者チュートリアル','Developer tutorial'));
   panel.replaceChildren(el('h2',tr('はじめての相棒！','Your first partner!')),el('p',tr('れんしゅうカードで遊ぼう','Practice with this sample card'),'mvFirstPartnerLead'));
   const art=window.mushiverseCardArt?.(card.name,card.rarity,true),box=el('div',undefined,'mvFirstPartnerCard');
   box.append(el('strong',card.rarity),el('h3',card.name));if(art)box.append(art);
   appendTutorialCardDetails(box,card,lang());
   const notice=el('p',tr('開発者用の練習です。カード・コイン・経験値・初回記録は変わりません。','This practice changes no cards, coins, XP or first-run records.'),'mvFirstPartnerNotice');
   notice.setAttribute('role','status');
   const start=el('button',tr('相棒とバトルをはじめる','Battle with my partner'),'mvFirstPartnerPrimary');
   start.type='button';start.dataset.developerReplayStart='true';
   start.addEventListener('click',async()=>{
    if(start.disabled||!authorizedDeveloperReplay(ticket,own()))return;
    start.disabled=true;
    if(!await authorize(owner,generation)||!authorizedDeveloperReplay(ticket,own())){hide();dismiss();return;}
    handoff=true;dialog.close();document.dispatchEvent(new Event('mushiverse:tutorial-audio-close'));
    let ok=false;
    try{ok=window.mushiverseOpenBattlePreview?.([info.fighter],{opponents,developerReplay:ticket,
      finishDeveloperReplay:async()=>{const ok=authorizedDeveloperReplay(ticket,own())&&await authorize(owner,generation);if(!ok)hide();return ok;},
      locale:lang})===true;}catch{}
    if(!ok)resetReplay();
   });
   const cancel=el('button',tr('ホームへもどる','Back to Home'),'mvFirstPartnerSecondary');
   cancel.type='button';cancel.addEventListener('click',dismiss);
   panel.append(box,notice,start,cancel);dialog.showModal();start.focus({preventScroll:true});
   document.dispatchEvent(new Event('mushiverse:tutorial-audio-open'));
  }finally{checking=false;button.disabled=false;}
 }
 button.addEventListener('click',()=>void open());
 dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
 dialog.addEventListener('close',()=>{
  if(!handoff){document.dispatchEvent(new Event('mushiverse:tutorial-audio-close'));resetReplay();}
 });
 document.addEventListener('mushiverse:battle-audio-close',()=>{
  if(activeTicket&&handoff){closingReplay=true;setTimeout(()=>resetReplay(),0);}
 });
 document.addEventListener('mushiverse:profile-account',()=>{
  const owner=own();if(owner!==lastOwner){lastOwner=owner;generation++;hide();closeAll();}
  void check();
 });
 document.addEventListener('mushiverse:home-opened',()=>void check());
 document.addEventListener('click',e=>{if(e.target?.closest?.('#mv86AdvancedToggle')&&!activeTicket)void check();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!activeTicket)void check();});
 window.addEventListener('online',()=>{if(!activeTicket)void check();});
 window.addEventListener('pagehide',()=>{generation++;hide();closeAll();});
 if(typeof MutationObserver==='function')new MutationObserver(()=>{
  if(kids()){generation++;hide();closeAll();}
 }).observe(document.body,{attributes:true,attributeFilter:['class']});
 void check();
}
