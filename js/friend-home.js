(() => {
 'use strict';
 // Compatibility layer: the existing owner-scoped follow RPC stays intact.
 // A friend is a reciprocal pair, not a new or automatically accepted link.
 const pageSize=50,maxPages=20;
 const labels={
  ja:['フレンド','お知らせ','承認待ち','申請中','フレンド申請','承認する','申請を取り消す','フレンド解除','閉じる','まだフレンドはいません','確認できません。再度お試しください','ログインしてフレンドを確認','非公開ユーザー','フレンドについて','お互いに承認するとフレンドになります。','承認を待っているつながり','現在のフレンドを解除しますか？'],
  en:['Friends','News','Awaiting approval','Sent requests','Add friend','Accept','Cancel request','Remove friend','Close','No friends yet','Could not load. Please try again.','Sign in to see friends','Private user','About friends','Friendship requires mutual approval.','Connections awaiting your approval','Remove this friend?'],
  ko:['친구','공지','승인 대기','보낸 요청','친구 요청','수락','요청 취소','친구 삭제','닫기','아직 친구가 없습니다','다시 시도하세요','로그인하세요','비공개 사용자','친구 안내','서로 승인하면 친구가 됩니다.','승인 대기','친구를 삭제할까요?'],
  'zh-Hans':['好友','公告','等待确认','已发申请','添加好友','接受','取消申请','移除好友','关闭','暂无好友','无法加载，请重试','登录查看好友','非公开用户','好友说明','双方同意后成为好友。','等待确认','移除此好友？'],
  'zh-Hant':['好友','公告','等待確認','已發申請','新增好友','接受','取消申請','移除好友','關閉','暫無好友','無法載入，請重試','登入查看好友','非公開使用者','好友說明','雙方同意後成為好友。','等待確認','移除此好友？'],
  es:['Amigos','Avisos','Por aceptar','Solicitudes enviadas','Añadir amigo','Aceptar','Cancelar solicitud','Eliminar amigo','Cerrar','Aún no hay amigos','No se pudo cargar','Inicia sesión','Usuario privado','Sobre amigos','La amistad requiere aceptación mutua.','Solicitudes pendientes','¿Eliminar este amigo?'],
  fr:['Amis','Actualités','À accepter','Demandes envoyées','Ajouter','Accepter','Annuler la demande','Retirer cet ami','Fermer','Aucun ami pour le moment','Impossible de charger','Connectez-vous','Utilisateur privé','À propos des amis','Les deux personnes doivent accepter.','Demandes à accepter','Retirer cet ami ?'],
  de:['Freunde','Neuigkeiten','Offene Anfragen','Gesendete Anfragen','Freund hinzufügen','Annehmen','Anfrage zurückziehen','Freund entfernen','Schließen','Noch keine Freunde','Laden fehlgeschlagen','Bitte anmelden','Privater Nutzer','Über Freunde','Beide müssen zustimmen.','Offene Anfragen','Freund entfernen?']
 };
 function group(incoming,outgoing,allowed=()=>true){
  const clean=rows=>new Map(rows.filter(r=>typeof r?.peer_id==='string'&&allowed(r.peer_id)).map(r=>[r.peer_id,{id:r.peer_id,name:String(r.display_name||'').trim()||null}]));
  const a=clean(incoming),b=clean(outgoing);
  return {friends:[...a].filter(([id])=>b.has(id)).map(([id,r])=>({id,name:r.name||b.get(id).name})),incoming:[...a].filter(([id])=>!b.has(id)).map(([,r])=>r),outgoing:[...b].filter(([id])=>!a.has(id)).map(([,r])=>r)};
 }
 async function verify(db,owner,valid){
  if(!db?.auth?.getUser||!owner||!valid())return false;
  const auth=await db.auth.getUser();
  return valid()&&!auth?.error&&auth?.data?.user?.id===owner&&auth.data.user.is_anonymous!==true;
 }
 async function read(db,owner,allowed,valid){
  if(!await verify(db,owner,valid)||!db?.rpc)return null;
  const pull=async direction=>{
   const rows=[];
   for(let page=0;page<maxPages;page++){
    if(!valid())return null;
    const {data,error}=await db.rpc('my_follow_list_v1',{expected_owner:owner,direction,page_offset:page*pageSize});
    if(!valid())return null;
    if(error||!Array.isArray(data))throw Error('friend-list-unavailable');
    rows.push(...data.slice(0,pageSize));
    if(data.length<=pageSize)return rows;
   }
   // Never display a partial friend count as exact.
   throw Error('friend-list-too-large');
  };
  const [incoming,outgoing]=await Promise.all([pull('followers'),pull('following')]);
  return incoming&&outgoing&&valid()?group(incoming,outgoing,id=>id!==owner&&allowed(id)):null;
 }
 const state=(all,id)=>all?.friends.some(r=>r.id===id)?'friend':all?.incoming.some(r=>r.id===id)?'incoming':all?.outgoing.some(r=>r.id===id)?'outgoing':'none';
 async function change(db,owner,peer,action,allowed,valid){
  if(!peer||peer===owner||!allowed(peer)||!valid())return false;
  const current=await read(db,owner,allowed,valid);
  if(!current||!valid()||!allowed(peer))return false;
  const s=state(current,peer);
  if(!((action==='request'&&s==='none')||(action==='accept'&&s==='incoming')||(action==='cancel'&&s==='outgoing')||(action==='remove'&&s==='friend')))return false;
  if(!await verify(db,owner,valid)||!allowed(peer))return false;
  // Only the initiating user's own edge may be inserted/deleted. Existing
  // RLS remains authoritative; no cross-account mutation or bulk migration.
  const result=action==='request'||action==='accept'
   ?await db.from('user_follows').insert({follower_id:owner,followed_id:peer})
   :await db.from('user_follows').delete().eq('follower_id',owner).eq('followed_id',peer);
  return valid()&&!result?.error;
 }
 const make=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
 const actionButton=(txt,fn)=>{const b=make('button',txt);b.type='button';b.addEventListener('click',fn);return b;};
 const kids=()=>{if(document.body.classList.contains('mv128Kids'))return true;try{return localStorage.getItem('mushiverse-display-mode-v1')==='kids';}catch{return false;}};
 const owner=()=>window.user?.id||null;
 const visible=id=>Boolean(id&&window.mushiverseIsLocallyBlocked?.(id)===false);
 const words=()=>labels[window.globalPreferredLanguage?.()||document.documentElement.lang]||labels.en;
 let stats,friendCount,dialog,body,heading,close,searchForm,searchInput,searchButton,searchResults,searchStatus,rev=0,searchRev=0,sessionEpoch=0,cache=null,cacheOwner=null,lastKids=false,refreshFlight=null;
 let searchEntries=[],searchSnapshot=null,searchSnapshotOwner=null,searchMessage=null;
 const actionErrors=new Set(),activeActions=new Set();
 const focusKeys=new WeakMap(),focusTargets=new Map();
 let publicPaint=null;
 const searchWords=()=>({ja:['フレンドを探す','表示名で検索','検索','該当する公開ユーザーはいません'],en:['Find friends','Search public name','Search','No public users found'],ko:['친구 찾기','공개 이름 검색','검색','검색 결과 없음'],'zh-Hans':['查找好友','搜索公开名称','搜索','没有公开用户'],'zh-Hant':['尋找好友','搜尋公開名稱','搜尋','沒有公開使用者'],es:['Buscar amigos','Nombre público','Buscar','Sin resultados'],fr:['Trouver des amis','Nom public','Rechercher','Aucun résultat'],de:['Freunde finden','Öffentlicher Name','Suchen','Keine Ergebnisse']}[window.globalPreferredLanguage?.()||document.documentElement.lang]||['Find friends','Search public name','Search','No public users found']);
 const validOwner=id=>id&&owner()===id&&!kids();
 function redraw(){
  if(!stats)return;
  const t=words();stats.lastElementChild.textContent=t[0];
  stats.hidden=kids();stats.disabled=!owner()||kids();
  friendCount.textContent=validOwner(cacheOwner)&&cache?String(cache.friends.length):'—';
  heading.textContent=t[0];close.textContent=t[8];
  const st=searchWords();searchInput.placeholder=st[1];searchInput.setAttribute('aria-label',st[1]);searchButton.textContent=st[2];
  window.mushiverseHomeNews?.update({visible:Boolean(validOwner(cacheOwner)&&cache),incoming:cache?.incoming.length||0});
  if(dialog.open){
   const previous=focusKeys.get(document.activeElement);focusTargets.clear();paintList();paintSearch();
   const target=focusTargets.get(previous);if(target?.isConnected&&!target.disabled)target.focus({preventScroll:true});
  }
  publicPaint?.();
 }
 function paintList(){
  body.replaceChildren();const t=words();
  if(!owner()||kids()){body.append(make('p',t[11]));return;}
  if(!cache||cacheOwner!==owner()){body.append(make('p',t[10]));return;}
  const id=owner();
  for(const [kind,title,verb,txt] of [['friends',t[0],'remove',t[7]],['incoming',t[15],'accept',t[5]],['outgoing',t[3],'cancel',t[6]]]){
   const h=make('h3',title+' '+cache[kind].length);body.append(h);
   if(kind==='friends'&&!cache[kind].length)body.append(make('p',t[9]));
   const list=make('ul');
   for(const r of cache[kind]){
    const li=make('li'),name=make('span',r.name||t[12]);
    const status=make('small');status.setAttribute('role','status');if(actionErrors.has(actionKey(id,r.id)))status.textContent=t[10];const named=make('div');named.className='mvFriendPeer';named.append(name,status);li.append(named);
    const db=window.db,epoch=sessionEpoch;
    const b=actionButton(txt,()=>{});li.append(b);list.append(li);rememberFocus(b,'list',id,r.id);
    wireAction(b,status,id,r.id,verb,()=>epoch===sessionEpoch&&window.db===db&&validOwner(id)&&dialog.open&&b.isConnected,db);

   }
   body.append(list);
  }
 }
 // Refreshes from navigation, online, and profile lifecycle may arrive in the
 // same tick. Share the in-flight read; force a new snapshot after a mutation.
 function refresh({force=false}={}){
  if(!stats)return Promise.resolve(null);
  const id=owner(),db=window.db,epoch=sessionEpoch;
  if(!validOwner(id)){rev++;cache=null;cacheOwner=id;redraw();if(dialog.open)dialog.close();return Promise.resolve(null);}
  if(!force&&refreshFlight?.id===id&&refreshFlight.db===db&&refreshFlight.epoch===epoch)return refreshFlight.promise;
  const r=++rev;
  if(cacheOwner!==id){cache=null;cacheOwner=id;}
  const valid=()=>r===rev&&epoch===sessionEpoch&&window.db===db&&validOwner(id);
  const flight={id,db,epoch,promise:null};refreshFlight=flight;
  flight.promise=(async()=>{
   let result=null;
   try{result=await read(db,id,visible,valid);}catch{}
   if(!valid())return null;
   cache=result;
   if(searchSnapshotOwner===id){searchSnapshot=result;if(result&&searchEntries.length&&searchMessage==='error')searchMessage=null;}
   redraw();return result;
  })().finally(()=>{if(refreshFlight===flight)refreshFlight=null;});
  return flight.promise;
 }
 function open(){if(kids()||!owner())return;if(!dialog.open)dialog.showModal();paintList();void refresh();}
 function clearSearch({clearInput=false}={}){
  searchRev++;searchEntries=[];searchSnapshot=null;searchSnapshotOwner=null;searchMessage=null;
  if(clearInput)searchInput.value='';
  searchResults.replaceChildren();searchStatus.textContent='';
 }
 function paintSearch(){
  if(!dialog?.open)return;
  searchResults.replaceChildren();
  const id=owner(),t=words(),db=window.db;
  if(!validOwner(id)||searchSnapshotOwner!==id){searchStatus.textContent='';return;}
  searchStatus.textContent=searchMessage==='empty'?searchWords()[3]:searchMessage==='error'?t[10]:'';
  if(!searchEntries.length||!searchSnapshot)return;
  const list=make('ul'),r=searchRev,epoch=sessionEpoch;
  for(const entry of searchEntries){
   const peer=entry.user_id;if(peer===id||!visible(peer))continue;
   const li=make('li'),named=make('div'),name=make('span',String(entry.display_name)),status=make('small');
   named.className='mvFriendPeer';status.setAttribute('role','status');if(actionErrors.has(actionKey(id,peer)))status.textContent=t[10];
   named.append(name,status);
   const b=actionButton('',()=>{});li.append(named,b);list.append(li);rememberFocus(b,'search',id,peer);
   bindState(b,status,id,peer,searchSnapshot,()=>r===searchRev&&epoch===sessionEpoch&&window.db===db&&validOwner(id)&&dialog.open&&b.isConnected&&visible(peer),db);
  }
  searchResults.append(list);
 }
 async function search(){
  clearSearch();
  const id=owner(),db=window.db,query=searchInput.value.trim(),r=searchRev,epoch=sessionEpoch;
  if(query.length<2||query.length>30||kids()||!id)return;
  const valid=()=>r===searchRev&&epoch===sessionEpoch&&window.db===db&&validOwner(id)&&dialog.open;
  searchSnapshotOwner=id;
  try{
   if(!await verify(db,id,valid)){if(valid()){searchMessage='error';paintSearch();}return;}
   // Only the voluntarily public ranking display names, never email/login IDs.
   const escaped=query.replace(/[\\%_]/g,'\\$&');
   const {data,error}=await db.from('gacha_collection_leaderboard').select('user_id,display_name').ilike('display_name','%'+escaped+'%').limit(20);
   if(!valid())return;
   if(error||!Array.isArray(data))throw Error('search-unavailable');
   const seen=new Set();
   searchEntries=data.filter(entry=>{
    const peer=entry?.user_id;if(peer===id||!visible(peer)||!entry.display_name||seen.has(peer))return false;
    seen.add(peer);return true;
   });
   if(!searchEntries.length){searchMessage='empty';paintSearch();return;}
   // One verified relationship snapshot for the whole result list (not one
   // per hit). Subsequent changes always re-validate against live owner edges.
   const snapshot=await refresh();
   if(!valid())return;
   searchSnapshot=cacheOwner===id?cache:snapshot;
   if(!searchSnapshot){searchMessage='error';}
   paintSearch();
  }catch{if(valid()){searchMessage='error';paintSearch();}}
 }
 function actionKey(id,peer){return JSON.stringify([id,peer]);}
 function rememberFocus(button,kind,id,peer){const key=kind+actionKey(id,peer);focusKeys.set(button,key);focusTargets.set(key,button);}
 function wireAction(button,status,id,peer,action,valid,db,onError=()=>{},onSuccess=()=>{}){
  const key=actionKey(id,peer);
  button.disabled=activeActions.has(key);
  button.onclick=async()=>{
   if(!valid()||button.disabled||activeActions.has(key))return;
   if(action==='remove'&&!window.confirm(words()[16]))return;
   activeActions.add(key);actionErrors.delete(key);button.disabled=true;status.textContent='';
   try{
    if(!await change(db,id,peer,action,visible,valid)){if(valid()){actionErrors.add(key);onError();status.textContent=words()[10];}return;}
    const fresh=await refresh({force:true});
    if(valid())onSuccess(fresh);
   }catch{if(valid()){actionErrors.add(key);onError();status.textContent=words()[10];}}
   finally{activeActions.delete(key);button.disabled=false;
    // A refresh may have replaced the action's button while the operation
    // was pending. Rebind the new controls from the last verified snapshot.
    if(stats&&validOwner(id)&&window.db===db)redraw();
   }
  };
 }
 function bindState(button,status,id,peer,snapshot,valid,db,onError=()=>{},onSuccess=()=>{}){
  const t=words(),s=state(snapshot,peer),action={none:'request',incoming:'accept',outgoing:'cancel',friend:'remove'}[s];
  button.textContent={none:t[4],incoming:t[5],outgoing:t[6],friend:t[7]}[s];button.hidden=false;
  wireAction(button,status,id,peer,action,valid,db,onError,onSuccess);
 }
 function mount(){
  const host=document.getElementById('mv86Stats'),intro=document.querySelector('#profile>.mvSectionIntro');
  if(!host||!intro||stats)return;
  // Remove only legacy visual counters, never the underlying connections.
  for(const id of ['mv109Followers','mv86Following'])document.getElementById(id)?.parentElement?.remove();
  friendCount=make('b','—');friendCount.id='mvFriendCount';stats=actionButton('',open);stats.id='mvFriendStat';stats.className='mvFollowStat';stats.append(friendCount,make('small'));stats.setAttribute('aria-haspopup','dialog');host.append(stats);
  dialog=make('dialog');dialog.id='mvFriendDialog';heading=make('h2');heading.id='mvFriendTitle';dialog.setAttribute('aria-labelledby',heading.id);close=actionButton('',()=>dialog.close());body=make('div');searchForm=make('form');searchInput=make('input');searchInput.type='search';searchInput.maxLength=30;searchButton=make('button');searchButton.type='submit';searchResults=make('div');searchStatus=make('p');searchStatus.setAttribute('role','status');searchForm.append(searchInput,searchButton);searchForm.addEventListener('submit',e=>{e.preventDefault();void search();});searchInput.addEventListener('input',()=>clearSearch());dialog.append(heading,close,searchForm,searchStatus,searchResults,body);document.body.append(dialog);
  dialog.addEventListener('close',()=>{if(dialog.open)return;focusTargets.clear();clearSearch({clearInput:true});body.replaceChildren();if(!stats.hidden&&!stats.disabled&&document.body.dataset.screen==='profile')stats.focus();});
  window.mushiverseHomeNews?.mount();
  function invalidate(){
   rev++;sessionEpoch++;cache=null;cacheOwner=null;refreshFlight=null;publicPaint=null;actionErrors.clear();focusTargets.clear();clearSearch({clearInput:true});body.replaceChildren();
   if(dialog.open)dialog.close();
   const publicDialog=document.getElementById('mv105PublicProfile');
   if(publicDialog?.open)publicDialog.close();
  }
  document.addEventListener('mushiverse:profile-account',()=>{invalidate();redraw();void refresh();});
  document.addEventListener('mushiverse:language-changed',redraw);
  document.addEventListener('mushiverse:home-opened',()=>void refresh());
  lastKids=kids();new MutationObserver(()=>{const now=kids();if(now!==lastKids){lastKids=now;if(now){invalidate();redraw();}else{redraw();void refresh();}}if(dialog.open&&document.body.dataset.screen!=='profile')dialog.close();}).observe(document.body,{attributes:true,attributeFilter:['class','data-screen']});
  redraw();void refresh();
 }
 async function publicProfile(dialogNode,entry,output,button){
  const id=owner(),peer=entry?.user_id,db=window.db,epoch=sessionEpoch;
  const valid=()=>epoch===sessionEpoch&&window.db===db&&validOwner(id)&&dialogNode.open&&button.isConnected&&visible(peer)&&peer!==id;
  button.hidden=true;
  if(!valid()){output.textContent='';return;}
  try{
   const result=await read(db,id,visible,valid);
   if(!result||!valid())return;
   let lastSnapshot=result;
   const paint=snapshot=>{
    if(!valid())return;lastSnapshot=snapshot;
    if(!snapshot){output.textContent=words()[10];button.hidden=true;return;}
    const t=words(),s=state(snapshot,peer);
    output.textContent=actionErrors.has(actionKey(id,peer))?t[10]:{none:'',incoming:t[2],outgoing:t[3],friend:t[0]}[s];
    bindState(button,output,id,peer,snapshot,valid,db,()=>{},paint);
   };
   publicPaint=()=>{if(valid())paint(lastSnapshot);};paint(result);
  }catch{if(valid())output.textContent=words()[10];}
 }
 window.mushiverseFriends=Object.freeze({mount,refresh,open,publicProfile,group,read,change,state});
})();
