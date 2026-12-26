// Gated private online room candidate, no client-side outcomes or asset mutation.
(()=>{
'use strict';
const roomCode=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const owner=()=>window.user?.id??null;
const kids=()=>{try{return document.body.classList.contains('mv128Kids')||localStorage.getItem('mushiverse-display-mode-v1')==='kids'}catch{return true}};
const ja=()=>typeof globalPreferredLanguage!=='function'||globalPreferredLanguage()==='ja',t=(a,b)=>ja()?a:b;
const labels={rock:['グー','Rock'],scissors:['チョキ','Scissors'],paper:['パー','Paper']};
let dialog,body,note,nav,available=false,availableOwner=null,checkEpoch=0,epoch=0,actor=null,busy=false,bypass=false,poll=null,ticking=null;
let room=null,match=null,screen='menu',joinCode=null,specialTurn=-1,special=false,rendered='',clockAt=0,serverTime=0,networkFailed=false;
const node=(tag,text,id)=>{const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(id)e.id=id;return e};
function button(label,fn,id){const e=node('button',label,id);e.type='button';e.addEventListener('click',fn);return e}
const valid=(e,u)=>dialog?.open&&e===epoch&&actor===u&&owner()===u&&!kids();
function gate(on,u){available=!!on;availableOwner=available?u:null;document.dispatchEvent(new CustomEvent('mushiverse:online-room-availability',{detail:{available}}))}
async function transport(kind,input,u){
 if(!u||owner()!==u||kids())return null;
 let timer;
 try{
  const work=(async()=>{const db=window.db,{data,error}=await db.auth.getSession(),s=data?.session;
   if(error||s?.user?.id!==u||!s.access_token||owner()!==u||kids())return null;
   const r=kind==='lobby'?await db.rpc('battle_private_lobby_v2',input):await db.functions.invoke('online-private-duel',{body:input,headers:{Authorization:'Bearer '+s.access_token}});
   return owner()===u&&!kids()&&!r?.error?r?.data:null;
  })();
  return await Promise.race([work,new Promise(resolve=>timer=setTimeout(()=>resolve(null),6000))]);
 }catch{return null}finally{clearTimeout(timer)}
}
const lobby=(action,card=null,code=null,u=actor)=>transport('lobby',{p_action:action,p_card:card,p_code:code},u);
const combat=(payload)=>transport('combat',payload,actor);
async function check(){
 if(dialog?.open)return;
 const u=owner(),v=++checkEpoch;gate(false,u);
 const r=await lobby('capabilities',null,null,u);
 if(v===checkEpoch&&!dialog?.open&&owner()===u&&!kids()&&r?.ok===true&&r.available===true)gate(true,u);
}
function stop(){clearTimeout(poll);clearInterval(ticking);poll=ticking=null}
function close(){
 epoch++;stop();room=match=null;joinCode=null;actor=null;busy=false;special=false;specialTurn=-1;rendered='';networkFailed=false;screen='menu';body?.replaceChildren();if(note)note.textContent='';if(dialog?.open)dialog.close()
}
function syncClock(r){const x=Date.parse(r?.serverNow);if(Number.isFinite(x)){clockAt=performance.now();serverTime=x}}
function seconds(){
 const d=Date.parse(match?.reconnectDeadline??match?.deadline);
 return Number.isFinite(d)?Math.max(0,Math.ceil((d-serverTime-(performance.now()-clockAt))/1000)):null
}
function setBusy(on){busy=on;for(const e of body.querySelectorAll('button,input'))e.disabled=on;updateTimer()}
function updateTimer(){
 if(screen!=='match'||!match)return;
 const sec=seconds(),c=body.querySelector('#mvOnlineRoomClock');
 if(c)c.textContent=sec===null?'':(match.awaitingReconnect?t('復帰猶予 ','Reconnect '):t('残り ','Time '))+sec+t(' 秒','s');
 for(const b of body.querySelectorAll('[data-online-hand],#mvOnlineRoomSpecial'))b.disabled=busy||networkFailed||!!match.selected||!!match.awaitingReconnect||sec===null||sec<=0;
 const claim=body.querySelector('#mvOnlineRoomClaim');if(claim)claim.disabled=busy||networkFailed||sec===null||sec>0;
}
function schedule(){
 clearTimeout(poll);if(!dialog.open||document.hidden||networkFailed)return;
 if(screen==='waiting')poll=setTimeout(()=>void run(loadState),1200);
 else if(screen==='match'&&['playing','ready'].includes(match?.phase))poll=setTimeout(()=>void run(f=>loadMatch('heartbeat',f)),1200)
}
async function run(fn){
 if(busy||!valid(epoch,actor))return;
 const v=epoch,u=actor;clearTimeout(poll);setBusy(true);
 const fresh=()=>valid(v,u);
 try{await fn(fresh)}catch{if(fresh())fail(null)}
 finally{if(fresh()){setBusy(false);schedule()}}
}
function errorText(r){return ({CARD_NOT_OWNED:t('サーバーで確認できるカードを選んでね。','Choose a verified card.'),ALREADY_IN_BATTLE:t('すでに対戦中のため、新しい部屋には参加できません。','A match is already active.'),ROOM_UNAVAILABLE:t('合言葉を確認して、時間をおいてもう一度お試しください。','Check your code and try again later.'),SERVICE_BUSY:t('ただいま混み合っています。時間をおいてね。','The service is busy. Try again later.'),ended:t('対戦は終了しました。','The match ended.')})[r?.reason]??t('合言葉バトルに接続できません。','Unable to connect to the room battle.')}
function fail(r){
 networkFailed=true;stop();rendered='';note.textContent=errorText(r);body.replaceChildren(button(t('再確認','Retry'),()=>void run(match?.id?f=>loadMatch('status',f):loadState),'mvOnlineRoomRetry'));
 body.append(button(t('もどる','Back'),renderMenu,'mvOnlineRoomBack'))
}
function clearBody(next){
 stop();screen=next;networkFailed=false;rendered='';note.textContent='';body.replaceChildren()
}
function renderMenu(){
 clearBody('menu');room=match=null;joinCode=null;special=false;specialTurn=-1;
 body.append(node('h3',t('バトルをえらぼう','Choose a battle')),
 button(t('CPUバトル','CPU battle'),()=>{close();bypass=true;try{nav.click()}finally{bypass=false}},'mvOnlineRoomCPU'),
 button(t('合言葉バトル','Room-code battle'),()=>void run(loadState),'mvOnlineRoomEnter'),
 node('p',t('ランクバトルは準備中です。','Ranked battles are in development.')))
}
function renderEntry(){
 clearBody('entry');room=match=null;joinCode=null;
 body.append(node('h3',t('合言葉バトル','Room-code battle')),
 node('p',t('1枚・1対1・10秒じゃんけん。参加費・報酬・レート変動なし。','One card, 1v1, 10-second choices. No entry fee, rewards or rating change.')),
 button(t('部屋を作る','Create room'),()=>void run(f=>loadCards('create',f)),'mvOnlineRoomCreate'),
 button(t('部屋に入る','Join room'),renderCode,'mvOnlineRoomJoin'),
 button(t('もどる','Back'),renderMenu))
}
function renderCode(){
 clearBody('code');
 const input=node('input',null,'mvOnlineRoomCodeInput');input.type='text';input.maxLength=6;
 input.autocomplete='off';input.autocapitalize='characters';input.spellcheck=false;input.setAttribute('aria-label',t('6文字の合言葉','Six-character room code'));
 const next=button(t('カードを選ぶ','Choose a card'),()=>{const val=input.value.trim().toUpperCase();if(!roomCode.test(val)){note.textContent=t('合言葉は英数字6文字です。','Enter the six-character room code.');return}joinCode=val;void run(f=>loadCards('join',f))},'mvOnlineRoomCodeNext');
 body.append(node('h3',t('合言葉を入力','Enter the room code')),input,next,button(t('もどる','Back'),renderEntry))
}
function art(parent,name,rarity){
 try{const a=window.mushiverseCardArt?.(name,rarity,true);if(a instanceof HTMLElement)parent.append(a)}catch{}
}
async function loadCards(mode,fresh){
 const r=await lobby('cards');if(!fresh())return;
 if(r?.ok!==true||!Array.isArray(r.cards))return fail(r);
 clearBody('cards');const selectedCode=joinCode;
 body.append(node('h3',t('戦うカードを1枚選ぶ','Choose one server-verified card')));
 const list=node('div',null,'mvOnlineRoomRoster');
 for(const p of r.cards){
  if(!Number.isSafeInteger(p.card_id)||p.card_id<1||p.card_id>100||!['N','R','SR','SSR'].includes(p.rarity)||!Number.isSafeInteger(p.copies)||p.copies<1||p.copies>100)continue;
  const c=window.mushiverseClassicCard?.('mv-classic-'+String(p.card_id).padStart(3,'0'));if(!c?.name)continue;
  const b=button('',()=>void run(async f=>{
   const out=await lobby(mode,p.card_id,mode==='join'?selectedCode:null);if(!f())return;
   if(out?.ok!==true)return fail(out);
   await consumeRoom(out,f);
  }));b.dataset.onlineCard=String(p.card_id);
  art(b,c.name,p.rarity);b.append(node('span',c.name+' · '+p.rarity+' · ×'+p.copies));list.append(b)
 }
 if(!list.children.length)body.append(node('p',t('サーバー確認済みカードがありません。端末保存のみのカードとLRは現在使えません。','No verified cards. Local-only and LR cards are unavailable.')));
 body.append(list,button(t('もどる','Back'),mode==='join'?renderCode:renderEntry))
}
async function loadState(fresh){
 const r=await lobby('state');if(!fresh())return;
 if(r?.ok!==true)return fail(r);
 await consumeRoom(r,fresh)
}
async function consumeRoom(r,fresh){
 syncClock(r);
 if(r.room===null){return renderEntry()}
 if(!r.room||typeof r.room.id!=='string'||!uuid.test(r.room.id)||r.room.mode!=='private')return fail(null);
 room=r.room;
 if(room.status==='waiting'&&roomCode.test(room.code)){
  const previous=rendered;const sig=JSON.stringify(room);
  if(screen!=='waiting'||sig!==previous){
   clearBody('waiting');rendered=sig;
   body.append(node('h3',t('相手を待っています','Waiting for your opponent')),node('strong',room.code,'mvOnlineRoomCode'),
   node('p',t('この6文字を相手に伝えてね。部屋は15分で期限切れになります。','Tell your opponent this six-character code. The room expires in 15 minutes.')),
   button(t('部屋を取り消す','Cancel room'),()=>void run(cancel),'mvOnlineRoomCancel'))
  }
  return
 }
 if(['ready','playing'].includes(room.status))return loadMatch('status',fresh);
 if(room.status==='cancelled')return renderEntry();
 return fail(null)
}
async function cancel(fresh){const r=await lobby('cancel');if(!fresh())return;if(r?.ok===true)renderEntry();else fail(r)}
function fighter(card,title){
 const e=node('section');e.className='mvOnlineRoomFighter';e.append(node('h3',title));
 if(!card||typeof card.id!=='string'||!['N','R','SR','SSR'].includes(card.rarity))return e;
 e.append(node('strong',card.id+' · '+card.rarity));
 const bar=node('progress');bar.max=Math.max(1,Number(card.maxHp)||1);bar.value=Math.max(0,Number(card.hp)||0);
 bar.setAttribute('aria-label',title+' HP');e.append(bar,node('b','HP '+bar.value+' / '+bar.max));
 art(e,card.id,card.rarity);e.append(node('p',t('必殺技 ','Special ')+Math.max(0,Number(card.gauge)||0)+'%'));return e
}
function renderMatch(){
 const m=match,sig=JSON.stringify(m);
 if(screen==='match'&&rendered===sig){note.textContent='';updateTimer();if(m.phase==='playing'&&!ticking)ticking=setInterval(updateTimer,125);return;}
 clearBody('match');rendered=sig;
 if(specialTurn!==m.turn){specialTurn=m.turn;special=false}
 if(m.phase==='expired'||m.phase==='cancelled'){
  body.append(node('h2',t('無効試合（勝敗なし）','No contest'),'mvOnlineRoomEnd'),button(t('もどる','Back'),renderEntry));return
 }
 if(m.phase!=='playing'&&m.phase!=='finished'){body.append(node('p',t('対戦を準備中です。','Preparing the battle.')));return}
 const stage=node('div',null,'mvOnlineRoomStage');stage.append(fighter(m.own,t('あなた','You')),fighter(m.opponent,t('あいて','Opponent')));body.append(stage);
 if(m.lastRound){const rr=m.lastRound,a=m.seat==='a',own=a?rr.playerHand:rr.cpuHand,foe=a?rr.cpuHand:rr.playerHand;
  const result=node('div',t('ターン ','Turn ')+rr.turn+' · '+(labels[own]?.[ja()?0:1]??'')+' × '+(labels[foe]?.[ja()?0:1]??'')+' · '+t('ダメージ ','Damage ')+rr.damage,'mvOnlineRoomResult');
  result.setAttribute('role','status');body.append(result)
 }
 if(m.phase==='finished'){
  const won=m.winner==='you';
  body.append(node('h2',m.finishReason==='disconnect'?(won?t('不戦勝','Disconnect win'):t('不戦敗','Disconnect loss')):(won?t('KO！ 勝利','KO! Victory'):t('KO！ 敗北','KO! Defeat')),'mvOnlineRoomEnd'),
   button(t('もどる','Back'),renderEntry));return
 }
 body.append(node('strong','', 'mvOnlineRoomClock'));
 if(m.awaitingReconnect){
  body.append(node('p',m.awaitingReconnect==='opponent'?t('あいての復帰を待っています。','Waiting for opponent to reconnect.'):t('再接続してください。','Reconnect to continue.'),'mvOnlineRoomReconnect'));
  if(m.awaitingReconnect==='opponent')body.append(button(t('不戦勝を確定','Claim disconnect win'),()=>void run(f=>loadMatch('claim_disconnect',f)),'mvOnlineRoomClaim'));
  else body.append(button(t('再接続','Reconnect'),()=>void run(f=>loadMatch('status',f))));
 }else{
  body.append(node('p',m.selected?t('あなたの手は確定済み','Your choice is locked'):t('手を選んでね','Choose your hand'),'mvOnlineRoomLock'),
   node('p',m.opponentSelected?t('あいて：選択済み（非公開）','Opponent locked (hidden)'):t('あいて：選択中','Opponent choosing'),'mvOnlineRoomOpponent'));
  const sp=button(t('必殺技を選ぶ','Select special'),()=>{special=!special;sp.setAttribute('aria-pressed',String(special))},'mvOnlineRoomSpecial');
  sp.setAttribute('aria-pressed',String(special));sp.hidden=(m.own?.gauge??0)<100;body.append(sp);
  const controls=node('div',null,'mvOnlineRoomHands');
  for(const [key,name] of Object.entries(labels)){const b=button(name[ja()?0:1],()=>{if(match?.turn!==m.turn||match.selected||match.awaitingReconnect||seconds()<=0)return;void run(f=>loadMatch('hand',f,{turn:m.turn,hand:key,special}))});b.dataset.onlineHand=key;controls.append(b)}body.append(controls)
 }
 body.append(button(t('対戦をやめる（無効試合）','Cancel (no contest)'),()=>void run(cancel),'mvOnlineRoomCancel'));
 updateTimer();ticking=setInterval(updateTimer,125)
}
async function loadMatch(action,fresh,extra={}){
 const mid=match?.id??room?.id;
 if(!mid||!uuid.test(mid))return fail(null);
 const r=await combat({action,match:mid,...extra});if(!fresh())return;
 if(r?.ok!==true||!r.match||r.match.id!==mid||r.match.mode!=='private'||!['a','b'].includes(r.match.seat)||!['ready','playing','finished','expired','cancelled'].includes(r.match.phase))return fail(r);
 if(!Number.isFinite(Date.parse(r.serverNow)))return fail(null);
 syncClock(r);match=r.match;networkFailed=false;renderMatch()
}
function mount(){
 if(dialog)return;nav=document.getElementById('mvBattleNav');if(!nav)return;
 dialog=node('dialog',null,'mvOnlineRoomDialog');dialog.setAttribute('aria-labelledby','mvOnlineRoomTitle');
 note=node('p','', 'mvOnlineRoomStatus');note.setAttribute('role','status');body=node('div',null,'mvOnlineRoomBody');
 dialog.append(node('h2',t('バトル','Battle'),'mvOnlineRoomTitle'),button(t('閉じる','Close'),()=>{close();void check()},'mvOnlineRoomClose'),note,body);
 document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close();void check()});
 document.addEventListener('click',e=>{
  if(bypass||!available||availableOwner!==owner()||!owner()||kids()||!(e.target instanceof Element)||!e.target.closest('#mvBattleNav'))return;
  e.preventDefault();e.stopImmediatePropagation();if(dialog.open)return;
  epoch++;actor=owner();dialog.showModal();renderMenu()
 },true);
 document.addEventListener('mushiverse:profile-account',()=>{close();void check()});
 document.addEventListener('mushiverse:home-opened',()=>void check());
 window.addEventListener('online',()=>{if(dialog.open&&match)void run(f=>loadMatch('status',f));else if(dialog.open&&room)void run(loadState);else void check()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();return}if(dialog.open&&match)void run(f=>loadMatch('status',f));else if(dialog.open&&room)void run(loadState);else void check()});
 let prior=kids();new MutationObserver(()=>{const next=kids();if(prior===next)return;prior=next;close();void check()}).observe(document.body,{attributes:true,attributeFilter:['class']});
 void check()
}
document.addEventListener('DOMContentLoaded',mount,{once:true});if(document.readyState!=='loading')mount()
})();