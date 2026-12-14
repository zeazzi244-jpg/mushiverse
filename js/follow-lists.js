(() => {
  'use strict';
  // Scope the view to the verified session, not the app's cached profile.
  // This is a client guard, not a substitute for database access controls.
  const pageSize = 50;
  const words = {
    ja:['フォロワー','フォロー中','閉じる','読み込み中…','まだユーザーがいません','一覧を取得できません','次の50件','前の50件','非公開のユーザー'],
    en:['Followers','Following','Close','Loading…','No users yet','Could not load the list','Next 50','Previous 50','Private user'],
    ko:['팔로워','팔로잉','닫기','불러오는 중…','아직 사용자가 없습니다','목록을 불러오지 못했습니다','다음 50명','이전 50명','비공개 사용자'],
    'zh-Hans':['粉丝','关注中','关闭','正在加载…','暂无用户','无法加载列表','后50位','前50位','未公开的用户'],
    'zh-Hant':['追蹤者','追蹤中','關閉','載入中…','尚無使用者','無法載入清單','後50位','前50位','未公開的使用者'],
    es:['Seguidores','Siguiendo','Cerrar','Cargando…','Aún no hay usuarios','No se pudo cargar la lista','50 siguientes','50 anteriores','Usuario privado'],
    fr:['Abonnés','Abonnements','Fermer','Chargement…','Aucun utilisateur','Impossible de charger la liste','50 suivants','50 précédents','Utilisateur privé'],
    de:['Follower','Gefolgt','Schließen','Wird geladen…','Noch keine Nutzer','Liste konnte nicht geladen werden','Nächste 50','Vorherige 50','Privater Nutzer'],
  };
  async function read(db,owner,kind,start,allowed,valid){
    if(!db?.from || !owner || !valid() || !['followers','following'].includes(kind) || !Number.isSafeInteger(start) || start<0) return null;
    const auth = await db.auth?.getUser?.();
    if(!valid())return null;
    if(auth?.error||auth?.data?.user?.id!==owner)throw Error('follow-list-unavailable');
    const [mine,other] = kind==='followers' ? ['followed_id','follower_id'] : ['follower_id','followed_id'];
    const {data,error} = await db.from('user_follows').select(other).eq(mine,owner)
      .order('created_at',{ascending:false}).order(other).range(start,start+pageSize);
    if(!valid())return null;
    if(error||!Array.isArray(data))throw Error('follow-list-unavailable');
    const ids=[...new Set(data.slice(0,pageSize).map(row=>row[other]))].filter(id=>typeof id==='string'&&id!==owner&&allowed(id));
    if(!ids.length) return {names:[],next:data.length>pageSize};
    const people = await db.from('gacha_collection_leaderboard').select('user_id,display_name').in('user_id',ids);
    if(!valid())return null;
    if(people.error||!Array.isArray(people.data))throw Error('follow-list-unavailable');
    const names = new Map(people.data.map(row=>[row.user_id,String(row.display_name||'').trim()]));
    return {names:ids.filter(allowed).map(id=>names.get(id)||null),next:data.length>pageSize};
  }
  function mount({hidden,locale}){
    const host=document.getElementById('mv86Stats');
    if(!host||document.getElementById('mvFollowDialog'))return;
    const el=tag=>document.createElement(tag);
    const dialog=el('dialog'), title=el('h2'), status=el('p'), list=el('ul'), actions=el('div');
    dialog.id='mvFollowDialog'; title.id='mvFollowTitle';
    dialog.setAttribute('aria-labelledby',title.id);status.setAttribute('role','status');
    const makeButton=(callback)=>{const b=el('button');b.type='button';b.addEventListener('click',callback);return b;};
    const close=makeButton(()=>dialog.close()), prev=makeButton(()=>open(kind,offset-pageSize)), next=makeButton(()=>open(kind,offset+pageSize));
    actions.append(prev,next);dialog.append(title,close,status,list,actions);document.body.append(dialog);
    let kind,offset,rev=0,opener;
    const copy=()=>words[locale()]||words.en;
    const kids=()=>document.body.classList.contains('mv128Kids');
    const buttons=['mv109Followers','mv86Following'].map((id,i)=>{
      const old=document.getElementById(id)?.parentElement;
      if(!old)return null;
      const b=makeButton(()=>{opener=b;void open(i===0?'followers':'following',0);});
      b.className='mvFollowStat';b.setAttribute('aria-haspopup','dialog');
      b.append(...old.childNodes);old.replaceWith(b);return b;
    });
    function localize(){
      for (const [i,b] of buttons.entries()) if(b?.lastElementChild)b.lastElementChild.textContent=copy()[i];
      close.textContent=copy()[2];next.textContent=copy()[6];prev.textContent=copy()[7];
    }
    const sync=()=>{
      const visible=Boolean(window.user?.id&&!kids());
      buttons.forEach(b=>{if(b)b.disabled=!visible;});
      if(!visible&&dialog.open)dialog.close();
    };
    async function open(direction,start){
      const owner=window.user?.id;
      if(!owner||kids()||document.body.dataset.screen!=='profile')return;
      const revision=++rev;
      const valid=()=>rev===revision&&owner===window.user?.id&&!kids()&&document.body.dataset.screen==='profile'&&dialog.open;
      kind=direction;offset=start;
      const t=copy();title.textContent=t[direction==='followers'?0:1];status.textContent=t[3];
      list.replaceChildren();prev.hidden=true;next.hidden=true;
      if(!dialog.open)dialog.showModal();
      try{
        const result=await read(window.db,owner,direction,start,id=>!hidden(id),valid);
        if(!result||!valid())return;
        for(const name of result.names){const li=el('li');li.textContent=name||t[8];list.append(li);}
        status.textContent=list.childElementCount?'':t[4];prev.hidden=start===0;next.hidden=!result.next;
      }catch{if(valid()){status.textContent=t[5];prev.hidden=start===0;}}
    }
    function clear(){rev++;list.replaceChildren();status.textContent='';}
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      clear();
      if(opener&&!opener.disabled&&document.body.dataset.screen==='profile')opener.focus();
    });
    document.addEventListener('mushiverse:profile-account',()=>{clear();if(dialog.open)dialog.close();sync();});
    document.addEventListener('mushiverse:language-changed',()=>{localize();if(dialog.open)void open(kind,offset);});
    new MutationObserver(()=>{sync();if(dialog.open&&document.body.dataset.screen!=='profile')dialog.close();})
      .observe(document.body,{attributes:true,attributeFilter:['class','data-screen']});
    localize();sync();
  }
  window.mushiverseFollowLists=Object.freeze({mount,read});
})();
