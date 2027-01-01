// Social V2: server-confirmed, owner-bound, no wallet or legacy-data changes.
(()=>{
'use strict';
const CODE=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/, UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const normalize=x=>String(x??'').trim().toUpperCase();
const kids=()=>{try{return document.body.classList.contains('mv128Kids')||localStorage.getItem('mushiverse-display-mode-v1')==='kids'}catch{return true}};
const authReady=()=>typeof window.user!=='undefined'&&(typeof authRestorePending==='undefined'||authRestorePending===false);
const owner=()=>authReady()&&UUID.test(window.user?.id??'')&&!kids()?window.user.id:null;
const ja=()=>typeof globalPreferredLanguage!=='function'||globalPreferredLanguage()==='ja',t=(a,b)=>ja()?a:b;
const el=(tag,txt,id)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=String(txt);if(id)n.id=id;return n};
let dialog,body,notice,tabbar,profile=null,view='friends',activeOwner=null,loaded=null,inflight=null,version=0,requestEpoch=0,busy=false,poll=null,clock=null,searchResult=null,searchText='',firstSeen=new Set(),activeSession=false;
let battleAvailable=false,selectedInvite=null,operation=0,serverClock=NaN,syncedAt=0,legacyAllowed=false,renderedFingerprint='',referralDraft='',visibilityDraft=null;
const now=()=>Number.isFinite(serverClock)?serverClock+performance.now()-syncedAt:Date.now();
function applyOverview(r){loaded=r;profile=r.profile;serverClock=Date.parse(r.serverNow??r.server_now??'');syncedAt=performance.now()}
// Compare only visible fields, never server timestamps or hidden state.
function fingerprint(v,r){
 if(!valid(r))return '';
 const person=x=>[x?.user_id,x?.friend_code,x?.display_name,x?.presence];
 if(v==='friends')return JSON.stringify([r.profile.friend_code,r.profile.presence_visibility,r.friends.map(person),r.blocked.map(x=>[x?.user_id,x?.friend_code]),battleAvailable]);
 if(v==='requests')return JSON.stringify([r.incoming.map(x=>[x?.id,...person(x)]),r.outgoing.map(x=>[x?.id,...person(x)]),r.battle_invites.map(x=>[x?.id,x?.sender_id,x?.receiver_id,x?.status,x?.expires_at,x?.room_id??x?.roomId]),battleAvailable]);
 if(v==='referral')return JSON.stringify([r.profile.invite_code,r.referral.applied,r.referral.monthly_count,r.referral.monthly_limit,r.referral.reward_status]);
 return '';
}
const validOwner=id=>id!==null&&id===owner();
const current=(id,epoch)=>validOwner(id)&&activeOwner===id&&epoch===requestEpoch&&dialog?.open;
const arrays=r=>['friends','incoming','outgoing','blocked','battle_invites'].every(k=>Array.isArray(r?.[k]));
const valid=r=>r?.ok===true&&r.available===true&&CODE.test(r.profile?.friend_code??'')&&CODE.test(r.profile?.invite_code??'')&&['friends','hidden'].includes(r.profile.presence_visibility)&&arrays(r)&&r.referral?.monthly_limit===10&&Number.isInteger(r.referral.monthly_count)&&r.referral.monthly_count>=0&&r.referral.monthly_count<=10&&typeof r.referral.applied==='boolean';
const rowValid=r=>UUID.test(r?.user_id??'')&&CODE.test(r.friend_code??'');
const msg=txt=>{if(notice)notice.textContent=txt};
const makeButton=(label,fn,id)=>{const b=el('button',label,id);b.type='button';b.addEventListener('click',()=>{if(!busy||id==='mvSocialV2Close')fn()});return b};
const panel=(title,id)=>{const p=el('section',null,id);p.className='socialV2Panel';p.append(el('h3',title));return p};
const actionRow=(...items)=>{const d=el('div');d.className='socialV2Actions';d.append(...items);return d};
const errorText=r=>({RATE_LIMITED:t('申請の上限です。時間をおいてね。','Request limit reached. Try later.'),COOLDOWN:t('24時間後にもう一度試せます。','Try again after 24 hours.'),ALREADY_APPLIED:t('招待コードは登録済みです。','Invitation already applied.'),SELF_REFERRAL:t('自分のコードは使えません。','You cannot use your own code.'),INVALID_CODE:t('コードを確認してね。','Check the code.'),ALREADY_IN_BATTLE:t('すでに対戦中です。','A match is already active.'),CARD_NOT_OWNED:t('確認できるカードを選んでね。','Choose a verified card.'),EXPIRED:t('招待の期限が切れました。','The invitation has expired.')})[r?.reason]??t('確認できませんでした。通信を確認して再試行してね。','Unable to confirm. Check the connection and try again.');
async function rpc(name,args,id){
 if(!validOwner(id)||!navigator.onLine)return null;
 const client=window.db;if(!client?.auth?.getSession||!client?.rpc)return null;
 let timer;const controller=new AbortController();
 try{
 const work=(async()=>{
  const {data,error}=await client.auth.getSession(),session=data?.session;
  if(error||!session?.access_token||session.user?.id!==id||!validOwner(id)||controller.signal.aborted)return null;
  let q=client.rpc(name,args);
  // The vendored PostgREST builder supports setHeader. Pin the captured token
  // so a concurrent account switch never changes the actor of this request.
  if(typeof q?.setHeader!=='function')return null;
  q=q.setHeader('Authorization','Bearer '+session.access_token);
  if(typeof q.abortSignal==='function')q=q.abortSignal(controller.signal);
  const out=await q;
  if(!validOwner(id))return null;
  if(name==='get_social_overview'&&out?.error?.code==='PGRST202')return {ok:false,reason:'MISSING_RPC'};
  return !out?.error?out?.data:null;
 })();
 return await Promise.race([work,new Promise(resolve=>timer=setTimeout(()=>{controller.abort();resolve(null)},6000))]);
 }catch{return null}finally{clearTimeout(timer)}
}
function signal(available){
 const host=document.getElementById('mv86ProfileBody');
 let entry=document.getElementById('mvProfileFriendsEntry');
 if(available&&owner()&&host){
  if(!entry){
   entry=makeButton('',()=>void open('friends'),'mvProfileFriendsEntry');
   entry.className='btn';
   entry.style.minHeight='44px';
   entry.setAttribute('aria-haspopup','dialog');
   entry.setAttribute('aria-controls','mvSocialV2Dialog');
   const bio=document.getElementById('mv86Bio');
   if(bio?.parentElement===host)bio.after(entry);else host.prepend(entry);
  }
  entry.textContent=t('フレンド','Friends')+' ('+loaded.friends.length+')';
 }else entry?.remove();
 document.dispatchEvent(new CustomEvent('mushiverse:social-v2-availability',{detail:{available,count:available?loaded.friends.length:0,pendingCount:available?loaded.incoming.length+loaded.battle_invites.filter(x=>x?.status==='pending'&&x.receiver_id===owner()&&Date.parse(x.expires_at)>now()).length:0}}));
}
function enableTabs(){for(const b of tabbar?.children??[])b.disabled=false;}
function reset(){version++;requestEpoch++;clearTimeout(poll);clearInterval(clock);poll=clock=null;profile=null;loaded=null;inflight=null;activeOwner=null;searchResult=null;searchText='';referralDraft='';visibilityDraft=null;renderedFingerprint='';selectedInvite=null;busy=false;activeSession=false;battleAvailable=false;serverClock=NaN;legacyAllowed=false;body?.replaceChildren();msg('');if(dialog?.open)dialog.close();enableTabs();signal(false)}
async function probe(id=owner(),force=false){
 if(!validOwner(id))return false;
 if(activeOwner!==id){reset();activeOwner=id}
 if(inflight)return inflight;
 if(!force&&loaded&&activeSession)return true;
 if(!force&&inflight===null&&activeSession===false&&profile===false)return !legacyAllowed;
 const e=++version;
 const promise=(async()=>{const r=await rpc('get_social_overview',{},id);if(version!==e||!validOwner(id)||activeOwner!==id)return false;
  if(valid(r)){applyOverview(r);activeSession=true;legacyAllowed=false;signal(true);return true}
  // Once an authenticated account has confirmed V2 support, transient failure
  // must not reactivate legacy writes. Keep it unavailable until a fresh probe.
  loaded=null;profile=false;legacyAllowed=!activeSession&&r?.ok===false&&['UNAVAILABLE','MISSING_RPC'].includes(r.reason);signal(false);return !legacyAllowed;
 })();
 inflight=promise;const result=await promise;
 if(inflight===promise)inflight=null;
 return result;
}
// Legacy modules wait for this account-scoped capability decision. It is not
// an authorization bypass: every RPC independently verifies the current session.
window.mushiverseSocialV2=Object.freeze({activeFor:id=>activeSession&&validOwner(id)&&activeOwner===id?Promise.resolve(true):probe(id),available:()=>activeSession&&validOwner(activeOwner)&&!!loaded});
function schedule(){clearTimeout(poll);if(dialog?.open&&!document.hidden&&!busy&&view!=='cards')poll=setTimeout(()=>void quietRefresh(),45000)}
async function quietRefresh(){
 const id=activeOwner,e=requestEpoch,op=++operation;
 if(!current(id,e)||busy)return;
 const r=await rpc('get_social_overview',{},id);
 if(!current(id,e)||op!==operation)return;
 if(valid(r)){applyOverview(r);signal(true);if(!body.querySelector('input:focus,select:focus')&&renderedFingerprint!==fingerprint(view,r))render();msg('')}
 else msg(errorText(r));
 schedule()
}
function setBusy(on){busy=on;for(const n of dialog.querySelectorAll('button,input,select'))if(n.id!=='mvSocialV2Close')n.disabled=on||n.dataset.disabled==='true';if(on)clearTimeout(poll);else schedule()}
async function run(name,args,after){
 const id=activeOwner,e=requestEpoch;if(!current(id,e)||busy)return;
 ++operation;setBusy(true);msg(t('確認中…','Checking…'));
 const r=await rpc(name,args,id);
 if(!current(id,e))return;
 if(r?.ok!==true){setBusy(false);msg(errorText(r));return}
 if(after){try{await after(r)}catch{if(current(id,e))msg(errorText(null))}finally{if(current(id,e))setBusy(false)}return}
 const snapshot=await rpc('get_social_overview',{},id);
 if(!current(id,e))return;
 if(valid(snapshot)){applyOverview(snapshot);signal(true);searchResult=null;if(name==='submit_invite_code')referralDraft='';if(name==='update_presence_visibility')visibilityDraft=null;render();msg(t('更新しました。','Updated.'))}
 else {loaded=null;render();msg(errorText(snapshot))}
 setBusy(false)
}
async function copy(value,share=false){
 const id=activeOwner,e=requestEpoch;if(!current(id,e)||!value)return;
 try{
  if(share&&navigator.share)await navigator.share({title:'MUSHIVERSE',text:t('友達招待コード: ','Invitation code: ')+value+'\n'+'mushiverse://invite?code='+encodeURIComponent(value)});
  else if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(share?'mushiverse://invite?code='+encodeURIComponent(value):value);
  else throw new Error();
  if(current(id,e))msg(share?t('共有しました。','Shared.'):t('コピーしました。','Copied.'));
 }catch{if(current(id,e))msg(t('コードを長押ししてコピーできます。','Press and hold the code to copy.'))}
}
function codeInput(id,label,value=''){
 const wrap=el('label',label);wrap.htmlFor=id;const input=el('input',null,id);
 input.value=value;input.type='text';input.maxLength=8;input.autocomplete='off';input.autocapitalize='characters';input.spellcheck=false;input.placeholder='ABCD2345';wrap.append(input);
 return {wrap,input}
}
function presence(r){return ({online:t('オンライン','Online'),in_battle:t('対戦中','In battle'),offline:t('オフライン','Offline')})[r.presence]??t('オフライン','Offline')}
function displayName(r){return typeof r.display_name==='string'&&r.display_name.trim()?r.display_name.trim().slice(0,30):r.friend_code}
function person(title,r){const p=panel(title);p.append(el('strong',displayName(r)));if(displayName(r)!==r.friend_code)p.append(el('small',r.friend_code));return p}
function confirmBlock(id){if(confirm(t('この相手をブロックしますか？','Block this person?')))void run('block_user',{p_target_id:id})}
function friends(){
 const own=panel(t('自分のフレンドID','Your friend ID'));own.append(el('output',profile.friend_code,'mvSocialV2FriendCode'),makeButton(t('IDをコピー','Copy ID'),()=>copy(profile.friend_code)));body.append(own);
 const search=panel(t('フレンドIDを検索','Find a friend ID'));
 const {wrap,input}=codeInput('mvSocialV2SearchInput',t('8文字のID（完全一致）','Eight-character exact ID'),searchText);
 const result=el('div',null,'mvSocialV2SearchResult');
 const b=makeButton(t('検索する','Search'),()=>{const value=normalize(input.value);if(!CODE.test(value))return;searchText=value;void run('search_user_by_friend_code',{p_code:value},r=>{
  searchResult=rowValid(r.user)?r.user:null;render();msg(searchResult?t('IDが一致しました。','ID matched.'):t('一致するIDがありません。','No matching ID.'))
 })});
 const toggle=()=>{searchText=input.value;searchResult=null;result.replaceChildren();b.dataset.disabled=String(!CODE.test(normalize(input.value)));b.disabled=b.dataset.disabled==='true'};input.addEventListener('input',toggle);
 b.dataset.disabled=String(!CODE.test(normalize(input.value)));b.disabled=b.dataset.disabled==='true';
 search.append(wrap,b,result);if(searchResult&&searchResult.friend_code===normalize(input.value)){
  const p=person(t('検索結果','Result'),searchResult),code=searchResult.friend_code,id=searchResult.user_id;
  p.append(actionRow(makeButton(t('申請する','Send request'),()=>void run('send_friend_request',{p_target_code:code})),makeButton(t('ブロック','Block'),()=>confirmBlock(id))));result.append(p)
 }
 body.append(search);
 const visibility=panel(t('オンライン状態の公開範囲','Online visibility'));
 const select=el('select',null,'mvSocialV2Visibility');select.setAttribute('aria-label',t('オンライン状態の公開範囲','Online visibility'));
 for(const [v,label] of [['friends',t('フレンドのみ','Friends only')],['hidden',t('非公開（常にオフライン）','Hidden (always offline)')]]){const o=el('option',label);o.value=v;o.selected=(visibilityDraft??profile.presence_visibility)===v;select.append(o)}
 select.addEventListener('change',()=>{visibilityDraft=select.value});
 visibility.append(select,makeButton(t('保存する','Save'),()=>void run('update_presence_visibility',{p_visibility:select.value})));body.append(visibility);
 const list=panel(t('フレンド一覧','Friends')+' '+loaded.friends.length);
 for(const r of loaded.friends.filter(rowValid)){
  const card=person(presence(r),r);card.append(actionRow(
   battleAvailable?makeButton(t('対戦を申し込む','Invite to battle'),()=>chooseCards('send',r.user_id)):el('small',t('対戦は準備中','Battle in development')),
   makeButton(t('解除する','Remove'),()=>{if(confirm(t('フレンドを解除しますか？','Remove this friend?')))void run('remove_friend',{p_friend_id:r.user_id})}),
   makeButton(t('ブロック','Block'),()=>confirmBlock(r.user_id))));
  list.append(card)
 }
 if(!loaded.friends.length)list.append(el('p',t('フレンドはまだいません。','No friends yet.')));body.append(list);
 const blocked=panel(t('ブロックした相手','Blocked users'));
 for(const r of loaded.blocked.filter(x=>UUID.test(x?.user_id??''))){const p=el('div',CODE.test(r.friend_code??'')?r.friend_code:t('ブロック中','Blocked'));p.append(makeButton(t('ブロック解除','Unblock'),()=>void run('unblock_user',{p_target_id:r.user_id})));blocked.append(p)}
 if(!loaded.blocked.length)blocked.append(el('p',t('ブロック中の相手はいません。','No blocked users.')));body.append(blocked)
}
function requests(){
 for(const [k,title] of [['incoming',t('届いたフレンド申請','Incoming requests')],['outgoing',t('送ったフレンド申請','Sent requests')]]){
  const p=panel(title+' '+loaded[k].length);
  for(const r of loaded[k].filter(x=>rowValid(x)&&UUID.test(x.id??''))){
   const c=person(title,r),act=action=>void run('respond_friend_request',{p_id:r.id,p_action:action});
   c.append(k==='incoming'?actionRow(makeButton(t('承認する','Accept'),()=>act('accept')),makeButton(t('拒否する','Decline'),()=>act('reject'))):makeButton(t('取り消す','Cancel'),()=>act('cancel')));p.append(c)
  }
  if(!loaded[k].length)p.append(el('p',t('申請はありません。','No requests.')));body.append(p)
 }
 const p=panel(t('対戦招待','Battle invitations'));
 for(const r of loaded.battle_invites.filter(x=>UUID.test(x?.id??'')&&['pending','accepted'].includes(x.status))){
  const out=r.sender_id===activeOwner,inc=r.receiver_id===activeOwner;if(!out&&!inc)continue;
  const c=el('div');const seconds=Math.max(0,Math.ceil((Date.parse(r.expires_at)-now())/1000));
  c.append(el('strong',out?t('送った対戦招待','Sent battle invite'):t('届いた対戦招待','Incoming battle invite')));
  if(r.status==='accepted'&&UUID.test(r.room_id??r.roomId??'')){
   c.append(makeButton(t('対戦へ戻る','Return to battle'),()=>handoff(r.room_id??r.roomId)));p.append(c);continue
  }
  if(!Number.isFinite(seconds)||seconds<=0){c.append(el('p',t('期限切れ','Expired')));p.append(c);continue}
  const countdown=el('p',t('残り ','Time ')+seconds+t(' 秒','s'));
  countdown.dataset.expires=r.expires_at;c.append(countdown);
  const controls=actionRow();
  if(!out&&battleAvailable)controls.append(makeButton(t('承認して対戦','Accept and battle'),()=>{if(Date.parse(r.expires_at)>now())chooseCards('accept',r.id)}));
  controls.append(makeButton(out?t('取り消す','Cancel'):t('辞退する','Decline'),()=>void run('respond_battle_invite',{p_invite_id:r.id,p_action:out?'cancel':'decline',p_card_id:null})));
  for(const child of controls.children)child.dataset.inviteExpires=r.expires_at;c.append(controls);p.append(c)
 }
 if(!loaded.battle_invites.length)p.append(el('p',t('対戦招待はありません。','No battle invitations.')));body.append(p);
 // Display only; the authoritative server decides expiry. No client state
 // transition, rating update or payout on a countdown reaching zero.
 clearInterval(clock);clock=setInterval(()=>{
  for(const n of p.querySelectorAll('[data-expires]')){const v=Math.max(0,Math.ceil((Date.parse(n.dataset.expires)-now())/1000));n.textContent=v>0?t('残り ','Time ')+v+t(' 秒','s'):t('期限切れ','Expired')}
  for(const n of p.querySelectorAll('[data-invite-expires]'))if(Date.parse(n.dataset.inviteExpires)<=now()){n.dataset.disabled='true';n.disabled=true}
 },1000)
}
function handoff(roomId){
 if(!UUID.test(roomId)||!battleAvailable)return;
 close();document.dispatchEvent(new CustomEvent('mushiverse:online-room-open-private',{detail:{roomId}}))
}
async function chooseCards(mode,id){
 if(!battleAvailable||busy)return;
 selectedInvite={mode,id};view='cards';render();
 const actor=activeOwner,e=requestEpoch;++operation;setBusy(true);
 const r=await rpc('battle_private_lobby_v2',{p_action:'cards',p_card:null,p_code:null},actor);
 if(!current(actor,e)||selectedInvite?.id!==id)return;
 if(r?.ok!==true||!Array.isArray(r.cards)){setBusy(false);msg(errorText(r));return}
 const cards=body.querySelector('#mvSocialV2Cards');
 if(!cards){setBusy(false);return}
 let useAlba=false;
 if(r.albaAssistEligible===true){
  const assist=makeButton('',()=>{useAlba=!useAlba;renderAssist()});
  function renderAssist(){assist.setAttribute('aria-pressed',String(useAlba));assist.textContent=useAlba?t('アルバセラフ 助っ人：使う（攻撃×2・防御×3）','Alba Seraph assist: ON (ATK ×2 · DEF ×3)'):t('アルバセラフ 助っ人：使わない','Alba Seraph assist: OFF')}
  assist.id='mvOnlineAlbaAssist';renderAssist();cards.before(assist);
 }
 for(const c of r.cards){
  if(!Number.isInteger(c.card_id)||c.card_id<1||c.card_id>100||!['N','R','SR','SSR'].includes(c.rarity)||!Number.isInteger(c.copies)||c.copies<1)continue;
  const info=window.mushiverseClassicCard?.('mv-classic-'+String(c.card_id).padStart(3,'0'));if(!info?.name)continue;
  const b=makeButton(info.name+' · '+c.rarity+' ×'+c.copies,()=>void run(mode==='send'?'invite_friend_to_battle':'respond_battle_invite',mode==='send'?{p_friend_id:id,p_card_id:useAlba?-c.card_id:c.card_id}:{p_invite_id:id,p_action:'accept',p_card_id:useAlba?-c.card_id:c.card_id},async out=>{
    if(out.status==='accepted'&&UUID.test(out.roomId??'')){handoff(out.roomId);return}
    if(out.status==='pending'&&UUID.test(out.inviteId??'')){view='requests';selectedInvite=null;const snapshot=await rpc('get_social_overview',{},actor);if(!current(actor,e))return;
     if(valid(snapshot)){applyOverview(snapshot);signal(true);render();msg(t('対戦招待を送信しました。','Battle invite sent.'))}else msg(errorText(snapshot));return}
    msg(errorText(out));
   }));
   try{const a=window.mushiverseCardArt?.(info.name,c.rarity,true);if(a instanceof HTMLElement)b.prepend(a)}catch{}
   cards.append(b)
 }
 if(!cards.children.length)cards.append(el('p',t('確認済みカードがありません。','No verified cards.')));setBusy(false)
}
function referral(){
 const p=panel(t('自分の招待コード','Your invitation code'));
 p.append(el('output',profile.invite_code,'mvSocialV2InviteCode'),actionRow(makeButton(t('コピー','Copy'),()=>copy(profile.invite_code)),makeButton(t('共有','Share'),()=>copy(profile.invite_code,true))));
 body.append(p);
 const r=loaded.referral,progress=panel(t('今月の招待記録（報酬枠）','Monthly invitation records'));
 const meter=el('progress');meter.max=10;meter.value=r.monthly_count;meter.setAttribute('aria-label',t('月間招待成功件数','Monthly successful invites'));
 progress.append(el('strong',r.monthly_count+' / 10','mvSocialV2InviteProgress'),meter,el('p',t('条件成立で双方50無料ムシコインの予定。現在は確認・記録のみで自動付与は停止中です。','50 free Mushi Coins per eligible person are planned. Automatic payout is currently disabled.')));body.append(progress);
 const entry=panel(t('招待コードを登録','Apply invitation code'));
 if(r.applied){entry.append(el('p',r.reward_status==='capped'?t('月間上限に達したため付与対象外です。','Monthly cap reached; not eligible for payout.'):t('登録済みです。追加のコイン付与は行っていません。','Already registered. No extra coins granted.')))}
 else{
  const {wrap,input}=codeInput('mvSocialV2ReferralInput',t('8文字の招待コード','Eight-character invitation code'),referralDraft);
  const form=el('form');const b=el('button',t('登録する','Register'),'mvSocialV2Register');b.type='submit';b.dataset.disabled='true';b.disabled=true;
  const syncDraft=()=>{referralDraft=input.value;b.dataset.disabled=String(!CODE.test(normalize(input.value))||normalize(input.value)===profile.invite_code);b.disabled=b.dataset.disabled==='true'};
  input.addEventListener('input',syncDraft);syncDraft();
  form.addEventListener('submit',event=>{event.preventDefault();const code=normalize(input.value);if(!busy&&CODE.test(code)&&code!==profile.invite_code)void run('submit_invite_code',{p_invite_code:code})});
  form.append(wrap,b);entry.append(form)
 }
 body.append(entry,makeButton(t('あとで入力する','Enter later'),close,'mvSocialV2Skip'))
}
function render(){
 clearInterval(clock);body.replaceChildren();renderedFingerprint=fingerprint(view,loaded);
 for(const b of tabbar.children){b.setAttribute('aria-pressed',String(b.dataset.view===view));b.classList.toggle('selected',b.dataset.view===view)}
 if(!valid(loaded)){body.append(el('p',t('現在確認できません。','Currently unavailable.')),makeButton(t('再確認','Retry'),()=>void open(view)));return}
 if(view==='friends')friends();else if(view==='requests')requests();else if(view==='referral')referral();else if(view==='cards')body.append(el('h3',t('戦うカードを1枚選ぶ','Choose one card')),el('div',null,'mvSocialV2Cards'),makeButton(t('戻る','Back'),()=>{view='requests';selectedInvite=null;render()}));
 body.append(makeButton(t('更新','Refresh'),()=>void refreshOpen(),'mvSocialV2Refresh'));schedule()
}
async function refreshOpen(){const id=activeOwner,e=requestEpoch;if(!current(id,e)||busy)return;
 ++operation;setBusy(true);const r=await rpc('get_social_overview',{},id);if(!current(id,e))return;
 if(valid(r)){applyOverview(r);signal(true);render();msg('')}else{loaded=null;signal(false);render();msg(errorText(r))}setBusy(false)}
function close(){requestEpoch++;clearTimeout(poll);clearInterval(clock);busy=false;searchResult=null;searchText='';referralDraft='';visibilityDraft=null;renderedFingerprint='';selectedInvite=null;body?.replaceChildren();msg('');if(dialog?.open)dialog.close();enableTabs()}
async function open(next='friends'){
 const id=owner();if(!id)return;
 if(!(await probe(id,true))||!validOwner(id)||activeOwner!==id||!loaded)return;
 if(!dialog.open){requestEpoch++;enableTabs();dialog.showModal()}
 view=next==='incoming'?'requests':next==='invite'?'referral':['friends','requests','referral'].includes(next)?next:'friends';render()
}
function mount(){
 if(dialog||!document.body)return;
 dialog=el('dialog',null,'mvSocialV2Dialog');dialog.setAttribute('aria-labelledby','mvSocialV2Title');
 const header=el('div');header.className='socialV2Title';const img=el('img');img.src='assets/battle-icon-192.png';img.alt='';img.width=36;img.height=36;
 const heading=el('h2',t('フレンド','Friends'),'mvSocialV2Title');
 header.append(img,heading,makeButton(t('閉じる','Close'),close,'mvSocialV2Close'));
 tabbar=el('nav');tabbar.setAttribute('aria-label',t('フレンドメニュー','Friend menu'));tabbar.className='socialV2Tabs';
 for(const [v,label] of [['friends',t('フレンド','Friends')],['requests',t('申請・通知','Requests')],['referral',t('友達招待','Invite')]]){
  const b=makeButton(label,()=>{view=v;selectedInvite=null;render()});b.dataset.view=v;tabbar.append(b)
 }
 notice=el('p',null,'mvSocialV2Status');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');body=el('div',null,'mvSocialV2Body');
 dialog.append(header,tabbar,notice,body);document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 document.addEventListener('mushiverse:friends-open',e=>{if(activeSession)void open(e.detail?.view)});
 document.addEventListener('mushiverse:social-v2-open',e=>void open(e.detail?.view));
 document.addEventListener('mushiverse:online-room-availability',e=>{battleAvailable=e.detail?.privateAvailable===true;if(dialog.open&&!busy&&['friends','requests'].includes(view)&&!body.querySelector('input:focus,select:focus'))render()});
 document.addEventListener('mushiverse:first-tutorial-complete',async e=>{
  const id=e.detail?.owner;if(id!==owner()||firstSeen.has(id))return;
  if(await probe(id)&&validOwner(id)&&loaded&&!loaded.referral.applied){firstSeen.add(id);void open('referral')}
 });
 const update=()=>{const id=owner();if(id!==activeOwner)reset();if(id)void probe(id,true)};
 document.addEventListener('mushiverse:profile-account',update);
 document.addEventListener('mushiverse:home-opened',()=>{if(!dialog.open&&owner())void probe(owner(),true)});
 window.addEventListener('online',()=>{if(dialog.open)void refreshOpen();else update()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(poll);return}if(dialog.open)void refreshOpen();else if(owner())void probe(owner(),true)});
 let previous=kids();new MutationObserver(()=>{const next=kids();if(previous!==next){previous=next;update()}}).observe(document.body,{attributes:true,attributeFilter:['class']});
 update()
}
document.addEventListener('DOMContentLoaded',mount,{once:true});if(document.readyState!=='loading')mount()
})();
