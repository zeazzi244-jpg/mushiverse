// Independent 2D friend duel, only server-confirmed access and cards.
(()=>{
'use strict';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const owner=()=>window.user?.id??null;
const kids=()=>{try{return document.body.classList.contains('mv128Kids')||localStorage.getItem('mushiverse-display-mode-v1')==='kids'}catch{return true}};
const ja=()=>typeof globalPreferredLanguage!=='function'||globalPreferredLanguage()==='ja',t=(a,b)=>ja()?a:b;
const labels={rock:['グー','Rock'],scissors:['チョキ','Scissors'],paper:['パー','Paper']};
let dialog,body,message,available=false,epoch=0,id=null,relation=null,match=null,clockAt=0,serverTime=0,busy=false,poll=null,ticking=null;
const create=(tag,text,id)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(id)e.id=id;return e};
function button(label,fn,id){const e=create('button',label,id);e.type='button';e.addEventListener('click',fn);return e}
function sign(value){available=value;document.dispatchEvent(new CustomEvent('mushiverse:friend-duel-availability',{detail:{available:value}}))}
const valid=(v,actor)=>epoch===v&&owner()===actor&&!kids();
async function api(body,actor){
 if(!actor||owner()!==actor||kids())return null;
 if(await window.mushiverseSocialV2?.activeFor(actor))return null;
 if(owner()!==actor||kids())return null;let timer;
 try{const work=(async()=>{const db=window.db,{data,error}=await db.auth.getSession(),s=data?.session;
  if(error||s?.user?.id!==actor||!s.access_token||owner()!==actor)return null;
  const r=await db.functions.invoke('friend-duel',{body,headers:{Authorization:'Bearer '+s.access_token}});
  return owner()===actor&&!kids()&&!r.error?r.data:null;})();
  return await Promise.race([work,new Promise(resolve=>timer=setTimeout(()=>resolve(null),6000))]);
 }catch{return null}finally{clearTimeout(timer)}
}
function stop(){clearTimeout(poll);clearInterval(ticking);poll=ticking=null}
function close(){epoch++;stop();match=null;relation=null;id=null;busy=false;body?.replaceChildren();if(dialog?.open)dialog.close()}
async function check(){
 if(dialog?.open)return;const actor=owner(),v=++epoch;sign(false);
 const r=await api({action:'list'},actor);
 if(valid(v,actor)&&r?.ok===true&&Array.isArray(r.items)&&Number.isFinite(Date.parse(r.serverNow)))sign(true)
}
function setClock(r){const time=Date.parse(r.serverNow);if(Number.isFinite(time)){clockAt=performance.now();serverTime=time}}
function seconds(){return Math.max(0,Math.ceil((Date.parse(match?.deadline)-serverTime-(performance.now()-clockAt))/1000))}
function error(r){return ({not_owned:t('サーバーで確認できる所持カードではありません。','This card is not server verified.'),busy:t('すでに対戦または申請があります。','A duel or invite is active.'),invalid:t('操作できません。状態を確認してください。','This action is unavailable.'),rate_limited:t('時間をおいてお試しください。','Try later.')})[r?.reason]??t('接続できません。再確認してください。フレンド解除・ブロックの場合は対戦できません。','Unable to connect. Retry; removed or blocked friendships cannot duel.')}
function enable(){for(const e of body.querySelectorAll('button,input'))e.disabled=busy}
function timer(){if(!match||match.phase!=='playing')return;
 const el=document.getElementById('mvFriendDuelClock');if(el)el.textContent=t('残り ','Time ')+seconds()+t(' 秒','s');
 for(const e of body.querySelectorAll('[data-duel-hand],#mvFriendDuelSpecial'))e.disabled=busy||match.selected===true||seconds()<=0
}
function schedule(){clearTimeout(poll);if(dialog.open&&match&&['invited','init','playing'].includes(match.phase))poll=setTimeout(()=>void action({action:'status',match:match.id},true),900)}
async function action(payload,quiet=false){
 if(busy||!dialog.open||owner()!==id||kids())return;
 const v=epoch,actor=id;busy=true;enable();if(!quiet)message.textContent=t('確認中…','Checking…');
 const r=await api(payload,actor);
 if(!valid(v,actor)||!dialog.open)return;
 busy=false;
 if(r?.ok===true&&Number.isFinite(Date.parse(r.serverNow))){
  setClock(r);message.textContent='';
  if(Array.isArray(r.items))renderList(r.items);
  else if(Array.isArray(r.cards))renderCards(r.cards,payload.context);
  else if(r.match&&uuid.test(r.match.id)&&['invited','init','playing','finished','expired','declined','cancelled'].includes(r.match.phase)){if(match?.id!==r.match.id){pendingTurn=-1;pendingSpecial=false}match=r.match;renderMatch()}
  else{message.textContent=error(r);enable()}
 }else{
  // Never advance or infer results locally after disconnect. Leave a recovery or close button.
  stop();if(r?.reason==='ended'){
   message.textContent='';body.replaceChildren(create('h2',t('対戦終了・無効試合','Duel ended · no contest'),'mvFriendDuelEnded'));match=null;return;
  }
  message.textContent=error(r);if(payload.match||match){body.replaceChildren(button(t('再接続','Reconnect'),()=>action({action:'status',match:payload.match??match.id}),'mvFriendDuelRetry'),button(t('対戦を取り消す','Cancel duel'),()=>action({action:'cancel',match:payload.match??match.id})))}
  else body.replaceChildren(button(t('もう一度確認','Check again'),()=>action({action:'list'})));
 }
 if(r?.ok===true)schedule()
}
function renderList(items){
 match=null;body.replaceChildren(create('h3',t('対戦の申請・進行中','Duel requests')));
 if(!items.length)body.append(create('p',t('対戦の申請はありません。フレンド一覧から申請できます。','No duel requests. Invite from your friends list.')));
 for(const m of items){if(!uuid.test(m.id))continue;body.append(button((m.direction==='incoming'?t('届いた対戦申請','Incoming duel'):t('対戦を確認','View duel'))+' · '+m.id.slice(0,8),()=>action({action:'status',match:m.id})))}
 body.append(button(t('更新','Refresh'),()=>action({action:'list'}),'mvFriendDuelListRefresh'));
}
async function selectCards(context){
 if(busy||!dialog.open)return;busy=true;enable();const actor=id,v=epoch;
 const r=await api({action:'cards'},actor);if(!valid(v,actor)||!dialog.open)return;busy=false;
 if(r?.ok===true&&Array.isArray(r.cards)&&Number.isFinite(Date.parse(r.serverNow))){setClock(r);renderCards(r.cards,context)}else{message.textContent=error(r);body.replaceChildren(button(t('再確認','Retry'),()=>selectCards(context)))}
}
function renderCards(cards,context){
 stop();body.replaceChildren(create('h3',t('戦うカードを1枚選ぶ（サーバー確認済み）','Choose one server-verified card')));
 const available=cards.filter(c=>Number.isSafeInteger(c.card_id)&&c.card_id>=1&&c.card_id<=100&&typeof c.name==='string'&&['N','R','SR','SSR'].includes(c.rarity));
 if(!available.length)body.append(create('p',t('確認できるカードがありません。端末保存のみのカード、LR等はこの試験機能では使用できません。','No verified cards. Local-only cards and LR cannot be used in this test feature.')));
 for(const c of available){
 const item=button(c.name+' · '+c.rarity+' · ×'+c.copies,()=>action(context==='accept'?{action:'accept',match:match.id,card:c.card_id}:{action:'invite',relationship:relation,card:c.card_id}));item.dataset.cardId=String(c.card_id);body.append(item);
 }
 body.append(button(t('戻る','Back'),()=>action({action:'list'})))
}
function fighter(card,label){
 const e=create('section');e.className='mvFriendDuelFighter';e.append(create('h3',label));
 if(!card)return e;
 e.append(create('strong',String(card.id)+' · '+card.rarity));
 const identity=window.mushiverseBattleHudIdentity?.(card,ja()?'ja':'en',false);if(identity)e.append(identity);
 const hp=create('progress');hp.max=Math.max(1,Number(card.maxHp)||1);hp.value=Math.max(0,Number(card.hp)||0);hp.setAttribute('aria-label',label+' HP');e.append(hp,create('b','HP '+hp.value+' / '+hp.max));
 try{const art=window.mushiverseCardArt?.(card.id,card.rarity,true);if(art instanceof HTMLElement)e.append(art)}catch{}
 e.append(create('p',t('必殺技 ','Special ')+Math.max(0,Number(card.gauge)||0)+'%'));return e
}
function renderMatch(){
 stop();body.replaceChildren();
 const m=match;
 if(m.phase==='invited'){
  body.append(create('p',m.direction==='incoming'?t('対戦申請が届きました。','Duel invite received.'):t('相手の承認を待っています。','Waiting for acceptance.')));
  if(m.direction==='incoming'){body.append(button(t('承認してカードを選ぶ','Accept & choose one card'),()=>selectCards('accept'),'mvFriendDuelAccept'),button(t('断る','Decline'),()=>action({action:'decline',match:m.id}),'mvFriendDuelDecline'))}
  else body.append(button(t('取り消す','Cancel'),()=>action({action:'cancel',match:m.id})));
  return
 }
 if(m.phase==='init'){body.append(create('p',t('対戦準備中…','Preparing…')));return}
 if(m.phase==='playing'||m.phase==='finished'){
  const stage=create('div',null,'mvFriendDuelStage');stage.append(fighter(m.own,t('あなた','You')),fighter(m.opponent,t('あいて','Opponent')));body.append(stage);
  if(m.lastRound){
   const r=m.lastRound,a=m.direction==='outgoing',own=a?r.playerHand:r.cpuHand,op=a?r.cpuHand:r.playerHand;
   const out=create('div',t('ターン ','Turn ')+r.turn+' · '+(labels[own]?.[ja()?0:1]??'')+' × '+(labels[op]?.[ja()?0:1]??'')+' · '+t('ダメージ ','Damage ')+r.damage,'mvFriendDuelResult');out.setAttribute('role','status');body.append(out)
  }
  if(m.phase==='finished'){body.append(create('h2',m.winner==='you'?t('KO！ 勝利','KO! Victory'):t('KO！ 敗北','KO! Defeat'),'mvFriendDuelKO'));return}
  body.append(create('strong','', 'mvFriendDuelClock'),create('p',m.selected?t('あなたの手は確定済み','Your choice is locked'):t('手を選んでください','Choose a hand'),'mvFriendDuelLock'));
  const foe=create('p',m.opponentSelected?t('あいて：選択済み（非公開）','Opponent locked (hidden)'):t('あいて：選択中','Opponent choosing'),'mvFriendDuelOpponent');body.append(foe);
  let special=false;const sp=button(t('必殺技を選ぶ','Select special'),()=>{special=!special;sp.setAttribute('aria-pressed',String(special))},'mvFriendDuelSpecial');sp.setAttribute('aria-pressed','false');sp.hidden=(m.own?.gauge??0)<100;body.append(sp);
  // Poll-driven redraw must preserve pre-selection for the same turn.
  if(pendingTurn===m.turn&&pendingSpecial){special=true;sp.setAttribute('aria-pressed','true')}
  sp.addEventListener('click',()=>{pendingTurn=m.turn;pendingSpecial=special});
  const controls=create('div',null,'mvFriendDuelHands');
  for(const [hand,name] of Object.entries(labels)){const b=button(name[ja()?0:1],()=>{if(seconds()<=0||match.selected)return;void action({action:'hand',match:m.id,turn:m.turn,hand,special})});b.dataset.duelHand=hand;controls.append(b)}
  body.append(controls,button(t('対戦をやめる（無効試合）','Cancel duel (no contest)'),()=>action({action:'cancel',match:m.id})));
  timer();ticking=setInterval(timer,125);return
 }
 body.append(create('h2',m.phase==='expired'?t('時間切れ・無効試合','Timed out · no contest'):m.phase==='declined'?t('対戦申請は断られました','Duel declined'):t('対戦終了・無効試合','Duel cancelled'),'mvFriendDuelEnded'));
}
let pendingTurn=-1,pendingSpecial=false;
async function open(event){
 if(!available||!owner()||kids()||dialog.open)return;
 id=owner();relation=uuid.test(event.detail?.relationship)?event.detail.relationship:null;match=null;epoch++;pendingTurn=-1;pendingSpecial=false;
 dialog.showModal();body.replaceChildren();message.textContent='';
 if(relation)await selectCards('invite');else await action({action:'list'});
}
function mount(){
 if(dialog)return;
 dialog=create('dialog',null,'mvFriendDuelDialog');dialog.setAttribute('aria-labelledby','mvFriendDuelTitle');
 body=create('div',null,'mvFriendDuelBody');message=create('p',null,'mvFriendDuelStatus');message.setAttribute('role','status');
 dialog.append(create('h2',t('フレンド対戦','Friend duel'),'mvFriendDuelTitle'),create('p',t('1枚・10秒じゃんけん・HP0でKO。試験機能のため報酬なし。','One card · 10-second hands · HP0 KO. No rewards in this test feature.')),button(t('閉じる','Close'),()=>{close();void check()},'mvFriendDuelClose'),message,body);
 document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close();void check()});
 document.addEventListener('mushiverse:friend-duel-open',open);
 document.addEventListener('mushiverse:profile-account',()=>{close();void check()});
 document.addEventListener('mushiverse:home-opened',()=>void check());window.addEventListener('online',()=>{if(dialog.open&&match)void action({action:'status',match:match.id});else void check()});
 let prior=kids();new MutationObserver(()=>{const next=kids();if(prior===next)return;prior=next;close();void check()}).observe(document.body,{attributes:true,attributeFilter:['class']});
 void check()
}
document.addEventListener('DOMContentLoaded',mount,{once:true});if(document.readyState!=='loading')mount();
})();