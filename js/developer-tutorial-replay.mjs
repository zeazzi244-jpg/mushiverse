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
 const pilotButton=el('button',tr('初回・招待のテスト（本人限定）','First-run and referral test (owner only)'),'mvFirstPartnerSecondary');
 pilotButton.id='mvDeveloperOnboardingPilotOpen';pilotButton.type='button';section.append(pilotButton);
 const dialog=el('dialog',undefined,'mvFirstPartnerDialog');dialog.id='mvDeveloperTutorialReplayDialog';
 const panel=el('section',undefined,'mvFirstPartnerPanel');dialog.append(panel);document.body.append(dialog);
 let generation=0,verified=null,lastOwner=null,checking=false,handoff=false,nextPilot=null;
 const hide=()=>{verified=null;section.remove();};
 const current=token=>()=>token===generation?own():null;
 async function authorize(owner,token){
  return !kids()&&await verifiedReplayOwner(window.db,owner,current(token))&&token===generation&&!kids();
 }
 function resetReplay(){
  activeTicket=null;handoff=false;nextPilot=null;closingReplay=true;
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
 async function open(pilot=false){
  if(checking||!home()||!root.classList.contains('mv86Expanded')||dialog.open||
     document.querySelector('dialog[open]')||activeTicket)return;
  const owner=own(),token=++generation;checking=true;button.disabled=true;pilotButton.disabled=true;
  try{
   if(!owner||verified!==owner||!await authorize(owner,token)){hide();return;}
   if(token!==generation||own()!==owner||!home()||document.querySelector('dialog[open]'))return;
   const cards=(window.mushiverseClassicCards||[]).filter(c=>c.rarity==='N'&&tutorialCardInfo(c,lang()));
   if(cards.length<2)return;
   const card=pilot?cards[Math.min(cards.length-1,Math.floor(Math.random()*cards.length))]:cards[0],info=tutorialCardInfo(card,lang());
   const opponents=cards.filter(c=>c!==card).map(c=>tutorialCardInfo(c,lang()).fighter);
   const ticket=Object.freeze({owner,name:card.name,pilot:pilot===true});
   activeTicket=ticket;handoff=false;
   dialog.lang=lang();dialog.setAttribute('aria-label',pilot?tr('本人限定 初回・招待テスト','Owner-only first-run and referral test'):tr('開発者チュートリアル','Developer tutorial'));
   panel.replaceChildren(el('h2',tr('はじめての相棒！','Your first partner!')),el('p',pilot?tr('テスト用Nカード1枚（付与なし）','One sample N card (not granted)'):tr('れんしゅうカードで遊ぼう','Practice with this sample card'),'mvFirstPartnerLead'));
   const art=window.mushiverseCardArt?.(card.name,card.rarity,true),box=el('div',undefined,'mvFirstPartnerCard');
   box.append(el('strong',card.rarity),el('h3',card.name));if(art)box.append(art);
   appendTutorialCardDetails(box,card,lang());
   const notice=el('p',pilot?tr('テスト専用です。本物のカード・コインは受け取れません。初回記録も変わりません。','Test only. No real card, coins or first-run record changes.'):tr('開発者用の練習です。カード・コイン・経験値・初回記録は変わりません。','This practice changes no cards, coins, XP or first-run records.'),'mvFirstPartnerNotice');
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
      finishDeveloperReplay:async won=>{const ok=authorizedDeveloperReplay(ticket,own())&&await authorize(owner,generation);if(!ok)hide();else if(ticket.pilot&&won===true)nextPilot=ticket;return ok;},
      locale:lang})===true;}catch{}
    if(!ok)resetReplay();
   });
   const cancel=el('button',tr('ホームへもどる','Back to Home'),'mvFirstPartnerSecondary');
   cancel.type='button';cancel.addEventListener('click',dismiss);
   panel.append(box,notice,start,cancel);dialog.showModal();start.focus({preventScroll:true});
   document.dispatchEvent(new Event('mushiverse:tutorial-audio-open'));
  }finally{checking=false;button.disabled=false;pilotButton.disabled=false;}
 }
 // This screen is an in-memory UI rehearsal only. It deliberately never calls
 // the real referral API, changes wallet/collection, or marks onboarding done.
 async function showPilotReferral(ticket){
  const token=generation;
  if(!authorizedDeveloperReplay(ticket,own())||!await authorize(ticket.owner,token)||!authorizedDeveloperReplay(ticket,own())||!home()||document.querySelector('dialog[open]')){if(activeTicket===ticket)resetReplay();return;}
  handoff=false;closingReplay=false;dialog.setAttribute('aria-label',tr('テスト専用 招待報酬','Test-only referral rewards'));
  panel.replaceChildren(el('h2',tr('招待コード（テスト専用）','Referral code (test only)')),el('p',tr('本物のカード・コイン・初回記録は一切変わりません。','No real cards, coins or first-run records change.'),'mvFirstPartnerNotice'));
  const code='MV-00000000000000000001';let claimed=false,busy=false;
  const label=el('label',tr('テストコードを入れてね：','Enter this test code: '));label.htmlFor='mvDeveloperPilotCode';
  const example=el('strong',code);example.dataset.developerPilotExample='true';
  const form=el('form');const input=el('input');input.id='mvDeveloperPilotCode';input.type='text';input.maxLength=23;input.autocomplete='off';input.autocapitalize='characters';input.spellcheck=false;input.placeholder=code;input.style.width='100%';
  const submit=el('button',tr('テストで受け取る','Simulate receiving'),'mvFirstPartnerPrimary');submit.type='submit';submit.dataset.developerPilotClaim='true';
  const sample=el('button',tr('テストコードを入れる','Fill test code'),'mvFirstPartnerSecondary');sample.type='button';sample.addEventListener('click',()=>{if(authorizedDeveloperReplay(ticket,own())&&!claimed){input.value=code;input.focus();}});
  const status=el('p',tr('テスト報酬：0コイン','Test reward: 0 coins'),'mvFirstPartnerNotice');status.dataset.developerPilotStatus='true';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const finish=el('button',tr('スキップして終了','Skip and finish'),'mvFirstPartnerSecondary');finish.type='button';finish.dataset.developerPilotFinish='true';finish.addEventListener('click',dismiss);
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(busy||!authorizedDeveloperReplay(ticket,own()))return;busy=true;submit.disabled=true;
   try{
    if(!await authorize(ticket.owner,generation)||!authorizedDeveloperReplay(ticket,own())||!dialog.open){hide();dismiss();return;}
    if(claimed){status.textContent=tr('受け取り済み。テストの追加付与は0です。','Already received; zero additional test coins.');return;}
    if(input.value.trim().toUpperCase()!==code){status.textContent=tr('テストコードが違います。上のコードを使ってね。','Incorrect test code. Use the example above.');return;}
    claimed=true;status.textContent=tr('テスト成功！ 自分 +50 / 招待者 +50（仮の表示です。本物の残高は変わりません）','Test success! You +50 / Inviter +50 (simulated only; no real balance changed).');
    finish.textContent=tr('テストを終了','Finish test');
   }finally{busy=false;submit.disabled=false;}
  });
  form.append(label,example,input,sample,submit);panel.append(form,status,finish);dialog.showModal();input.focus({preventScroll:true});
 }
 button.addEventListener('click',()=>void open());
 pilotButton.addEventListener('click',()=>void open(true));
 dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
 dialog.addEventListener('close',()=>{
  if(!handoff){document.dispatchEvent(new Event('mushiverse:tutorial-audio-close'));resetReplay();}
 });
 document.addEventListener('mushiverse:battle-audio-close',()=>{
  if(activeTicket&&handoff){const pilot=nextPilot;nextPilot=null;closingReplay=true;setTimeout(()=>{if(pilot&&authorizedDeveloperReplay(pilot,own()))void showPilotReferral(pilot);else resetReplay();},0);}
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
