// MUSHIVERSE referral UI. No client-side reward credit, no user-ID/amount
// sent to the reward API. Local storage holds invitation UI *seen* only.
(()=>{
'use strict';
const KEY='mushiverse-referral-offer-v1:user:';
const CODE=/^MV-[0-9A-F]{20}$/;
const owner=()=>window.user?.id??null;
const kids=()=>{try{return document.body.classList.contains('mv128Kids')||localStorage.getItem('mushiverse-display-mode-v1')==='kids'}catch{return true}};
const ja=()=>typeof globalPreferredLanguage!=='function'||globalPreferredLanguage()==='ja';
const t=(a,b)=>ja()?a:b;
const by=id=>document.getElementById(id);
const make=(tag,id,label)=>{const e=document.createElement(tag);if(id)e.id=id;if(label)e.textContent=label;return e};
const button=(id,label,fn)=>{const e=make('button',id,label);e.type='button';e.addEventListener('click',fn);return e};
const normal=raw=>{let value=String(raw??'').trim().toUpperCase();if(/^[0-9A-F]{20}$/.test(value))value='MV-'+value;return CODE.test(value)?value:null};
const reasonText=reason=>({
 unavailable:t('招待機能は現在利用できません。あとで再確認できます。','Referrals are not available currently. Try again later.'),
 upgrade_required:t('アプリを更新してから招待機能をご利用ください。','Update the app to use referrals.'),
 social_v2_active:t('招待コードはホームの招待メニューで入力できます。','Enter your invitation code from the Home invite menu.'),
 verification_required:t('ログインとメール確認が必要です。','Sign in and verify your email first.'),
 verification_changed:t('メールが変更されたため招待機能を確認できません。','Referral identity needs review after an email change.'),
 already_used_identity:t('この確認済みメールではすでに登録されています。','This verified email is already registered.'),
 new_account_only:t('招待コードの利用は新規アカウントが対象です。','Only newly eligible accounts can redeem a referral.'),
 tutorial_required:t('チュートリアルをクリアしてから招待コードを入力してね。','Finish the tutorial before redeeming a referral.'),
 invalid_request:t('招待コードの形式を確認してください。','Check the referral code format.'),
 invalid_code:t('招待コードが見つかりません。','Referral code not found.'),
 self_referral:t('自分の招待コードは使えません。','You cannot use your own code.'),
 rate_limited:t('確認回数の上限です。時間をおいて再確認してください。','Too many attempts. Try again later.'),
 inviter_daily_limit:t('招待者の本日の受付上限です。明日再確認してください。','Inviter has reached the daily limit. Try tomorrow.'),
 inviter_monthly_limit:t('招待者は今月の招待報酬の上限（10人）に達しました。来月再確認してください。','The inviter has reached this month’s limit of 10 rewards. Try next month.')
}[reason]??t('通信できません。あとで再確認してください。','Unable to connect. Try again later.'));
let panel,homeCard,dialog,heading,description,firstHint,form,entry,claim,retry,skip,msg,ownCode,makeCode,copy,openOwner=null,origin='home',epoch=0,homeEpoch=0,busy=false,eligible=false,active=false,closing=false,protocol=1;
function unavailable(reason='unavailable'){return {ok:false,reason}}
function valid(id,version){return !!dialog?.open&&openOwner===id&&owner()===id&&epoch===version&&!kids()}
async function request(action,code,id,requestedProtocol=1){
 if(!id||owner()!==id||kids())return unavailable('verification_required');
 // Keep the existing mutually exclusive Social V2 / legacy reward route.
 // Never call the legacy reward endpoint when V2 owns this account.
 try{if(await window.mushiverseSocialV2?.activeFor(id))return unavailable('social_v2_active');}catch{return unavailable();}
 if(owner()!==id||kids())return unavailable('verification_required');
 const client=window.db;
 if(!client?.auth?.getSession||!client?.functions?.invoke)return unavailable();
 let timer;
 try{
  const work=(async()=>{
   const {data,error}=await client.auth.getSession(),session=data?.session;
   if(error||!session?.access_token||session.user?.id!==id||owner()!==id)return unavailable('verification_required');
   const body=action==='claim'?{action,code}:{action};
   const invoke=payload=>client.functions.invoke('referral-rewards',{body:payload,headers:{Authorization:'Bearer '+session.access_token}});
   const first=await invoke(requestedProtocol===2?{...body,protocol:2}:body);
   if(owner()!==id)return unavailable();
   let {data:result,error:failure}=first;
   // Only negotiate on a read-only status. Never retry a claim with another
   // protocol/amount, even on errors. Older servers remain 50-compatible.
   if(action==='status'&&requestedProtocol===1&&!failure&&result?.ok===false&&result.reason==='upgrade_required'&&result.protocol===2){
    ({data:result,error:failure}=await invoke({action,protocol:2}));
    if(owner()!==id)return unavailable();
    if(!failure&&result?.ok===true&&(result.protocol!==2||result.offerReward!==100))return unavailable();
   }
   if(failure||!result||typeof result.ok!=='boolean')return unavailable();
   return result;
  })();
  return await Promise.race([work,new Promise(resolve=>{timer=setTimeout(()=>resolve(unavailable()),6000)})]);
 }catch{return unavailable()}finally{clearTimeout(timer)}
}
function paintControls(){
 const canClaim=active&&eligible&&!busy;
 entry.disabled=!canClaim;claim.disabled=!canClaim||!normal(entry.value);
 retry.disabled=busy;makeCode.disabled=!active||busy;copy.disabled=busy||!CODE.test(ownCode.textContent);
 skip.disabled=closing; // Slow status/claim requests must not block a deliberate skip.
}
function setBusy(value){busy=value;paintControls()}
function setStatus(value){msg.textContent=value}
function resetState(){
 active=false;eligible=false;busy=false;protocol=1;entry.value='';ownCode.textContent='';setStatus('');paintControls()
}
function usable(result){return result.ok===true&&typeof result.eligible==='boolean'&&typeof result.claimed==='boolean'&&((result.protocol===2&&result.offerReward===100)||(result.protocol===undefined&&result.offerReward===undefined))}
function applyStatus(result){
 active=usable(result);
 protocol=active&&result.protocol===2?2:1;
 eligible=active&&result.eligible&&!result.claimed;
 description.textContent=active?(protocol===2?t('招待コードを入力すると、条件を満たした場合に双方へ100無料ムシコインを付与します。あとでホームからも入力できます。','Eligible referrals grant 100 free Mushi Coins to each person. You can also enter a code later from Home.'):t('招待コードを入力すると、条件を満たした場合に双方へ50無料ムシコインを付与します。今はスキップして、あとでホームから入力できます。','Eligible referrals grant 50 free Mushi Coins to each person. You can skip and enter a code later from Home.')):t('招待報酬の利用状況を確認します。今はスキップして、あとでホームから入力できます。','Check referral reward availability. You can skip and enter a code later from Home.');
 if(active){
  ownCode.textContent=typeof result.code==='string'&&CODE.test(result.code)?result.code:'';
  if(result.claimed)setStatus(t('招待報酬は受け取り済みです。','Referral reward already received.'));
  else if(eligible)setStatus(t('招待コードを入力できます。','Enter your invitation code.'));
  else setStatus(reasonText('new_account_only'));
 }else setStatus(reasonText(result.reason));
 paintControls()
}
async function reload(){
 const id=openOwner,version=epoch;if(!valid(id,version)||busy||closing)return;
 setBusy(true);setStatus(t('招待機能を確認しています…','Checking referral availability…'));
 const result=await request('status',null,id);
 if(!valid(id,version))return;
 setBusy(false);applyStatus(result)
}
function show(id,from,result){
 if(!dialog||owner()!==id||kids()||dialog.open||document.querySelector('dialog[open]:not(#mvReferralDialog)'))return false;
 openOwner=id;origin=from;closing=false;epoch++;resetState();
 heading.textContent=from==='first'?t('チュートリアル完了！','Tutorial complete!'):t('友達招待ボーナス！','Friend referral bonus!');
 firstHint.hidden=from!=='first';
 firstHint.textContent=t('招待コードは任意です。ホームではお知らせに新規プレゼントがあるとき、ベルから確認できます。','An invite code is optional. When a new player gift is available, check the bell on Home.');
 description.textContent=t('招待報酬の利用状況を確認します。今はスキップして、あとでホームから入力できます。','Check referral reward availability. You can skip and enter a code later from Home.');
 skip.textContent=from==='first'?t('あとで入力する','Enter later'):t('閉じる','Close');
 makeCode.hidden=copy.hidden=ownCode.hidden=from==='first';
 try{if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
 catch{openOwner=null;return false;}
 if(!dialog.open){openOwner=null;return false;}
 if(result)applyStatus(result);else void reload();
 // Do not pop the iPhone keyboard until the user taps the code field.
 heading.focus({preventScroll:true});return true;
}
async function close(goHome=false){
 if(!dialog?.open)return;
 const first=origin==='first',completedOwner=first&&goHome?openOwner:null;
 if(first&&goHome){
  if(closing)return;
  const id=openOwner,version=++epoch;
  // Invalidate outstanding UI requests; their server-side idempotent receipt
  // remains authoritative even if the user leaves before observing it.
  closing=true;setBusy(true);
  try{
   if(await window.mushiverseFinishInvite?.(id)!==true)throw Error();
  }catch{if(valid(id,version)){closing=false;setBusy(false);setStatus(reasonText('offline'));}return;}
  if(!valid(id,version))return;
 }
 epoch++;closing=false;openOwner=null;resetState();
 if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');
 if(goHome){document.querySelector('nav [data-tab="profile"]')?.click();panel?.focus({preventScroll:true});
  // Only an authoritative, successfully completed first invite step can guide Home.
  if(completedOwner&&owner()===completedOwner)document.dispatchEvent(new CustomEvent('mushiverse:onboarding-home-ready',{detail:{owner:completedOwner}}));
 }
 else if(!first)panel?.focus({preventScroll:true})
}
async function checkHome(){
 const id=owner(),version=++homeEpoch;
 if(!homeCard)return null;
 // A completed onboarding receipt preserves the promised "enter later"
 // route even if the referral service is off or temporarily unreachable.
 const deferred=()=>window.mushiverseFirstPartnerState?.(id)?.stage==='home';
 homeCard.hidden=!(id&&!kids()&&deferred());
 if(!id||kids())return null;
 const result=await request('status',null,id);
 if(version!==homeEpoch||owner()!==id||kids())return null;
 homeCard.hidden=result.reason==='social_v2_active'||(!usable(result)&&!deferred());
 return usable(result)?result:null
}
function openHome(){
 const id=owner();
 if(!id||kids()||homeCard.hidden)return;
 // Show immediately; status controls the actual input and retry.
 show(id,'home');
}
// Authoritative onboarding stage, not a local "seen" flag, determines if an
// invitation is still due. A blocked dialog must not consume the offer.
// The caller can retry on home/online/dialog-close events; no network wait
// before displaying the optional offer.
async function offerFirst(id){
 if(typeof id!=='string'||owner()!==id||kids()||!dialog)return false;
 const partner=window.mushiverseFirstPartnerState?.(id);
 if(window.mushiverseFirstPartnerState&&partner?.stage!=='invite')return false;
 if(dialog.open)return openOwner===id&&origin==='first';
 return show(id,'first');
}
window.mushiverseOfferFirstReferral=offerFirst;
function openFirst(event){void offerFirst(event.detail?.owner);}
async function submit(event){
 event.preventDefault();const id=openOwner,version=epoch,value=normal(entry.value);
 if(!valid(id,version)||busy||!eligible||!value)return;
 setBusy(true);setStatus(t('確認しています…','Checking…'));
 const chosenProtocol=protocol;
 const result=await request('claim',value,id,chosenProtocol);
 if(!valid(id,version))return;
 setBusy(false);
 if(result.ok===true&&result.claimed===true&&(result.reward===50||result.reward===100)&&typeof result.replayed==='boolean'&&(chosenProtocol===2?(result.reward===100||result.replayed===true&&result.reward===50):result.reward===50)){
  eligible=false;entry.value='';
  setStatus(result.replayed?t('すでに受け取り済みです。追加付与はありません。','Already received. No extra credit.'):t(`${result.reward}無料ムシコインを受け取りました！招待者にも${result.reward}付与されました。`,`${result.reward} free Mushi Coins received! Your inviter received ${result.reward} too.`));
  skip.textContent=t('ホームへ','Go to Home');paintControls();
  // Read the authoritative earned/paid wallet anew. Never alter it locally.
  document.dispatchEvent(new Event('mushiverse:shop-closed'));
 }else{setStatus(reasonText(result.reason));paintControls()}
}
async function own(){
 const id=openOwner,version=epoch;if(!valid(id,version)||busy||!active)return;
 setBusy(true);setStatus(t('自分のコードを確認しています…','Checking your code…'));
 const data=await request('get_code',null,id,protocol);
 if(!valid(id,version))return;
 setBusy(false);
 if(data.ok===true&&typeof data.code==='string'&&CODE.test(data.code)){ownCode.textContent=data.code;setStatus(t('自分の招待コードです。','Your referral code.'));}else setStatus(reasonText(data.reason));
 paintControls()
}
async function copyCode(){
 const id=openOwner,version=epoch,value=ownCode.textContent;if(!valid(id,version)||busy||!CODE.test(value))return;
 try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(value);if(valid(id,version))setStatus(t('コピーしました。','Copied.'))}
 catch{if(valid(id,version))setStatus(t('表示されたコードを長押ししてコピーしてください。','Press and hold the displayed code to copy it.'))}
}
function mount(){
 if(by('mvReferralHome'))return;
 const home=by('mv86ProfileBody');if(!home)return;
 const card=homeCard=make('section','mvReferralHome'),homeStatus=make('p','mvReferralHomeStatus');card.hidden=true;
 panel=button('mvReferralHomeOpen',t('友達招待・無料報酬','Friend referral & free rewards'),openHome);
 homeStatus.setAttribute('role','status');card.append(panel,homeStatus);
 const stats=by('mv86Stats');if(stats?.parentElement===home)stats.after(card);else home.append(card);
 dialog=make('dialog','mvReferralDialog');dialog.setAttribute('aria-labelledby','mvReferralTitle');dialog.setAttribute('aria-describedby','mvReferralDescription');
 heading=make('h2','mvReferralTitle');heading.tabIndex=-1;
 description=make('p','mvReferralDescription');firstHint=make('p','mvReferralFirstHint');firstHint.hidden=true;form=make('form','mvReferralForm');
 const label=make('label',null,t('招待コード','Referral code'));label.htmlFor='mvReferralCode';
 entry=make('input','mvReferralCode');entry.type='text';entry.autocomplete='off';entry.autocapitalize='characters';entry.spellcheck=false;entry.maxLength=24;entry.placeholder='MV-…';entry.setAttribute('aria-describedby','mvReferralStatus');
 claim=make('button','mvReferralClaim',t('確認する','Confirm'));claim.type='submit';claim.disabled=true;
 retry=button('mvReferralRetry',t('もう一度確認','Check again'),reload);skip=button('mvReferralSkip',t('あとで入力する','Enter later'),()=>close(true));
 msg=make('p','mvReferralStatus');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
 ownCode=make('output','mvReferralOwn');ownCode.setAttribute('aria-label',t('自分の招待コード','Your referral code'));
 makeCode=button('mvReferralMake',t('自分の招待コードを表示','Show my code'),own);copy=button('mvReferralCopy',t('コピーする','Copy'),copyCode);
 form.append(label,entry,claim,msg);dialog.append(heading,description,firstHint,form,makeCode,ownCode,copy,retry,skip);document.body.append(dialog);
 entry.addEventListener('input',paintControls);form.addEventListener('submit',submit);
 dialog.addEventListener('cancel',event=>{event.preventDefault();close(true)});
 document.addEventListener('mushiverse:first-tutorial-complete',openFirst);
 document.addEventListener('mushiverse:profile-account',()=>{if(dialog.open&&owner()!==openOwner)close(false);homeStatus.textContent='';void checkHome()});
 window.addEventListener('online',()=>{void checkHome();if(dialog?.open)void reload();});
 document.addEventListener('mushiverse:home-opened',()=>{if(card.hidden&&!dialog.open)void checkHome()});
 let lastKids;
 const mode=()=>{const next=kids();if(lastKids===next)return;lastKids=next;if(next&&dialog.open)close(false);void checkHome()};
 mode();if(typeof MutationObserver==='function')new MutationObserver(mode).observe(document.body,{attributes:true,attributeFilter:['class']});
 if(typeof localStorage==='undefined')return;
 resetState()
}
// A deferred script runs at readyState=interactive before older DOMContentLoaded
// listeners construct the profile card. Register the listener even then.
document.addEventListener('DOMContentLoaded',mount,{once:true});
if(document.readyState!=='loading')mount();
})();
