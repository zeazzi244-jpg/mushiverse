// Server-confirmed mutual friendships only. No legacy follow, local relationship or wallet writes.
(()=>{
'use strict';
const owner=()=>window.user?.id??null;
const kids=()=>{try{return document.body.classList.contains('mv128Kids')||localStorage.getItem('mushiverse-display-mode-v1')==='kids'}catch{return true}};
const code=/^MF-[A-F0-9]{32}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ja=()=>typeof globalPreferredLanguage!=='function'||globalPreferredLanguage()==='ja',t=(a,b)=>ja()?a:b;
let duelAvailable=false;let dialog,status,content,openOwner=null,available=false,sequence=0,busy=false,state=null;
function node(tag,text,id){const n=document.createElement(tag);if(text)n.textContent=text;if(id)n.id=id;return n}
function button(text,fn,id){const b=node('button',text,id);b.type='button';b.addEventListener('click',fn);return b}
function signal(result=null){
 available=valid(result);
 document.dispatchEvent(new CustomEvent('mushiverse:friends-availability',{detail:{available,count:available?result.count:0,pendingCount:available?result.pending:0}}));
}
function valid(r){return r?.ok===true&&typeof r.joined==='boolean'&&(r.code===null||code.test(r.code))&&Number.isSafeInteger(r.count)&&r.count>=0&&Number.isSafeInteger(r.pending)&&r.pending>=0&&Array.isArray(r.rows)}
async function api(action,value,id){
 if(!id||owner()!==id||kids())return null;
 if(await window.mushiverseSocialV2?.activeFor(id))return null;
 if(owner()!==id||kids())return null;
 const db=window.db;let timer;
 try{const work=(async()=>{
   const {data,error}=await db.auth.getSession(),session=data?.session;
   if(error||owner()!==id||session?.user?.id!==id||!session.access_token)return null;
   const body=(action==='request'||action==='search')?{action,code:value}:value?{action,pair:value}:{action};
   const response=await db.functions.invoke('mutual-friends',{body,headers:{Authorization:'Bearer '+session.access_token}});
   return owner()===id&&!kids()&&!response.error?response.data:null;
   })();return await Promise.race([work,new Promise(resolve=>timer=setTimeout(()=>resolve(null),6000))]);
 }catch{return null}finally{clearTimeout(timer)}
}
function close(){sequence++;openOwner=null;busy=false;state=null;content?.replaceChildren();if(dialog?.open)dialog.close()}
async function refresh(){
 if(dialog?.open)return;
 const id=owner(),seq=++sequence;signal();
 if(!id||kids())return;
 const r=await api('status',null,id);
 if(sequence===seq&&owner()===id&&!kids())signal(r)
}
async function transact(action,value){
 if(busy||!dialog.open||owner()!==openOwner||kids())return;
 const id=openOwner,seq=++sequence;busy=true;for(const el of content.querySelectorAll('button,input'))el.disabled=true;
 status.textContent=t('確認中…','Checking…');
 const result=await api(action,value,id);
 if(sequence!==seq||owner()!==id||!dialog.open||kids())return;
 busy=false;
 if(action==='search'&&result?.ok===true&&result.found===true&&state){
  render();const input=document.getElementById('mvFriendsInput');input.value=value;input.dispatchEvent(new Event('input'));
  document.getElementById('mvFriendsApply').disabled=false;
  status.textContent=t('コードが一致しました。この相手に申請を送りますか？','Code matched. Send this friend a request?');
 }else if(valid(result)){state=result;signal(result);render();status.textContent=t('更新しました。','Updated.');}
 else {
  if(action==='status'){state=null;signal();render()}
  else if(state)render();
  status.textContent=({self:t('自分には申請できません。','You cannot request yourself.'),exists:t('申請中またはフレンドです。','Already requested or friends.'),invalid:t('操作できません。コードまたは状態を確認してください。','Request unavailable. Check code or status.'),rate_limited:t('時間をおいてお試しください。','Try again later.')})[result?.reason]??t('現在接続できません。','Currently unavailable.');
 }
}
function render(){
 content.replaceChildren();
 if(!state){content.append(button(t('再確認','Retry'),()=>transact('status',null)));return}
 if(!state.joined){
  content.append(node('p',t('参加すると共有用コードを発行します。承認するまでフレンドにはなりません。プロフィールや連絡先は公開しません。','Join to receive a shareable code. Friendship requires approval. No contact details or profile are published.')),button(t('参加する','Join'),()=>transact('join',null),'mvFriendsJoin'));return;
 }
 if(duelAvailable)content.append(button(t('フレンド対戦の申請','Friend duel requests'),()=>document.dispatchEvent(new CustomEvent('mushiverse:friend-duel-open')),'mvFriendsDuelList'));
 content.append(node('p',t('フレンド '+state.count+'人・届いた申請 '+state.pending+'件','Friends '+state.count+' · Requests '+state.pending),'mvFriendsCounts'));
 content.append(node('p',t('自分のフレンドコード（知っている相手だけに共有）','My friend code (share with people you know)')));
 const own=node('output',state.code,'mvFriendsCode');content.append(own,button(t('コピー','Copy'),async()=>{try{await navigator.clipboard.writeText(state.code)}catch{status.textContent=t('コードを長押ししてコピーしてください。','Press and hold to copy.')}}));
 const label=node('label',t('相手のフレンドコード','Friend code'));label.htmlFor='mvFriendsInput';
 const input=node('input',null,'mvFriendsInput');input.type='text';input.maxLength=35;input.autocomplete='off';input.spellcheck=false;input.autocapitalize='characters';
 const apply=button(t('申請を送る','Send request'),()=>{const value=input.value.trim().toUpperCase();if(code.test(value))void transact('request',value)},'mvFriendsApply');apply.disabled=true;
 const search=button(t('IDを検索','Find ID'),()=>{const value=input.value.trim().toUpperCase();if(code.test(value))void transact('search',value)},'mvFriendsSearch');search.disabled=true;
 input.addEventListener('input',()=>{apply.disabled=true;search.disabled=!code.test(input.value.trim().toUpperCase())});content.append(label,input,search,apply);
 for(const row of state.rows){
  if(!uuid.test(row.id)||!['incoming','outgoing'].includes(row.direction)||!['pending','accepted','blocked'].includes(row.state))continue;
  const card=node('section'),title=row.state==='accepted'?t('フレンド','Friend'):row.state==='blocked'?t('ブロック中','Blocked'):row.direction==='incoming'?t('届いた申請','Incoming request'):t('送った申請','Sent request');
  card.append(node('strong',title+' · '+row.id.slice(0,8)));
  const add=(label,action)=>card.append(button(label,()=>transact(action,row.id)));
  if(row.state==='pending'&&row.direction==='incoming'){add(t('承認する','Accept'),'accept');add(t('断る','Decline'),'reject')}
  if(row.state==='pending'&&row.direction==='outgoing')add(t('取り消す','Cancel request'),'cancel');
  if(row.state==='accepted'){if(duelAvailable)card.append(button(t('対戦を申し込む','Invite to duel'),()=>document.dispatchEvent(new CustomEvent('mushiverse:friend-duel-open',{detail:{relationship:row.id}}))));add(t('解除する','Remove friend'),'remove');}
  if(row.state==='blocked')add(t('ブロック解除','Unblock'),'unblock');else add(t('ブロック','Block'),'block');
  content.append(card)
 }
 content.append(button(t('更新','Refresh'),()=>transact('status',null),'mvFriendsRefresh'),button(t('参加をやめる','Leave'),()=>{if(confirm(t('すべてのフレンドを解除し、コードを無効にします。よろしいですか？','Remove all friends and invalidate your code?')))void transact('leave',null)},'mvFriendsLeave'))
}
async function open(){
 if(!available||!owner()||kids()||dialog.open||await window.mushiverseSocialV2?.activeFor(owner()))return;
 openOwner=owner();state=null;dialog.showModal();render();await transact('status',null)
}
function mount(){
 if(dialog)return;
 dialog=node('dialog',null,'mvFriendsDialog');dialog.setAttribute('aria-labelledby','mvFriendsTitle');
 status=node('p',null,'mvFriendsStatus');status.setAttribute('role','status');
 content=node('div',null,'mvFriendsContent');
 dialog.append(node('h2',t('フレンド','Friends'),'mvFriendsTitle'),button(t('閉じる','Close'),()=>{close();void refresh()},'mvFriendsClose'),status,content);
 document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close();void refresh()});
 document.addEventListener('mushiverse:friends-open',open);
 document.addEventListener('mushiverse:friend-duel-availability',e=>{duelAvailable=e.detail?.available===true;if(dialog.open&&!busy&&state)render()});
 document.addEventListener('mushiverse:profile-account',()=>{close();void refresh()});
 document.addEventListener('mushiverse:home-opened',()=>void refresh());
 window.addEventListener('online',()=>void refresh());
 let previous=kids();new MutationObserver(()=>{const next=kids();if(previous===next)return;previous=next;close();void refresh()}).observe(document.body,{attributes:true,attributeFilter:['class']});
 void refresh()
}
document.addEventListener('DOMContentLoaded',mount,{once:true});if(document.readyState!=='loading')mount();
})();