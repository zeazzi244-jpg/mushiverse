(() => {
  'use strict';
  const locales = ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const labels = {
    posts:'採集記録|Records|채집 기록|采集记录|採集紀錄|Registros|Observations|Beobachtungen',
    followers:'フォロワー|Followers|팔로워|粉丝|追蹤者|Seguidores|Abonnés|Follower',
    following:'フォロー中|Following|팔로잉|已关注|追蹤中|Siguiendo|Abonnements|Gefolgt',
    species:'発見した種類|Discovered species|발견한 종|已发现物种|已發現物種|Especies vistas|Espèces vues|Entdeckte Arten',
    rate:'図鑑達成率|Collection|도감 달성률|图鉴完成度|圖鑑完成度|Progreso|Progression|Fortschritt',
    cards:'所持カード|Cards owned|보유 카드|已拥有卡牌|持有卡牌|Cartas|Cartes obtenues|Eigene Karten',
    coins:'無料虫コイン|Free coins|무료 코인|免费虫币|免費蟲幣|Monedas gratis|Pièces gratuites|Gratismünzen',
    level:'レベル・称号|Level & title|레벨 및 칭호|等级与称号|等級與稱號|Nivel y título|Niveau et titre|Stufe und Titel',
    search:'ユーザー検索|Find people|사용자 검색|搜索用户|搜尋使用者|Buscar usuarios|Rechercher un membre|Personen suchen',
    name:'ランキングの公開表示名|Public leaderboard name|랭킹 공개 이름|排行榜公开昵称|排行榜公開暱稱|Nombre público del ranking|Nom public du classement|Öffentlicher Ranglistenname',
    back:'戻る|Back|뒤로|返回|返回|Volver|Retour|Zurück',
    close:'閉じる|Close|닫기|关闭|關閉|Cerrar|Fermer|Schließen',
    empty:'該当する項目はまだありません|Nothing to show yet|아직 항목이 없습니다|暂无内容|尚無內容|Todavía no hay resultados|Aucun résultat pour le moment|Noch keine Einträge',
    login:'ログインが必要です|Sign in to continue|로그인이 필요합니다|请先登录|請先登入|Inicia sesión|Connectez-vous|Bitte anmelden',
    error:'処理できませんでした。再度お試しください|Could not complete. Please try again.|다시 시도해 주세요|操作失败，请重试|操作失敗，請再試|No se pudo completar. Inténtalo de nuevo.|Échec. Veuillez réessayer.|Fehler. Bitte erneut versuchen.',
    follow:'フォローする|Follow|팔로우|关注|追蹤|Seguir|Suivre|Folgen',
    unfollow:'フォロー解除|Unfollow|팔로우 취소|取消关注|取消追蹤|Dejar de seguir|Se désabonner|Entfolgen',
    block:'この端末で投稿者を非表示|Hide author on this device|이 기기에서 작성자 숨기기|在本机隐藏作者|在此裝置隱藏作者|Ocultar autor en este dispositivo|Masquer cet auteur sur cet appareil|Autor auf diesem Gerät ausblenden',
    report:'通報|Report|신고|举报|檢舉|Denunciar|Signaler|Melden',
    send:'通報を送信|Send report|신고 제출|提交举报|送出檢舉|Enviar denuncia|Envoyer le signalement|Meldung senden',
    sent:'通報を送信しました|Report sent|신고 완료|已举报|已送出|Denuncia enviada|Signalement envoyé|Meldung gesendet',
    paid:'有償虫コイン|Purchased coins|유료 코인|付费虫币|付費蟲幣|Monedas compradas|Pièces achetées|Gekaufte Münzen',
    local:'更新後のこの端末の増減（最新100件）|Last 100 changes on this device since update|업데이트 후 이 기기의 최근 100건|更新后本机最近100条|更新後本機最近100筆|Últimos 100 cambios locales desde la actualización|100 dernières opérations locales depuis la mise à jour|Letzte 100 lokale Änderungen seit dem Update',
    more:'さらに表示|Show more|더 보기|显示更多|顯示更多|Ver más|Voir plus|Mehr anzeigen',
    recent:'最近の投稿|Recent posts|최근 게시물|最近发布|最近貼文|Publicaciones recientes|Publications récentes|Letzte Beiträge',
    anon:'非掲載ユーザー|Unlisted member|미등록 사용자|未上榜用户|未上榜使用者|Usuario sin clasificar|Membre non classé|Nicht gelistetes Mitglied',
    start:'発見を記録する|Record a discovery|발견 기록하기|记录发现|記錄發現|Registrar hallazgo|Ajouter une observation|Fund eintragen',
    detail:'図鑑を開く|Open catalogue|도감 열기|打开图鉴|開啟圖鑑|Abrir catálogo|Ouvrir le catalogue|Katalog öffnen'
  };
  const lang = () => typeof globalPreferredLanguage==='function' ? globalPreferredLanguage() : 'ja';
  const t = key => labels[key].split('|')[locales.indexOf(lang())] || labels[key].split('|')[1];
  const by = id => document.getElementById(id);
  const owner = () => window.user?.id || null;
  const kids = () => document.body.classList.contains('mv128Kids');
  const key = () => owner() ? 'user:'+owner() : 'guest';
  const journal = id => 'mushiverse-mv110-free:'+id;
  function read(k, fallback) {
    try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
  }
  function date(value) {
    if(!value)return '';
    const day=/^\d{4}-\d\d-\d\d$/.test(value);
    const d=new Date(day?value+'T12:00:00':value);
    return Number.isFinite(+d)?new Intl.DateTimeFormat(lang(),day?{dateStyle:'medium'}:{dateStyle:'medium',timeStyle:'short'}).format(d):'';
  }
  function node(tag,text) {
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    return n;
  }
  function button(label,run) {
    const b=node('button',label);
    b.type='button'; b.onclick=run;
    return b;
  }
  let dialog, body, refresh, collection, session, generation=0, stack=[];
  const ids={posts:'mv86Posts',followers:'mv109Followers',following:'mv86Following',species:'mv86Species',rate:'mv86CardRate',cards:'hubCards',coins:'hubCoins',level:'hubLevel'};
  function update(){
    if(!by('hubCoins'))return;
    const data=collection?.owner===owner()?collection:null;
    by('hubCards').textContent=data?.cards.length??'–';
    by('hubLevel').textContent=data?.progress?.level??'–';
    by('hubCoins').textContent=Number(read('mushiverse-v77-game:'+key(),{}).coins||0).toLocaleString(lang());
  }
  function log(id,amount){
    if(!Number.isSafeInteger(amount)||!amount||id!==key())return;
    try {
      const k=journal(id);
      localStorage.setItem(k,JSON.stringify([{at:new Date().toISOString(),amount},...read(k,[])].slice(0,100)));
      update();
    } catch {} // History must never affect a completed grant or draw.
  }
  function localize(){
    for(const [tab,id] of Object.entries(ids))by(id).nextElementSibling.textContent=t(tab);
    by('hubSearch').textContent='⌕ '+t('search');
    const recent=by('mv86RecentPosts');
    const title=recent.querySelector('h3');
    if(title && title.textContent!==t('recent'))title.textContent=t('recent');
    const empty=recent.querySelector('p'), start=recent.querySelector('button');
    if(empty && empty.textContent!==t('empty'))empty.textContent=t('empty');
    if(start && start.textContent!==t('start'))start.textContent=t('start');
    for(const n of recent.querySelectorAll('[data-posted]')){
      const stamp=date(n.dataset.posted);
      if(n.textContent!==stamp)n.textContent=stamp;
    }
    update();
  }
  function reset(){
    generation++; stack=[]; body.replaceChildren();
    if(dialog.open)dialog.close();
  }
  function mount(reload){
    const stats=by('mv86Stats');
    if(!stats||by('hubSearch'))return;
    refresh=reload;
    for(const [tab,id] of Object.entries(ids)){
      const old=by(id)?.parentElement;
      const b=button('',()=>open(tab));
      b.dataset.hub=tab;
      if(old){b.append(...old.childNodes);old.replaceWith(b);}
      else {const n=node('b');n.id=id;b.append(n,node('small'));stats.append(b);}
    }
    const search=button('',()=>open('search'));
    search.className='hubSearch';search.id='hubSearch';stats.after(search);
    dialog=node('dialog');dialog.id='mvHub';dialog.setAttribute('aria-labelledby','hubTitle');
    body=node('section');body.setAttribute('aria-live','polite');
    const nav=node('div');nav.className='hubBar';
    nav.append(button('',back),button('',reset));
    dialog.append(nav,body);document.body.append(dialog);
    dialog.oncancel=e=>{e.preventDefault();back();};
    new MutationObserver(localize).observe(by('mv86RecentPosts'),{childList:true});
    new MutationObserver(()=>{if(dialog.open&&(kids()||document.body.dataset.screen!=='profile'))reset();}).observe(document.body,{attributes:true,attributeFilter:['class','data-screen']});
    document.addEventListener('mushiverse:profile-account',()=>{reset();update();});
    document.addEventListener('mushiverse:language-changed',()=>{localize();if(dialog.open)render();});
    window.addEventListener('pagehide',reset);
    localize();
  }
  function open(tab,params={}){
    if(!dialog.open){session=owner();stack=[];}
    stack.push({tab,...params});render();
  }
  function back(){stack.pop();if(stack.length)render();else reset();}
  async function rows(query){
    const result=await query;
    if(result.error||!Array.isArray(result.data))throw Error('query');
    return result.data;
  }
  function record(name,sub){
    const article=node('article');
    article.append(node('b',name||'—'));
    if(sub)article.append(node('small',sub));
    return article;
  }
  function publicName(person){
    const name=String(person?.display_name||'').trim();
    return !name || /@|https?:|\d{7}/i.test(name)?t('anon'):name.slice(0,60);
  }
  async function render(){
    if(!stack.length||session!==owner())return reset();
    const token=++generation, me=session, view=stack.at(-1);
    const {tab,id}=view;
    const valid=()=>token===generation&&dialog.open&&me===owner()&&!kids();
    const db=window.db, safety=window.mvProfileSafety;
    const title=node('h2',tab==='person'?view.name:t(tab));title.id='hubTitle';
    const status=node('p'),list=node('div');
    body.replaceChildren(title,status,list);
    dialog.lang=lang();
    dialog.querySelector('button').textContent='‹ '+t('back');
    dialog.querySelector('.hubBar button:last-child').textContent=t('close');
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    title.tabIndex=-1;title.focus({preventScroll:true});
    const empty=()=>{if(!list.childElementCount)list.append(node('p',t('empty')));};
    function action(label,run){
      const b=button(label,async()=>{
        if(!valid()||b.disabled||!b.isConnected)return;
        b.disabled=true;
        try{await run();}catch{if(valid())status.textContent=t('error');}
        finally{if(valid())b.disabled=false;}
      });
      return b;
    }
    if(kids())return reset();
    if(['rate','cards','level'].includes(tab)){
      if(collection?.owner!==me){status.textContent=t('error');return;}
      const {found,total,cards,progress}=collection;
      status.textContent=found+' / '+total+' · '+by(ids.rate).textContent;
      if(tab==='level'){
        const info=window.mushiverseCollectionLanguage.forLocale(lang());
        if(progress)list.append(node('p',info.collectorSummary(progress)));
        const showcase=document.querySelector('.mvCollectorShowcase');
        if(showcase){
          list.append(node('p',showcase.querySelector('p')?.textContent));
          const goals=showcase.querySelector('ul');
          if(goals)list.append(goals.cloneNode(true));
        }
      }else{
        const counts=new Map();
        for(const c of cards)if(c?.name)counts.set(c.name,(counts.get(c.name)||0)+1);
        for(const [name,n] of counts)list.append(record(name,'× '+n));
        empty();
        status.after(button(t('detail'),()=>{
          reset();document.querySelector('nav [data-tab=collection]')?.click();by('mv90GachaTab')?.click();
        }));
      }
      return;
    }
    function history(entries,target){
      if(!entries.length)target.append(node('p',t('empty')));
      for(const item of entries)target.append(record((item.amount>0?'+':'')+item.amount,date(item.at)));
    }
    if(tab==='coins'){
      list.append(node('p',t('local')));
      history(read(journal(key()),[]),list);
      list.append(node('h3',t('paid')));
    }
    if(!me){list.append(node('p',t('login')));return;}
    if(!db||!safety){status.textContent=t('error');return;}
    if(id&&(id===me||safety.hidden(id)))return reset();
    if(tab==='report'){
      const field=node('textarea');
      field.maxLength=500;field.setAttribute('aria-label',t('report'));
      const send=action(t('send'),async()=>{
        if(!field.value.trim()){field.focus();return;}
        const {data,error}=await db.functions.invoke('submit-report',{body:{
          reason:'other',post_id:null,details:'Profile '+id+' · '+field.value.trim(),client:'web',
          app_version:typeof APP_VERSION==='string'?APP_VERSION:'1.1.0'
        }});
        if(error||data?.ok===false||!data)throw Error('report');
        if(valid())list.replaceChildren(node('p',t('sent')));
      });
      list.append(field,send);return;
    }
    const pageSize=40;
    async function pages(fetchPage,paint){
      let offset=0;
      async function next(){
        status.textContent='…';
        const data=await fetchPage(offset,offset+pageSize);
        if(!valid())return;
        const items=await paint(data.slice(0,pageSize));
        if(!valid())return;
        more.remove();status.textContent='';
        list.append(...items);
        offset+=pageSize;
        if(data.length>pageSize)list.append(more);
        empty();
      }
      const more=action(t('more'),next);
      await next();
    }
    try{
      if(tab==='coins'){
        // Independent cursors prevent entries being lost when one ledger is busier.
        const tables=[['gacha_coin_purchase_credits','verified_at','coins,initial_granted_coins',1],
          ['gacha_coin_spends','created_at','coins',-1],['gacha_paid_draws','created_at','coins_spent',-1]];
        const wallet=await rows(db.from('gacha_coin_wallets').select('balance').eq('user_id',me));
        if(!valid())return;
        list.append(node('b',wallet[0]?.balance??0));
        const target=node('div');list.append(target);
        const streams=tables.map(([table,time,cols,sign],i)=>({
          table,time,cols,sign,order:['transaction_id','spend_id','draw_id'][i],
          pending:[],offset:0,done:false
        }));
        const load=async()=>{
          const batch=[];
          while(batch.length<pageSize){
            const needed=streams.filter(stream=>!stream.done&&!stream.pending.length);
            if(needed.length){
              if(batch.length)break;
              const chunks=await Promise.all(needed.map(s=>rows(db.from(s.table)
                .select(s.time+','+s.cols).eq('user_id',me)
                .order(s.time,{ascending:false}).order(s.order)
                .range(s.offset,s.offset+pageSize-1))));
              if(!valid())return;
              needed.forEach((s,i)=>{
                s.done=chunks[i].length<pageSize;
                s.offset+=chunks[i].length;
                s.pending=chunks[i].map(r=>({at:r[s.time],amount:s.sign*(r.initial_granted_coins??r.coins??r.coins_spent)}));
              });
            }
            const newest=streams.filter(s=>s.pending.length)
              .sort((a,b)=>Date.parse(b.pending[0].at)-Date.parse(a.pending[0].at))[0];
            if(!newest)break;
            batch.push(newest.pending.shift());
          }
          more.remove();
          if(batch.length||!target.childElementCount)history(batch,target);
          if(streams.some(s=>!s.done||s.pending.length))target.append(more);
        };
        const more=action(t('more'),load);await load();return;
      }
      if(tab==='posts'||tab==='species'){
        const seen=new Set();
        await pages((a,b)=>rows(db.from('insect_posts').select('insect_name,created_at').eq('user_id',me)
          .order('created_at',{ascending:false}).order('id').range(a,b)),data=>{
          if(tab==='posts')return data.map(r=>record(r.insect_name,date(r.created_at)));
          const result=[];
          for(const r of data){
            const name=r.insect_name?.trim(),normalized=name?.toLocaleLowerCase('ja-JP');
            if(name&&!seen.has(normalized)){seen.add(normalized);result.push(record(name));}
          }
          return result;
        });
        return;
      }
      const people=()=>db.from('gacha_collection_leaderboard').select('user_id,display_name,catalogue_unique_species,catalogue_total_species');
      const allowed=uid=>!!uid&&uid!==me&&!safety.hidden(uid);
      const person=p=>button(publicName(p)+' ›',()=>{if(valid()&&allowed(p.user_id))open('person',{id:p.user_id,name:publicName(p)});});
      if(tab==='search'){
        const form=node('form'),input=node('input'),submit=node('button',t('search'));
        input.type='search';input.maxLength=50;input.required=true;input.value=view.query||'';
        input.placeholder=t('name');input.setAttribute('aria-label',t('name'));
        form.append(input,submit);status.before(form);
        form.onsubmit=e=>{
          e.preventDefault();
          if(!valid())return;
          view.query=input.value.trim();render();
        };
        if(!view.query){input.focus();return;}
        const term=view.query.replace(/[\\%_]/g,char=>'\\'+char);
        await pages((a,b)=>rows(people().ilike('display_name','%'+term+'%').neq('user_id',me)
          .order('display_name').order('user_id').range(a,b)),data=>data.filter(p=>allowed(p.user_id)&&publicName(p)!==t('anon')).map(person));
        return;
      }
      if(tab==='followers'||tab==='following'){
        const [mine,other]=tab==='followers'?['followed_id','follower_id']:['follower_id','followed_id'];
        await pages((a,b)=>rows(db.from('user_follows').select(other).eq(mine,me).order('created_at',{ascending:false}).order(other).range(a,b)),async data=>{
          const ids=data.map(r=>r[other]).filter(allowed);
          if(!ids.length)return [];
          const names=new Map((await rows(people().in('user_id',ids))).map(p=>[p.user_id,p]));
          return ids.filter(allowed).map(uid=>person(names.get(uid)||{user_id:uid}));
        });
        return;
      }
      if(tab==='person'){
        status.textContent='…';
        const [profiles,mine,posts]=await Promise.all([
          rows(people().eq('user_id',id)),
          rows(db.from('user_follows').select('followed_id').eq('follower_id',me).eq('followed_id',id)),
          rows(db.from('insect_posts').select('id,insect_name,created_at').eq('user_id',id).order('created_at',{ascending:false}).limit(10))
        ]);
        if(!valid()||!allowed(id))return;
        const profile=profiles[0];
        title.textContent=publicName(profile);
        status.textContent=profile?.catalogue_total_species?t('rate')+' · '+profile.catalogue_unique_species+' / '+profile.catalogue_total_species:'';
        const follow=action(t(mine.length?'unfollow':'follow'),async()=>{
          if(!allowed(id))return;
          const q=db.from('user_follows');
          const {error}=await (mine.length?q.delete().eq('follower_id',me).eq('followed_id',id):q.insert({follower_id:me,followed_id:id}));
          if(error)throw error;
          if(me===owner()){void refresh();document.dispatchEvent(new Event('mushiverse:social-change'));}
          if(valid())render();
        });
        status.after(follow,action(t('report'),()=>open('report',{id})),action(t('block'),()=>{safety.block(id);back();}),node('h3',t('recent')));
        for(const post of posts)if(safety.visible({...post,user_id:id}))list.append(record(post.insect_name,date(post.created_at)));
        empty();
      }
    } catch {if(valid())status.textContent=t('error');}
  }
  window.mvHub=Object.freeze({mount,date,log,collection(data){collection=data;update();}});
})();
