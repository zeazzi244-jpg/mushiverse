// Gated private online room candidate, no client-side outcomes or asset mutation.
(()=>{
'use strict';
const roomCode=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const owner=()=>window.user?.id??null;
const kids=()=>{try{return document.body.classList.contains('mv128Kids')||localStorage.getItem('mushiverse-display-mode-v1')==='kids'}catch{return true}};
const ja=()=>typeof globalPreferredLanguage!=='function'||globalPreferredLanguage()==='ja',t=(a,b)=>ja()?a:b;
const labels={rock:['グー','Rock'],scissors:['チョキ','Scissors'],paper:['パー','Paper']};
let dialog,body,note,nav,available=false,privateAvailable=false,rankAvailable=false,availableOwner=null,checkEpoch=0,epoch=0,actor=null,busy=false,quietPolling=false,pendingAction=null,bypass=false,poll=null,ticking=null;
let publicAvailable=false,customAvailable=false,localPhrase=null,customMode=null,pilotOwner=null;
let room=null,rankState=null,match=null,battleMode=null,screen='menu',joinCode=null,specialTurn=-1,special=false,rendered='',clockAt=0,serverTime=0,networkFailed=false;
const node=(tag,text,id)=>{const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(id)e.id=id;return e};
function copyRoomKey(label,value){
 const control=button(label,async()=>{
  try{
   await navigator.clipboard.writeText(value);
   if(control.isConnected)note.textContent=t('コピーしました。友達に送ってね。','Copied. Send it to your friend.');
  }catch{
   if(control.isConnected)note.textContent=t('上の合言葉を長押ししてコピーしてください。','Touch and hold the code above to copy it.');
  }
 },'mvOnlineRoomCopy');
 return control;
}
function button(label,fn,id){const e=node('button',label,id);e.type='button';e.addEventListener('click',fn);return e}
const valid=(e,u)=>dialog?.open&&e===epoch&&actor===u&&owner()===u&&!kids();
function gate(priv,rank,u,custom=false){customAvailable=!!priv&&custom===true;privateAvailable=!!priv;rankAvailable=!!rank;available=privateAvailable||rankAvailable;availableOwner=available?u:null;document.dispatchEvent(new CustomEvent('mushiverse:online-room-availability',{detail:{available,privateAvailable,rankAvailable}}))}
async function transport(kind,input,u){
 if(!u||owner()!==u||kids())return null;
 let timer;
 try{
  const work=(async()=>{const db=window.db,{data,error}=await db.auth.getSession(),s=data?.session;
   if(error||s?.user?.id!==u||!s.access_token||owner()!==u||kids())return null;
   const names={pilotLobby:'online_pilot_lobby_v1',lobby:'battle_private_lobby_v2',rankLobby:'ranked_lobby_v2',rankRead:'ranked_read_v2',rankVisibility:'ranked_visibility_v2',rankRematch:'ranked_rematch_v2',friendRematch:'request_friend_rematch'};
   let r;
   if(names[kind]){
    const request=db.rpc(names[kind],input);
    if(typeof request?.setHeader!=='function'||owner()!==u)return null;
    r=await request.setHeader('Authorization','Bearer '+s.access_token);
   }else r=await db.functions.invoke(kind==='pilotCombat'?'online-private-pilot':kind==='rankCombat'?'online-ranked-duel':'online-private-duel',{body:input,headers:{Authorization:'Bearer '+s.access_token}});
   return owner()===u&&!kids()&&!r?.error?r?.data:null;
  })();
  return await Promise.race([work,new Promise(resolve=>timer=setTimeout(()=>resolve(null),6000))]);
 }catch{return null}finally{clearTimeout(timer)}
}
const lobby=(action,card=null,code=null,u=actor)=>transport(pilotOwner===u&&u?'pilotLobby':'lobby',{p_action:action,p_card:card,p_code:code},u);
const rankLobby=(action,card=null,u=actor)=>transport('rankLobby',{p_action:action,p_card:card},u);
const rankRead=scope=>transport('rankRead',{p_scope:scope,p_limit:30},actor);
const rankVisibility=(action,w=null,d=null)=>transport('rankVisibility',{p_action:action,p_share_world:w,p_share_domestic:d},actor);
const rankRematch=mid=>transport('rankRematch',{p_previous:mid},actor);
const friendRematch=mid=>transport('friendRematch',{p_previous:mid},actor);
const combat=(payload)=>transport(battleMode==='ranked'?'rankCombat':pilotOwner===actor?'pilotCombat':'combat',payload,actor);
async function check(){
 if(dialog?.open)return;
 const u=owner(),v=++checkEpoch;gate(false,false,u);pilotOwner=null;publicAvailable=false;
 const p=await transport('pilotLobby',{p_action:'capabilities',p_card:null,p_code:null},u);
 if(v!==checkEpoch||dialog?.open||owner()!==u||kids())return;
 if(p?.pilot===true){publicAvailable=p.publicRooms===true;pilotOwner=u;gate(p?.ok===true&&p.available===true,false,u,p.customPassphrase);return}
 const [r,k]=await Promise.all([lobby('capabilities',null,null,u),rankLobby('capabilities',null,u)]);
 if(v===checkEpoch&&!dialog?.open&&owner()===u&&!kids())gate(r?.ok===true&&r.available===true,k?.ok===true&&k.available===true,u,r?.customPassphrase);
}
function stop(){clearTimeout(poll);clearInterval(ticking);poll=ticking=null}
function close(){
 window.mushiverseKuromuVoice?.stop('online');
 epoch++;stop();room=rankState=match=null;battleMode=null;joinCode=null;localPhrase=null;customMode=null;actor=null;busy=false;quietPolling=false;pendingAction=null;special=false;specialTurn=-1;rendered='';networkFailed=false;screen='menu';body?.replaceChildren();if(note)note.textContent='';if(dialog?.open)dialog.close()
}
function syncClock(r){const x=Date.parse(r?.serverNow);if(Number.isFinite(x)){clockAt=performance.now();serverTime=x}}
function resultPauseSeconds(){
 const start=Date.parse(match?.roundStartsAt);
 if(match?.phase!=='playing'||match.awaitingReconnect||!Number.isFinite(start))return 0;
 return Math.max(0,Math.ceil((start-serverTime-(performance.now()-clockAt))/1000));
}
function seconds(){
 const d=Date.parse(match?.reconnectDeadline??match?.deadline);
 return Number.isFinite(d)?Math.max(0,Math.ceil((d-serverTime-(performance.now()-clockAt))/1000)):null
}
function setBusy(on,quiet=false){busy=on;quietPolling=on&&quiet;for(const e of body.querySelectorAll('button,input'))e.disabled=(on&&!quiet)||e.dataset.unavailable==='true';updateTimer()}
// The server owns the gauge/round result. Arming is only a local preference
// for this attempt; selecting a hand sends that preference, never a damage claim.
function specialGauge(m){return Number.isFinite(m?.own?.gauge)?Math.max(0,Math.min(100,m.own.gauge)):0}
function canArmSpecial(m){
 return m?.phase==='playing'&&specialGauge(m)>=100&&!m.selected&&!m.awaitingReconnect&&!networkFailed&&resultPauseSeconds()===0&&seconds()>0&&(!busy||quietPolling);
}
function syncSpecialControl(){
 const sp=body.querySelector('#mvOnlineRoomSpecial');if(!sp||!match)return;
 const gauge=specialGauge(match),ready=gauge>=100;
 if(!ready)special=false;
 sp.disabled=!canArmSpecial(match);
 sp.dataset.ready=String(ready);sp.setAttribute('aria-pressed',String(special));
 const label=special?t('必殺技 選択中！','Special armed!'):ready?t('必殺技 OK！','Special ready!'):t('必殺技 チャージ中 ','Special charging ')+gauge+'%';
 if(sp.textContent!==label)sp.textContent=label;
}
function updateTimer(){
 if(screen!=='match'||!match)return;
 if(match.phase==='ready'&&match.readyCheck){
  const c=body.querySelector('#mvOnlineReadyCountdown'),d=Date.parse(match.readyCheck.startsAt);
  if(c&&Number.isFinite(d)){const left=Math.max(0,Math.ceil((d-(serverTime+performance.now()-clockAt))/1000));const label=left?String(left):'BATTLE!';if(c.textContent!==label)c.textContent=label;}
  return
 }
 const sec=seconds(),pause=resultPauseSeconds(),c=body.querySelector('#mvOnlineRoomClock');
 if(c){c.dataset.resultPause=String(pause>0);c.textContent=pause?t('次のターンまで ','Next round in ')+pause+t(' 秒','s'):sec===null?'':(match.awaitingReconnect?t('復帰猶予 ','Reconnect '):t('残り ','Time '))+sec+t(' 秒','s');}
 for(const b of body.querySelectorAll('[data-online-hand]'))b.disabled=(busy&&!quietPolling)||networkFailed||!!match.selected||!!match.awaitingReconnect||pause>0||sec===null||sec<=0;
 syncSpecialControl();
 const claim=body.querySelector('#mvOnlineRoomClaim');if(claim)claim.disabled=(busy&&!quietPolling)||networkFailed||sec===null||sec>0;
}
let recoveryAttempts=0;
function schedule(){
 clearTimeout(poll);if(!dialog.open||document.hidden)return;
 if(networkFailed){
  if(screen==='match'&&match?.id&&recoveryAttempts>0&&recoveryAttempts<=3){
   poll=setTimeout(()=>void run(f=>loadMatch('status',f),true),1000*2**(recoveryAttempts-1));
  }
  return;
 }
 if(screen==='waiting')poll=setTimeout(()=>void run(loadState,true),1200);
 else if(screen==='rankqueue')poll=setTimeout(()=>void run(loadRankState,true),1800);
 else if(screen==='match'&&['playing','ready'].includes(match?.phase))poll=setTimeout(()=>void run(f=>loadMatch('heartbeat',f),true),match.phase==='ready'&&match.readyCheck?.selfReady?500:1200)
}
async function run(fn,quiet=false){
 if(!valid(epoch,actor))return;
 // A real user tap must not disappear during a read-only heartbeat.
 if(busy){if(quietPolling&&!quiet&&!pendingAction)pendingAction=fn;return}
 const v=epoch,u=actor;clearTimeout(poll);setBusy(true,quiet);
 const fresh=()=>valid(v,u);
 try{await fn(fresh)}catch{if(fresh())fail(null)}
 finally{if(fresh()){setBusy(false);const next=pendingAction;pendingAction=null;if(next&&!networkFailed)void run(next);else schedule()}}
}
function errorText(r){return ({CARD_NOT_OWNED:t('サーバーで確認できるカードを選んでね。','Choose a verified card.'),ALREADY_IN_BATTLE:t('すでに対戦中のため、新しい部屋には参加できません。','A match is already active.'),ROOM_UNAVAILABLE:t('合言葉を確認して、時間をおいてもう一度お試しください。','Check your code and try again later.'),SERVICE_BUSY:t('ただいま混み合っています。時間をおいてね。','The service is busy. Try again later.'),COUNTRY_UNAVAILABLE:t('確認済みの国情報がないため国内ランキングは利用できません。','Domestic ranking requires a verified country.'),MATCH_ALREADY_STARTED:t('試合が始まっています。対戦へ戻ってください。','The match has already started. Return to it.'),ended:t('対戦は終了しました。','The match ended.')})[r?.reason]??t('合言葉バトルに接続できません。','Unable to connect to the room battle.')}
function fail(r){
 if(r||screen!=='match')recoveryAttempts=0;
 window.mushiverseKuromuVoice?.stop('online');
 networkFailed=true;stop();rendered='';note.textContent=errorText(r);body.replaceChildren(button(t('再確認','Retry'),()=>void run(match?.id?f=>loadMatch('status',f):battleMode==='ranked'?loadRankState:loadState),'mvOnlineRoomRetry'));
 body.append(button(t('もどる','Back'),renderMenu,'mvOnlineRoomBack'))
}
function clearBody(next){
 recoveryAttempts=0;
 if(next!=='match')window.mushiverseKuromuVoice?.stop('online');
 stop();screen=next;networkFailed=false;rendered='';note.textContent='';body.replaceChildren()
}
function renderMenu(){
 clearBody('menu');room=rankState=match=null;battleMode=null;joinCode=null;localPhrase=null;customMode=null;special=false;specialTurn=-1;
 body.append(node('h3',t('バトルをえらぼう','Choose a battle')),
 button(t('CPUバトル','CPU battle'),()=>{close();bypass=true;try{nav.click()}finally{bypass=false}},'mvOnlineRoomCPU'));
 if(privateAvailable)body.append(button(t('合言葉バトル','Room-code battle'),()=>{battleMode='private';void run(loadState)},'mvOnlineRoomEnter'));
 else body.append(node('p',t('合言葉バトルは準備中です。','Room-code battles are in development.')));
 if(rankAvailable)body.append(button(t('ランクバトル','Ranked battle'),()=>{battleMode='ranked';void run(loadRankState)},'mvOnlineRoomRanked'));
 else body.append(node('p',t('ランクバトルは準備中です。','Ranked battles are in development.')))
}
function renderEntry(){
 clearBody('entry');room=match=null;battleMode='private';joinCode=null;localPhrase=null;customMode=null;
 body.append(node('h3',t('合言葉バトル','Room-code battle')),
 node('p',pilotOwner===actor?t('1枚・1対1じゃんけん。参加費・報酬・レート変動なし。','One card, 1v1. No entry fee, rewards or rating change.'):t('1枚・1対1・10秒じゃんけん。参加費・報酬・レート変動なし。','One card, 1v1, 10-second choices. No entry fee, rewards or rating change.')),
 ...(pilotOwner===actor?[node('p',t('本人・許可済みテスター限定。サーバー確認済みの100種のカードのみ使えます。ほかのカードは失われません。','Owner and approved testers only. Server-proven cards from 100 classic species only; other cards are unchanged.'))]:[]),
 button(t('部屋を作る','Create room'),()=>void run(f=>loadCards('create',f)),'mvOnlineRoomCreate'),
 button(t('部屋に入る','Join room'),renderCode,'mvOnlineRoomJoin'),
 button(t('もどる','Back'),renderMenu));
 if(publicAvailable&&pilotOwner===actor){
  body.insertBefore(button(t('公開ルームを作る','Create public room'),()=>void run(f=>loadCards('public-create',f)),'mvPublicCreate'),body.lastChild);
  body.insertBefore(button(t('公開ルーム一覧','Browse public rooms'),()=>void run(showPublicRooms),'mvPublicBrowse'),body.lastChild);
 }
 if(customAvailable){
  body.insertBefore(button(t('合言葉を決めて部屋を作る','Create with your passphrase'),()=>renderPassphrase('create'),'mvOnlineRoomCreatePassphrase'),body.lastChild);
  body.insertBefore(button(t('自由な合言葉で部屋に入る','Join using a custom passphrase'),()=>renderPassphrase('join'),'mvOnlineRoomJoinPassphrase'),body.lastChild);
 }
}
async function showPublicRooms(fresh){
 const result=await lobby('public-list');if(!fresh())return;
 if(result?.ok!==true||!Array.isArray(result.rooms))return fail(result);
 clearBody('directory');
 body.append(node('h3',t('公開ルーム一覧','Public rooms')));
 const ids=result.rooms.filter(id=>typeof id==='string'&&uuid.test(id));
 if(!ids.length)body.append(node('p',t('募集中の部屋はありません。','No rooms are waiting.')));
 for(const id of ids)body.append(button(t('参加する','Join')+' · '+id.slice(0,8),()=>{
  joinCode=id;void run(f=>loadCards('public-join',f));
 }));
 body.append(button(t('更新','Refresh'),()=>void run(showPublicRooms)),button(t('もどる','Back'),renderEntry));
}
function renderCode(){
 clearBody('code');
 const input=node('input',null,'mvOnlineRoomCodeInput');input.type='text';input.maxLength=6;
 input.autocomplete='off';input.autocapitalize='characters';input.spellcheck=false;input.setAttribute('aria-label',t('6文字の合言葉','Six-character room code'));
 const next=button(t('カードを選ぶ','Choose a card'),()=>{const val=input.value.trim().toUpperCase();if(!roomCode.test(val)){note.textContent=t('合言葉は英数字6文字です。','Enter the six-character room code.');return}joinCode=val;void run(f=>loadCards('join',f))},'mvOnlineRoomCodeNext');
 body.append(node('h3',t('合言葉を入力','Enter the room code')),input,next,button(t('もどる','Back'),renderEntry))
}
// NFC + trim, case preserved. A SHA-256 token is passed over the bound
// authenticated RPC; the human phrase stays in this dialog's memory only.
function normalizedPassphrase(raw){
 const value=raw.normalize('NFC').trim();
 return [...value].length>=1&&[...value].length<=64&&!/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/u.test(value)?value:null;
}
async function passphraseToken(value){
 if(!window.crypto?.subtle||typeof TextEncoder==='undefined')throw Error('secure digest unavailable');
 const hash=await window.crypto.subtle.digest('SHA-256',new TextEncoder().encode('mushiverse-private-room-v3:'+value));
 return 'v3:'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
function renderPassphrase(mode){
 clearBody('passphrase');joinCode=null;localPhrase=null;customMode=mode;
 const input=node('input',null,'mvOnlineRoomPassphraseInput');input.type='text';input.maxLength=128;
 input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;input.setAttribute('aria-label',t('自由な合言葉','Custom passphrase'));
 const next=button(t('カードを選ぶ','Choose a card'),()=>void run(async f=>{
  const phrase=normalizedPassphrase(input.value);
  if(phrase===null){note.textContent=t('1〜64文字で入力してください。制御文字は使えません。','Enter 1–64 characters without control characters.');return}
  let token;try{token=await passphraseToken(phrase)}catch{if(f())note.textContent=t('安全な合言葉を使えません。','Secure passphrases are unavailable.');return}
  if(!f())return;
  joinCode=token;localPhrase=mode==='create'?phrase:null;input.value='';
  await loadCards(mode,f);
 }),'mvOnlineRoomPassphraseNext');
 body.append(node('h3',mode==='create'?t('合言葉を決める','Choose a passphrase'):t('合言葉を入力','Enter a passphrase')),
 node('p',t('日本語や絵文字も使えます。1〜64文字。大文字・小文字は区別されます。他のパスワードは使わず、長めにしましょう。','Japanese and emoji are allowed, 1–64 characters, case-sensitive. Use a longer unique phrase, not another password.')),
 input,next,button(t('もどる','Back'),renderEntry));
}
const cardDisplayRarity=card=>window.mushiverseCardDisplayRarity?.(card)??card?.rarity??'N';
function art(parent,name,rarity){
 try{const a=window.mushiverseCardArt?.(name,rarity,true);if(a instanceof HTMLElement)parent.append(a)}catch{}
}
async function loadCards(mode,fresh){
 const r=await (mode==='ranked'?rankLobby('cards'):lobby('cards'));if(!fresh())return;
 if(r?.ok!==true||!Array.isArray(r.cards))return fail(r);
 clearBody('cards');const selectedCode=joinCode;
 body.append(node('h3',t('戦うカードを1枚選ぶ','Choose one server-verified card')));
 let useAlba=false;
 if(r.albaAssistEligible===true){
  const assist=button('',()=>{useAlba=!useAlba;renderAssist()},'mvOnlineAlbaAssist');
  function renderAssist(){assist.setAttribute('aria-pressed',String(useAlba));assist.textContent=useAlba?t('アルバセラフ 助っ人：使う（攻撃×2・防御×3）','Alba Seraph assist: ON (ATK ×2 · DEF ×3)'):t('アルバセラフ 助っ人：使わない','Alba Seraph assist: OFF')}
  renderAssist();body.append(assist);
 }
 const list=node('div',null,'mvOnlineRoomRoster');
 for(const p of r.cards){
  if(!Number.isSafeInteger(p.card_id)||p.card_id<1||p.card_id>100||!['N','R','SR','SSR'].includes(p.rarity)||!Number.isSafeInteger(p.copies)||p.copies<1||p.copies>100)continue;
  const c=window.mushiverseClassicCard?.('mv-classic-'+String(p.card_id).padStart(3,'0'));if(!c?.name)continue;
  const b=button('',()=>void run(async f=>{
   const selectedId=useAlba?-p.card_id:p.card_id;
   const out=await (mode==='ranked'?rankLobby('enqueue',selectedId):lobby(mode,selectedId,mode==='public-join'||mode==='join'||(mode==='create'&&customMode==='create')?selectedCode:null));if(!f())return;
   if(out?.ok!==true){joinCode=null;localPhrase=null;customMode=null;return fail(out)}
   joinCode=null;
   if(mode==='ranked')await consumeRank(out,f);else await consumeRoom(out,f);
  }));b.dataset.onlineCard=String(p.card_id);
  art(b,c.name,cardDisplayRarity(c));b.append(node('span',c.name+' · '+cardDisplayRarity(c)+' · ×'+p.copies));list.append(b)
 }
 if(!list.children.length)body.append(node('p',t('サーバー確認済みカードがありません。端末保存のみのカードとLRは現在使えません。','No verified cards. Local-only and LR cards are unavailable.')));
 body.append(list,button(t('もどる','Back'),mode==='ranked'?renderRankEntry:customMode?()=>renderPassphrase(customMode):mode==='join'?renderCode:renderEntry))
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
 if(room.status==='waiting'&&room.friendInvite===true){
  const sig=JSON.stringify(room);
  if(screen!=='waiting'||rendered!==sig){
   clearBody('waiting');rendered=sig;
   body.append(node('h3',t('フレンドの承認待ち','Waiting for friend approval')),
    node('p',t('招待は60秒で期限切れになります。','The invitation expires in 60 seconds.')),
    button(t('招待を取り消す','Cancel invitation'),()=>void run(cancel),'mvOnlineRoomCancel'));
  }
  return;
 }
 if(room.status==='waiting'&&room.customPassphrase===true){
  const sig=JSON.stringify(room);
  if(screen!=='waiting'||rendered!==sig){
   clearBody('waiting');rendered=sig;
   body.append(node('h3',t('相手を待っています','Waiting for your opponent')),
     node('p',localPhrase?t('相手にこの合言葉を伝えてね。','Tell your opponent this passphrase.'):t('合言葉は保存していません。作成時に決めた言葉を相手に伝えてね。','The passphrase is not stored; tell your opponent the phrase you chose.')));
   if(localPhrase){
    // The app-wide icon converter replaces emoji in decorative labels.
    // Preserve the exact user-entered phrase (including distinct emoji).
    const phrase=node('strong',localPhrase,'mvOnlineRoomPassphrase');
    phrase.dataset.userContent='true';
    body.append(phrase,copyRoomKey(t('合言葉をコピー','Copy passphrase'),localPhrase));
   }
   body.append(node('p',t('部屋は15分で期限切れになります。','The room expires in 15 minutes.')),
     button(t('部屋を取り消す','Cancel room'),()=>void run(cancel),'mvOnlineRoomCancel'));
  }
  return;
 }
 if(room.status==='waiting'&&roomCode.test(room.code)){
  const previous=rendered;const sig=JSON.stringify(room);
  if(screen!=='waiting'||sig!==previous){
   clearBody('waiting');rendered=sig;
   body.append(node('h3',t('相手を待っています','Waiting for your opponent')),node('strong',room.code,'mvOnlineRoomCode'),copyRoomKey(t('合言葉をコピー','Copy room code'),room.code),
   node('p',t('この6文字を相手に伝えてね。部屋は15分で期限切れになります。','Tell your opponent this six-character code. The room expires in 15 minutes.')),
   button(t('部屋を取り消す','Cancel room'),()=>void run(cancel),'mvOnlineRoomCancel'))
  }
  return
 }
 if(['ready','playing'].includes(room.status)){localPhrase=null;customMode=null;joinCode=null;return loadMatch('status',fresh);}
 if(room.status==='cancelled')return renderEntry();
 return fail(null)
}
async function cancel(fresh){const r=await lobby('cancel');if(!fresh())return;if(r?.ok===true)renderEntry();else fail(r)}
function fighter(card,title){
 const e=node('section');e.className='mvOnlineRoomFighter';e.append(node('h3',title));
 if(!card||typeof card.id!=='string'||!['N','R','SR','SSR'].includes(card.rarity))return e;
 e.append(node('strong',card.id+' · '+cardDisplayRarity(card)));
 if(card.albaAssist===true){const assist=node('p',t('アルバセラフ 助っ人','Alba Seraph assist'));assist.className='mvOnlineAlbaBadge';e.append(assist)}
 const identity=window.mushiverseBattleHudIdentity?.(card,ja()?'ja':'en',false);if(identity){
  const preferred=identity.querySelector?.('[data-battle-preferred-hand]');
  const hand=preferred?.dataset.battlePreferredHand;
  if(preferred&&Object.hasOwn(labels,hand))preferred.replaceChildren(node('span',t('得意な手：','Preferred: ')),handGlyph(hand),node('span',labels[hand][ja()?0:1]));
  e.append(identity);
 }
 const bar=node('progress');bar.max=Math.max(1,Number(card.maxHp)||1);bar.value=Math.max(0,Number(card.hp)||0);
 bar.setAttribute('aria-label',title+' HP');const track=node('div');track.className='mvOnlineHpTrack';
 const ratio=bar.value/bar.max;
 track.dataset.health=ratio<=.25?'low':ratio<=.5?'mid':'high';
 track.append(bar);e.append(track,node('b','HP '+bar.value+' / '+bar.max));
 art(e,card.id,cardDisplayRarity(card));
 const gauge=Number.isFinite(card.gauge)?Math.max(0,Math.min(100,card.gauge)):0;
 const gaugeText=node('p',t('必殺技 ','Special ')+gauge+'%');
 gaugeText.className='mvOnlineRoomSpecialGauge';gaugeText.dataset.onlineSpecialGauge=String(gauge);gaugeText.dataset.ready=String(gauge>=100);
 e.append(gaugeText);return e
}
// Only resolved server history may reveal a hand. Never render pending opponent picks.
const icons={rock:'✊',scissors:'✌️',paper:'✋'};
// CSS-generated glyphs are immune to the global decorative-emoji replacement.
function handGlyph(key,large=false){const e=node('span');e.className='mvOnlineHandGlyph'+(large?' mvOnlineRoundHand':'');e.dataset.onlineGlyph=key;e.setAttribute('aria-hidden','true');return e}
function roundReveal(own,foe,rr,seatA){
 if(!Object.hasOwn(icons,own)||!Object.hasOwn(icons,foe)||![0,1,-1].includes(rr.outcome))return null;
 const row=node('div',null,'mvOnlineRoundReveal');
 const choice=(title,key,role)=>{const el=node('div');el.className='mvOnlineRoundChoice';el.dataset.hand=key;el.dataset.seat=role;
  const icon=handGlyph(key,true);
  el.append(node('small',title),icon,node('b',labels[key][ja()?0:1]));return el};
 const verdict=rr.outcome===0?t('あいこ','Draw'):((rr.outcome===1)===seatA?t('勝ち！','Win!'):t('負け','Lose'));
 const center=node('strong',verdict);center.className='mvOnlineRoundVerdict';center.dataset.outcome=rr.outcome===0?'draw':(rr.outcome===1)===seatA?'win':'lose';
 row.append(choice(t('あなた','You'),own,'self'),center,choice(t('あいて','Opponent'),foe,'opponent'));return row;
}
let onlineEffects;
function loadOnlineEffects(){
 if(!onlineEffects)onlineEffects=import('./battle-sfx.mjs').catch(()=>{onlineEffects=null;return null});
 return onlineEffects;
}
function showOnlineImpact(previous,current,stage){
 const round=current.lastRound;
 if(!previous||previous.id!==current.id||previous.phase!=='playing'||!round||
    previous.lastRound?.turn===round.turn||round.turn!==previous.turn||
    ![1,-1].includes(round.outcome)||document.hidden)return;
 const dealt=(round.outcome===1)===(current.seat==='a');
 const side=dealt?'opponent':'own',before=previous[side],after=current[side];
 if(!before||!after||before.id!==after.id||!Number.isFinite(before.hp)||!Number.isFinite(after.hp)||before.hp<=after.hp)return;
 const attacker=stage.children[dealt?0:1],defender=stage.children[dealt?1:0];
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const bar=defender.querySelector('progress');
 function contact(){
  if(!stage.isConnected||document.hidden){if(bar)bar.value=after.hp;return}
  if(bar){
   const loss=node('span');loss.className='mvOnlineHpLoss';loss.setAttribute('aria-hidden','true');
   const end=Math.min(bar.max,Math.max(0,after.hp));
   loss.style.left=(100*end/bar.max)+'%';
   loss.style.width=(100*(Math.min(bar.max,before.hp)-end)/bar.max)+'%';
   bar.parentElement.prepend(loss);
  }
  defender.dataset.impact=after.hp===0?'ko':'hit';
  const damage=node('strong','−'+(before.hp-after.hp));
  damage.className='mvOnlineDamage';damage.setAttribute('aria-hidden','true');defender.append(damage);
  if(round.skillUsed)stage.dataset.special='true';
  if(bar&&!reduced){
   const start=performance.now(),duration=460;
   function frame(now){
    if(!bar.isConnected||document.hidden){bar.value=after.hp;return}
    const t=Math.min(1,Math.max(0,(now-start)/duration));
    bar.value=after.hp+(before.hp-after.hp)*(1-t)*(1-t);
    if(t<1)requestAnimationFrame(frame);
   }
   bar.value=before.hp;
   bar.setAttribute('aria-valuetext',after.hp+' / '+after.maxHp);
   requestAnimationFrame(frame);
  }
  void loadOnlineEffects().then(fx=>{
   if(stage.isConnected&&!document.hidden&&fx?.battleAudioEnabled()&&fx.battleEffectsEnabled()){
    fx.battleContactSfx(round.skillUsed?'special':dealt?'hit-dealt':'hit-received',current[dealt?'own':'opponent']?.rarity);
    fx.battleSfx('hp-drain');
   if(after.hp===0&&current.phase==='finished'&&current.finishReason==='ko')fx.battleSfx('ko',.14);
   }
  }).catch(()=>{});
 }
 if(reduced){contact();return}
 // Show both confirmed hands before the lunge. Contact lands near its apex.
 if(bar){bar.value=before.hp;bar.setAttribute('aria-valuetext',after.hp+' / '+after.maxHp)}
 setTimeout(()=>{
  if(!stage.isConnected||document.hidden){if(bar)bar.value=after.hp;return}
  attacker.dataset.strike=dealt?'right':'left';
  setTimeout(contact,120);
 },280);
}
function renderMatch(){
 const m=match,sig=JSON.stringify(m);
 let prev;
 if(screen==='match'&&rendered){
  try{prev=JSON.parse(rendered)}catch{}
  // Do not replace tap targets when only selection/revision changes in the same attempt.
  if(rendered===sig||(m.phase==='playing'&&prev?.phase==='playing'&&prev.id===m.id&&prev.turn===m.turn&&prev.lastRound?.turn===m.lastRound?.turn&&prev.awaitingReconnect===m.awaitingReconnect)){
   rendered=sig;note.textContent='';
   const lock=body.querySelector('#mvOnlineRoomLock'),foe=body.querySelector('#mvOnlineRoomOpponent');
   if(lock)lock.textContent=m.selected?t('あなたの手は確定済み','Your choice is locked'):t('手を選んでね','Choose your hand');
   if(foe)foe.textContent=m.opponentSelected?t('あいて：選択済み（非公開）','Opponent locked (hidden)'):t('あいて：選択中','Opponent choosing');
   updateTimer();if(m.phase==='playing'&&!ticking)ticking=setInterval(updateTimer,125);return
  }
 }
 clearBody('match');rendered=sig;
 if(specialTurn!==m.turn){specialTurn=m.turn;special=false}
 if(m.phase==='expired'||m.phase==='cancelled'){
  body.append(node('h2',t('無効試合（勝敗なし）','No contest'),'mvOnlineRoomEnd'),button(t('もどる','Back'),battleMode==='ranked'?renderRankEntry:renderEntry));return
 }
 if(m.phase==='ready'&&m.readyCheck&&battleMode==='private'){
  void loadOnlineEffects();
  const check=m.readyCheck;
  const stage=node('div',null,'mvOnlineRoomStage');stage.append(fighter(m.own,t('あなた','You')),fighter(m.opponent,t('あいて','Opponent')));body.append(stage);
  const state=node('p',t('あなた：','You: ')+(check.selfReady?t('準備OK','Ready'):t('準備中','Not ready'))+' / '+t('あいて：','Opponent: ')+(check.opponentReady?t('準備OK','Ready'):t('準備中','Not ready')),'mvOnlineReadyStatus');state.setAttribute('role','status');body.append(state);
  if(check.selfReady&&check.opponentReady&&Number.isFinite(Date.parse(check.startsAt))){
   const count=node('h2','', 'mvOnlineReadyCountdown');count.setAttribute('aria-live','polite');body.append(count);updateTimer();ticking=setInterval(updateTimer,125);
  }else{
   body.append(node('p',t('2人とも準備OKになったら、3秒後にバトル開始！ 手を選ぶ時間は30秒。','After both players are ready, the battle starts in three seconds! You have 30 seconds to choose a hand.')));
   const ready=button(check.selfReady?t('あいてを待っています','Waiting for opponent'):t('準備OK！','Ready!'),()=>void run(f=>{if(match?.id!==m.id||match.phase!=='ready'||match.readyCheck?.selfReady)return;return loadMatch('ready',f)}),'mvOnlineReadyConfirm');
   if(check.selfReady){ready.dataset.unavailable='true';ready.disabled=true}body.append(ready);
  }
  body.append(button(t('対戦をやめる（無効試合）','Cancel (no contest)'),()=>void run(cancel),'mvOnlineRoomCancel'));return
 }
 if(m.phase!=='playing'&&m.phase!=='finished'){body.append(node('p',t('対戦を準備中です。','Preparing the battle.')));return}
 const stage=node('div',null,'mvOnlineRoomStage');stage.append(fighter(m.own,t('あなた','You')),fighter(m.opponent,t('あいて','Opponent')));body.append(stage);
 showOnlineImpact(prev,m,stage);
 if(m.phase==='playing'&&prev?.phase==='ready'&&prev.id===m.id&&m.turn===0)window.mushiverseKuromuVoice?.play('battle_start','online');
 if(m.lastRound){const rr=m.lastRound,a=m.seat==='a',own=a?rr.playerHand:rr.cpuHand,foe=a?rr.cpuHand:rr.playerHand;
  const reveal=roundReveal(own,foe,rr,a);if(reveal){
   body.append(reveal);
   for(const [index,hand] of [own,foe].entries()){
    const badge=node('span');badge.append(node('span',t('第'+rr.turn+'手','Turn '+rr.turn)),handGlyph(hand),node('span',labels[hand][ja()?0:1]));
    badge.className='mvOnlinePlayedHand';badge.dataset.hand=hand;
    stage.children[index].append(badge);
   }
  }
  const result=node('div',t('ターン ','Turn ')+rr.turn+' · '+(labels[own]?.[ja()?0:1]??'')+' × '+(labels[foe]?.[ja()?0:1]??'')+' · '+t('ダメージ ','Damage ')+rr.damage,'mvOnlineRoomResult');
  if(rr.outcome===1||rr.outcome===-1){
   const hitOpponent=(rr.outcome===1)===a;
   const target=hitOpponent?m.opponent:m.own;
   result.append(node('strong',' · '+(hitOpponent?t('あいてが被弾','Opponent hit'):t('あなたが被弾','You were hit'))+
    (Number.isInteger(target?.hp)&&Number.isInteger(target?.maxHp)?' · HP '+target.hp+' / '+target.maxHp:'')));
  }
  result.setAttribute('role','status');body.append(result);
  if(rr.skillUsed===true&&(rr.outcome===1||rr.outcome===-1)){
   const ownUsed=(rr.outcome===1)===a;
   const effect=node('p',ownUsed?t('あなたの必殺技 発動！','Your special activated!'):t('あいての必殺技 発動！','Opponent special activated!'),'mvOnlineRoomSpecialResult');
   effect.setAttribute('role','status');body.append(effect)
   // A fresh server-confirmed round is authoritative even if a display animation is skipped.
   if(ownUsed&&m.phase==='playing'&&prev?.phase==='playing'&&prev.id===m.id&&prev.lastRound?.turn!==rr.turn){
    window.mushiverseKuromuVoice?.play('special','online');
   }
  }
 }
 if(m.phase==='finished'){
  const won=m.winner==='you';
  if(won&&m.finishReason==='ko'&&prev?.phase==='playing'&&prev.id===m.id){
   window.mushiverseKuromuVoice?.play('victory','online',{delay:750,guard:()=>dialog?.open&&match?.id===m.id&&match.phase==='finished'});
  }
  body.append(node('h2',m.finishReason==='disconnect'?(won?t('不戦勝','Disconnect win'):t('不戦敗','Disconnect loss')):(won?t('KO！ 勝利','KO! Victory'):t('KO！ 敗北','KO! Defeat')),'mvOnlineRoomEnd'),
   button(t('もどる','Back'),battleMode==='ranked'?renderRankEntry:renderEntry));
  if(battleMode==='private'&&room?.friendInvite===true&&m.finishReason==='ko'){
   body.append(button(t('再戦を申し込む（15秒以内）','Request rematch (within 15 sec)'),()=>void run(f=>requestFriendRematch(m.id,f)),'mvOnlineFriendRematch'));
  }
  if(battleMode==='ranked'){
   body.append(button(t('もう一度対戦する','Re-enter matchmaking'),()=>void run(async f=>{const r=await rankRematch(m.id);if(!f())return;if(r?.ok===true){match=null;await consumeRank(r,f)}else fail(r)}),'mvOnlineRoomRematch'),
    button(t('今回のレート・履歴','Match rating & history'),()=>void run(f=>showRead('history',f)),'mvOnlineRoomResultHistory'));
  }
  return
 }
 body.append(node('strong','', 'mvOnlineRoomClock'));
 if(m.awaitingReconnect){
  body.append(node('p',m.awaitingReconnect==='opponent'?t('あいての復帰を待っています。','Waiting for opponent to reconnect.'):t('再接続してください。','Reconnect to continue.'),'mvOnlineRoomReconnect'));
  if(m.awaitingReconnect==='opponent')body.append(button(t('不戦勝を確定','Claim disconnect win'),()=>void run(f=>loadMatch('claim_disconnect',f)),'mvOnlineRoomClaim'));
  else body.append(button(t('再接続','Reconnect'),()=>void run(f=>loadMatch('status',f))));
 }else{
  body.append(node('p',m.selected?t('あなたの手は確定済み','Your choice is locked'):t('手を選んでね','Choose your hand'),'mvOnlineRoomLock'),
   node('p',m.opponentSelected?t('あいて：選択済み（非公開）','Opponent locked (hidden)'):t('あいて：選択中','Opponent choosing'),'mvOnlineRoomOpponent'));
  const sp=button('',()=>{
   if(match?.id!==m.id||match.turn!==m.turn||!canArmSpecial(match))return;
   special=!special;syncSpecialControl()
  },'mvOnlineRoomSpecial');
  sp.setAttribute('aria-describedby','mvOnlineRoomSpecialHint');body.append(sp);
  body.append(node('p',t('100%になったら必殺技を押してから手を選ぶ。じゃんけんに勝つと発動！','At 100%, tap Special, then choose a hand. Win the round to activate it!'),'mvOnlineRoomSpecialHint'));
  syncSpecialControl();
  const controls=node('div',null,'mvOnlineRoomHands');
  for(const [key,name] of Object.entries(labels)){const b=button(name[ja()?0:1],()=>{if(match?.turn!==m.turn||match.selected||match.awaitingReconnect||resultPauseSeconds()>0||seconds()<=0)return;void loadOnlineEffects().then(fx=>{if(!document.hidden&&match?.id===m.id&&fx?.battleAudioEnabled()&&fx.battleEffectsEnabled())fx.battleSfx('rps-'+key)}).catch(()=>{});const chosenSpecial=special&&specialGauge(match)>=100;void run(f=>{if(match?.id!==m.id||match?.turn!==m.turn||match.selected||match.awaitingReconnect||resultPauseSeconds()>0||seconds()<=0)return;return loadMatch('hand',f,{turn:m.turn,hand:key,special:chosenSpecial})})});b.dataset.onlineHand=key;b.replaceChildren(handGlyph(key),node('span',name[ja()?0:1]));controls.append(b)}body.append(controls)
 }
 if(battleMode==='private')body.append(button(t('対戦をやめる（無効試合）','Cancel (no contest)'),()=>void run(cancel),'mvOnlineRoomCancel'));
 else body.append(node('p',t('対戦中に閉じても復帰できますが、切断猶予後は不戦敗になることがあります。','Closing during a battle allows reconnect, but a disconnect may be forfeited after the grace period.')));
 updateTimer();ticking=setInterval(updateTimer,125)
}
async function requestFriendRematch(previous,fresh){
 const r=await friendRematch(previous);if(!fresh())return;
 if(r?.ok!==true){
  note.textContent=t('再戦できません。フレンド画面から招待し直してください。','Rematch unavailable. Invite again from Friends.');
  return;
 }
 if(r.status==='pending'){
  note.textContent=t('相手の同意を待っています。相手が同意したら「再戦を確認」を押してください。','Waiting for your friend. Tap Check rematch after they agree.');
  const btn=body.querySelector('#mvOnlineFriendRematch');if(btn)btn.textContent=t('再戦を確認','Check rematch');
  return;
 }
 if(r.status!=='accepted'||!uuid.test(r.roomId??'')){note.textContent=errorText(r);return;}
 const current=await lobby('state');if(!fresh())return;
 if(current?.ok!==true||current.room?.id!==r.roomId||current.room?.friendInvite!==true||current.room?.mode!=='private'||!['ready','playing'].includes(current.room.status)){note.textContent=errorText(current);return;}
 match=null;await consumeRoom(current,fresh);
}
async function loadMatch(action,fresh,extra={}){
 const mid=match?.id??(battleMode==='ranked'?rankState?.matchId:room?.id);
 if(!mid||!uuid.test(mid))return fail(null);
 const r=await combat({action,match:mid,...extra});if(!fresh())return;
 if(!r){recoveryAttempts++;return fail(null)}
 if(r?.ok!==true||!r.match||r.match.id!==mid||r.match.mode!==battleMode||!['a','b'].includes(r.match.seat)||!['ready','playing','finished','expired','cancelled'].includes(r.match.phase))return fail(r);
 if(!Number.isFinite(Date.parse(r.serverNow)))return fail(null);
 recoveryAttempts=0;syncClock(r);match=r.match;networkFailed=false;renderMatch()
}
function renderRankEntry(){
 clearBody('rankentry');room=rankState=match=null;battleMode='ranked';specialTurn=-1;special=false;
 body.append(node('h3',t('ランクバトル','Ranked battle')),
 node('p',t('実力の近い相手と1対1。参加費なし。レート変動は同じ相手との対戦で1日（日本時間）3回までです。','Match nearby ratings, 1v1, no entry fee. Rating changes up to three games per day against the same opponent.')),
 button(t('カードを選んで対戦','Choose a card & match'),()=>void run(f=>loadCards('ranked',f)),'mvOnlineRankQueue'),
 button(t('世界ランキング','World ranking'),()=>void run(f=>showRead('world',f)),'mvOnlineRankWorld'),
 button(t('国内ランキング','Domestic ranking'),()=>void run(f=>showRead('domestic',f)),'mvOnlineRankDomestic'),
 button(t('自分の対戦履歴','My match history'),()=>void run(f=>showRead('history',f)),'mvOnlineRankHistory'),
 button(t('匿名ランキングの公開設定','Anonymous ranking visibility'),()=>void run(showVisibility),'mvOnlineRankPrivacy'),
 button(t('シーズン報酬（確認のみ）','Season rewards (read only)'),()=>void run(f=>showRead('season_rewards',f)),'mvOnlineRankRewards'),
 button(t('もどる','Back'),renderMenu))
}
async function loadRankState(fresh){
 const r=await rankLobby('state');if(!fresh())return;
 if(r?.ok!==true)return fail(r);
 await consumeRank(r,fresh)
}
async function consumeRank(r,fresh){
 syncClock(r);
 if(r.state===null)return renderRankEntry();
 if(!['queued','paired','playing'].includes(r.state))return fail(null);
 rankState=r;
 if(r.state==='queued'){
  const sig=JSON.stringify({state:r.state,rating:r.rating,season:r.season,expiresAt:r.expiresAt});
  if(screen!=='rankqueue'||rendered!==sig){
   clearBody('rankqueue');rendered=sig;
   body.append(node('h3',t('実力の近い相手を探しています','Finding a nearby-rated opponent'),'mvOnlineRankQueueStatus'));
   if(Number.isSafeInteger(r.rating))body.append(node('p',t('現在のレート ','Current rating ')+r.rating,'mvOnlineRankQueueRating'));
   body.append(node('p',t('相手が見つからない場合は待機が終了します。','Waiting ends if no opponent is found.')),
    button(t('待機を取り消す','Cancel matchmaking'),()=>void run(async f=>{const x=await rankLobby('cancel');if(!f())return;if(x?.ok===true)renderRankEntry();else if(x?.reason==='MATCH_ALREADY_STARTED')await loadRankState(f);else fail(x)}),'mvOnlineRankCancel'))
  }
  return
 }
 if(!uuid.test(r.matchId??''))return fail(null);
 if(match?.id!==r.matchId)match=null;
 await loadMatch('status',fresh)
}
async function showRead(scope,fresh){
 const r=await rankRead(scope);if(!fresh())return;
 clearBody('rankread');
 const title={world:t('世界ランキング','World ranking'),domestic:t('国内ランキング','Domestic ranking'),history:t('自分の対戦履歴','My match history'),season_rewards:t('シーズン報酬（確認のみ）','Season rewards (read only)')}[scope];
 body.append(node('h3',title,'mvOnlineRankReadTitle'));
 if(r?.ok!==true){body.append(node('p',errorText(r),'mvOnlineRankReadError'),button(t('もどる','Back'),renderRankEntry));return}
 if(scope==='world'||scope==='domestic'){
  body.append(node('p',t('月次シーズン ','Monthly season ')+String(r.season??'').slice(0,7)));
  if(r.own&&Number.isSafeInteger(r.own.rating)){
   body.append(node('p',t('自分のレート ','My rating ')+r.own.rating+' · '+(r.own.published===true&&Number.isSafeInteger(r.own.rank)?t('順位 ','Rank ')+r.own.rank:t('非公開','Not published')),'mvOnlineRankOwn'))
  }else body.append(node('p',t('自分のレートは対戦後に表示されます。','Your rating appears after playing.'),'mvOnlineRankOwn'));
  const list=node('ol',null,'mvOnlineRankRows');
  for(const v of Array.isArray(r.rows)?r.rows:[]){
   if(!Number.isSafeInteger(v.rank)||!Number.isSafeInteger(v.rating)||typeof v.alias!=='string'||!uuid.test(v.alias))continue;
   const row=node('li',t('順位 ','Rank ')+v.rank+' · '+t('匿名 ','Anonymous ')+v.alias.slice(0,8)+' · '+t('レート ','Rating ')+v.rating);
   list.append(row)
  }
  if(!list.children.length)body.append(node('p',t('公開を選んだ参加者はまだいません。','No participating public entries yet.')));
  body.append(list,button(t('公開設定','Visibility settings'),()=>void run(showVisibility),'mvOnlineRankReadPrivacy'))
 }else if(scope==='history'){
  const list=node('ol',null,'mvOnlineRankHistoryRows');
  for(const v of Array.isArray(r.history)?r.history:[]){
   if(v.opponent!=='anonymous'||!Number.isSafeInteger(v.delta))continue;
   const outcome=v.reason==='no_contest'?t('無効試合','No contest'):v.win===true?t('勝利','Win'):t('敗北','Loss');
   const reason=v.reason==='disconnect'?t('不戦','Disconnect'):v.reason==='ko'?'KO':t('無効試合','No contest');
   const delta=(v.delta>0?'+':'')+v.delta;
   list.append(node('li',String(v.season??'').slice(0,7)+' · '+t('匿名の相手','Anonymous opponent')+' · '+outcome+' ('+reason+') · '+t('レート ','Rating ')+delta+(v.rated===true?'':t('（変動対象外）',' (unrated)'))))
  }
  if(!list.children.length)body.append(node('p',t('まだ対戦履歴はありません。','No matches yet.')));
  body.append(list)
 }else{
  body.append(node('p',t('表示のみ。報酬の受取・コイン付与は行いません。','Read only. No reward claim or coin grant.')));
  const list=node('ul',null,'mvOnlineRankRewardRows');
  for(const v of Array.isArray(r.rewards)?r.rewards:[])if(v.status==='pending')list.append(node('li',String(v.season??'').slice(0,7)+' · '+String(v.rankTier??'')+' · '+t('保留中','Pending')));
  if(!list.children.length)body.append(node('p',t('保留中の報酬はありません。','No pending rewards.')));
  body.append(list)
 }
 body.append(button(t('もどる','Back'),renderRankEntry))
}
async function showVisibility(fresh){
 const r=await rankVisibility('state');if(!fresh())return;
 if(r?.ok!==true)return fail(r);
 renderVisibility(r)
}
function renderVisibility(r){
 clearBody('rankvisibility');body.append(node('h3',t('匿名ランキングの公開設定','Anonymous ranking visibility')));
 body.append(node('p',t('対戦しても自動公開されません。世界・国内を別々に選択できます。公開名は匿名です。解除してもレートや対戦履歴は残ります。','Playing does not publish your rating. World and domestic choices are independent. Published aliases are anonymous; withdrawal keeps your rating/history.')));
 const option=(label,id,on)=>{const wrap=node('label');wrap.className='mvOnlineRankToggle';const input=node('input',null,id);input.type='checkbox';input.checked=on===true;wrap.append(input,node('span',label));body.append(wrap);return input};
 const world=option(t('世界ランキングに匿名で公開する','Publish anonymously in world ranking'),'mvOnlineRankShareWorld',r.shareWorld);
 const domestic=option(t('国内ランキングに匿名で公開する','Publish anonymously in domestic ranking'),'mvOnlineRankShareDomestic',r.shareDomestic);
 if(r.verifiedCountryAvailable!==true){
  if(!domestic.checked){domestic.dataset.unavailable='true';domestic.disabled=true}
  body.append(node('p',t('国内公開には確認済みの国情報が必要です。','Domestic sharing requires a verified country.')))
 }
 body.append(button(t('公開設定を保存','Save visibility'),()=>void run(async f=>{
  const out=await rankVisibility('set',world.checked,domestic.checked);if(!f())return;
  if(out?.ok===true){renderVisibility(out);note.textContent=t('設定を保存しました。','Settings saved.')}else{note.textContent=errorText(out)}
 }),'mvOnlineRankSaveVisibility'),button(t('もどる','Back'),renderRankEntry))
}

// Friend invites use the same server-authoritative private room path. An event is
// only a navigation request, never proof of membership or permission.
async function openAcceptedFriendRoom(event){
 const id=event?.detail?.roomId,u=owner(),request=++checkEpoch;
 if(!uuid.test(id??'')||!u||kids()||dialog?.open)return;
 const cap=await lobby('capabilities',null,null,u);
 if(request!==checkEpoch||owner()!==u||kids()||dialog?.open||cap?.ok!==true||cap.available!==true)return;
 const r=await lobby('state',null,null,u);
 if(request!==checkEpoch||owner()!==u||kids()||dialog?.open||r?.ok!==true||r.room?.id!==id||r.room?.mode!=='private'||!['ready','playing'].includes(r.room.status))return;
 gate(true,rankAvailable&&availableOwner===u,u,cap.customPassphrase);
 epoch++;actor=u;battleMode='private';dialog.showModal();await run(f=>consumeRoom(r,f));
}
function mount(){
 if(dialog)return;nav=document.getElementById('mvBattleNav');if(!nav)return;
 dialog=node('dialog',null,'mvOnlineRoomDialog');dialog.setAttribute('aria-labelledby','mvOnlineRoomTitle');
 note=node('p','', 'mvOnlineRoomStatus');note.setAttribute('role','status');body=node('div',null,'mvOnlineRoomBody');
 const header=node('div',null,'mvOnlineRoomHeader');header.append(node('h2',t('バトル','Battle'),'mvOnlineRoomTitle'),button(t('閉じる','Close'),()=>{close();void check()},'mvOnlineRoomClose'));
 dialog.append(header,note,body);
 document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close();void check()});
 document.addEventListener('click',e=>{
  if(bypass||!available||availableOwner!==owner()||!owner()||kids()||!(e.target instanceof Element)||!e.target.closest('#mvBattleNav'))return;
  e.preventDefault();e.stopImmediatePropagation();if(dialog.open)return;
  epoch++;actor=owner();dialog.showModal();renderMenu()
 },true);
 document.addEventListener('mushiverse:online-room-open-private',e=>void openAcceptedFriendRoom(e));
 document.addEventListener('mushiverse:profile-account',()=>{close();void check()});
 document.addEventListener('mushiverse:home-opened',()=>void check());
 window.addEventListener('online',()=>{if(dialog.open&&match)void run(f=>loadMatch('status',f));else if(dialog.open&&rankState)void run(loadRankState);else if(dialog.open&&room)void run(loadState);else void check()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();return}if(dialog.open&&match)void run(f=>loadMatch('status',f));else if(dialog.open&&rankState)void run(loadRankState);else if(dialog.open&&room)void run(loadState);else void check()});
 let prior=kids();new MutationObserver(()=>{const next=kids();if(prior===next)return;prior=next;close();void check()}).observe(document.body,{attributes:true,attributeFilter:['class']});
 void check()
}
document.addEventListener('DOMContentLoaded',mount,{once:true});if(document.readyState!=='loading')mount()
})();