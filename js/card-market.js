(() => {
  'use strict';
  const mount = document.getElementById('mvCardMarket');
  if (!mount) return;
  const content = mount.querySelector('.mvMarketContent');
  let accountGeneration = 0;
  const pendingActions = new Set();
  let previewGeneration = 0;
  let page = 0;
  let query = '';
  let rarity = '';
  let sort = 'recent';
  let watched = false;

  function node(tag, value) {
    const element = document.createElement(tag);
    if (value) element.textContent = value;
    return element;
  }

  function button(label, handler) {
    const element = node('button', label);
    element.type = 'button';
    element.addEventListener('click', handler);
    return element;
  }

  function options(select, list, label) {
    for (const [value, text] of list) select.add(new Option(text, value));
    select.setAttribute('aria-label', label);
    return select;
  }

  function isCurrent(owner, generation) {
    return Boolean(owner && owner === window.user?.id && generation === accountGeneration
      && mount.open && !mount.hidden && !document.body.classList.contains('mv128Kids'));
  }

  async function request(name, data, owner, guard) {
    const valid=()=>owner===window.user?.id&&(typeof guard==='function'?guard():isCurrent(owner,guard));
    if (!owner||!valid()) throw Error('market_view_changed');
    const client = window.db;
    const {data:auth,error} = await client?.auth?.getSession?.() ?? {};
    if (error || auth?.session?.user?.id !== owner || !valid()) throw Error('session_changed');
    const result = await client.rpc(name, data);
    if (!valid() || result.error) throw Error(result.error?.message ?? 'market_view_changed');
    return result.data;
  }

  async function load() {
    const owner = window.user?.id;
    const generation = ++accountGeneration;
    if (mount.hidden || !mount.open || document.body.classList.contains('mv128Kids')) return;
    content.replaceChildren(node('p', owner ? '確認中…' : 'ログインが必要です。'));
    if (!owner) return;
    try {
      const state = await request('market_snapshot',{p_query:query,p_offset:page*25,p_rarity:rarity||null,p_sort:sort,p_watched:watched},owner,generation);
      if (generation !== accountGeneration || !mount.open) return;
      if (!state.allowed) { content.replaceChildren(node('p','参加資格の確認が必要です。')); return; }
      render(state, owner, generation);
    } catch {
      if (isCurrent(owner, generation)) content.replaceChildren(node('p','現在カード市場に接続できません。'),button('再試行',load));
    }
  }

  function render(state, owner, generation) {
    const status = node('p',state.enabled ? '市場ポイント '+state.points : '新規取引は停止中です。');
    status.setAttribute('role','status');
    const modify = (action,args) => async () => {
      if (pendingActions.has(owner) || !isCurrent(owner, generation)) return;
      // New listing retries reuse the visible form's ID. A new listing cannot
      // create a second active offer for the same card, even after a reload.
      pendingActions.add(owner);
      try {
        await request('market_write',{p_action:action,...args},owner,generation);
        if (generation === accountGeneration) await load();
      } catch {
        if (generation === accountGeneration) status.textContent='取引を確認できませんでした。残高・出品状況を確認して再試行してください。';
      } finally { pendingActions.delete(owner); }
    };
    const find = node('form');
    const input = node('input');
    input.type='search'; input.value=query; input.maxLength=80; input.placeholder='名前または図鑑ID';
    input.setAttribute('aria-label','出品を検索');
    const submit = node('button','検索'); submit.type='submit';
    const tier=options(node('select'),[['','全レア度'],...['N','R','SR','SSR'].map(value=>[value,value])],'レア度');
    tier.value=rarity;
    const order=options(node('select'),[['recent','新着順'],['points','価格の低い順']],'並び順');
    order.value=sort;
    const onlySaved=node('label','お気に入り・希望のみ');
    const saved=node('input');saved.type='checkbox';saved.checked=watched;onlySaved.prepend(saved);
    find.append(input,tier,order,onlySaved,submit);
    find.addEventListener('submit',event=>{
      event.preventDefault();query=input.value.trim();rarity=tier.value;sort=order.value;watched=saved.checked;page=0;void load();
    });
    const toggleWatch=(id,value)=>async()=>{
      if(generation!==accountGeneration)return;
      try{await request('market_watch',{p_species:id,p_state:value},owner,generation);if(generation===accountGeneration)await load();}
      catch{if(generation===accountGeneration)status.textContent='保存できませんでした。';}
    };
    const editionLabel=edition=>({first:'初版',limited:'限定版',standard:'通常版'}[edition]??'');
    const subscriptions=node('ul');
    for(const saved of state.watch){
      const item=node('li',saved.title+' · '+(saved.wanted?'希望':'お気に入り'));
      item.append(button('削除',toggleWatch(saved.id,'remove')));subscriptions.append(item);
    }
    const wantedForm=node('form');
    const wantedId=node('input');wantedId.required=true;wantedId.maxLength=80;wantedId.placeholder='希望カードの図鑑ID';
    wantedId.setAttribute('aria-label','希望カードの図鑑ID');
    const wantedSubmit=node('button','希望に登録');wantedSubmit.type='submit';
    wantedForm.append(wantedId,wantedSubmit);
    wantedForm.addEventListener('submit',event=>{event.preventDefault();void toggleWatch(wantedId.value.trim(),'wanted')();});

    const inventory = node('ul');
    for (const card of state.owned) {
      const item = node('li', card.title+' · '+card.rarity+' · '+editionLabel(card.edition)+' · No.'+card.serial+' ／発行 '+card.issued+' / '+card.max_issued);
      item.append(button('証明書を確認', async () => {
        try {
          const proof = await request('market_verify_certificate',{p_id:card.id,p_revision:card.revision},owner,generation);
          if (generation === accountGeneration) status.textContent=proof.current && proof.your_card
            ? '所有を確認済み · '+card.id+'／版 '+card.revision+'／発行 '+proof.issued+'枚'
            : '証明書の状態が更新されています。';
        } catch { if (generation === accountGeneration) status.textContent='証明書を確認できませんでした。'; }
      }));
      inventory.append(item);
    }
    const listings = node('ul');
    for (const listing of state.listings) {
      const terms = listing.points ?? listing.wanted_title;
      const item=node('li',listing.title+' · '+listing.species_id+' · '+listing.rarity+' · '+editionLabel(listing.edition)+' · No.'+listing.serial+' ／ '+terms+(listing.points?'ポイント':'と交換'));
      if (listing.own) item.append(button('取り下げ',modify('cancel',{p_id:listing.id})));
      else if (state.enabled && listing.points) {
        item.append(button(listing.points+'ポイントで交換',()=> {
          if (window.confirm(listing.title+'と '+listing.points+'ポイントを交換します。')) void modify('accept',{p_id:listing.id})();
        }));
      } else if (state.enabled) {
        const candidates=state.owned.filter(card=>!card.listed && card.species_id===listing.wanted_species);
        if(candidates.length){
          const offered=options(node('select'),candidates.map(c=>[c.id,c.title+' No.'+c.serial]),'差し出すカード');
          item.append(offered,button('カードを交換',()=>{
            if(window.confirm(listing.title+'と選択したカードを交換します。'))void modify('accept',{p_id:listing.id,p_card:offered.value})();
          }));
        }
      }
      if(!listing.own){
        const saved=state.watch.find(w=>w.id===listing.species_id);
        if(!saved)item.append(button('お気に入り',toggleWatch(listing.species_id,'favorite')));
        if(!saved?.wanted)item.append(button('希望に登録',toggleWatch(listing.species_id,'wanted')));
      }
      listings.append(item);
    }
    content.replaceChildren(status,find,node('h3','市場カードと所有証明'),inventory,node('h3','出品一覧'),listings);
    if (page>0) content.append(button('前へ',()=>{page--;void load();}));
    if (state.listings.length===25 && page<20) content.append(button('次へ',()=>{page++;void load();}));
    if (state.enabled) {
      const available=state.owned.filter(card=>!card.listed);
      if(available.length){
        const form=node('form');
        const offered=options(node('select'),available.map(c=>[c.id,c.title+' No.'+c.serial]),'出品カード');
        const method=options(node('select'),[['points','ポイント'],['swap','カード交換']],'出品方法');
        const terms=node('input');
        terms.required=true;
        function mode() {
          const points=method.value==='points';
          terms.value='';terms.type=points?'number':'text';
          terms.min='1';terms.max='1000';terms.maxLength=80;
          terms.placeholder=points?'1〜1000ポイント':'希望する図鑑ID';
          terms.setAttribute('aria-label',terms.placeholder);
        }
        mode();method.addEventListener('change',mode);
        const action=node('button','出品する');action.type='submit';
        form.append(offered,method,terms,action);
        let requestId;
        form.addEventListener('input',()=>{if(!pendingActions.has(owner))requestId=undefined;});
        form.addEventListener('submit',event=>{
          event.preventDefault();
          if(pendingActions.has(owner) || !isCurrent(owner, generation) || !window.crypto?.randomUUID) return;
          requestId ??= window.crypto.randomUUID();
          const points=method.value==='points';
          void modify('list',{p_id:requestId,p_card:offered.value,p_points:points?Number(terms.value):null,p_wanted:points?null:terms.value.trim()})();
        });
        content.append(node('h3','カードを出品'),form);
      }
    }
    const trades=node('ul');
    for(const entry of state.history) trades.append(node('li',entry.title+' No.'+entry.serial+' · '+(entry.received?'受取':'譲渡')+' · '+new Date(entry.completed_at).toLocaleDateString('ja-JP')+(entry.points?' · '+entry.points+'ポイント':'')));
    const prices=node('ul');
    for(const entry of state.prices) prices.append(node('li',entry.title+' · 30日中央値 '+entry.median_points+'ポイント ('+entry.sales+'件)'+
      (entry.last_week_points!==null?' · 直近7日 '+entry.last_week_points+'ポイント':'')));
    const popularity=node('ol');
    for(const item of state.popularity)popularity.append(node('li',item.title+' · '+item.completed+'件成立'));
    const alerts=node('ul');
    for(const event of state.alerts)alerts.append(node('li',(event.kind==='trade'?'取引成立':'希望カードの出品')+' · '+event.title+' · '+new Date(event.happened_at).toLocaleDateString('ja-JP')));
    content.append(node('h3','お気に入り・希望カード'),subscriptions,wantedForm,node('h3','お知らせ'),alerts);
    if(popularity.children.length)content.append(node('h3','成立件数ランキング（30日）'),popularity);
    content.append(node('h3','取引履歴'),trades,node('h3','過去30日の成立相場'),prices);
    if(!state.prices.length)content.append(node('p','公開基準を満たす成立価格はありません。'));
  }

  async function monitor() {
    const generation=accountGeneration;
    const owner=window.user?.id;
    const display=node('section');
    display.setAttribute('aria-label','市場管理');
    try {
      const state=await request('market_admin',{},owner,generation);
      if(generation!==accountGeneration || !mount.open)return;
      display.append(node('h3','市場管理'),node('p','公開出品 '+state.open_listings+'件 · 24時間の取引 '+state.trades_24h+'件 · 反復取引の要確認ペア '+state.repeated_pairs_24h+'件'));
      for(const [market,enabled] of Object.entries(state.controls)){
        const row=node('p',market+(enabled?' · 稼働中':' · 停止中'));
        if(enabled)row.append(button('停止',async()=>{
          if(generation!==accountGeneration || !window.confirm(market+' 市場を停止します。'))return;
          try{
            await request('market_admin',{p_pause:market},owner,generation);
            if(generation===accountGeneration)await load();
          } catch { if(generation===accountGeneration)row.append(node('span','停止を確認できませんでした。')); }
        }));
        display.append(row);
      }
      const audit=node('ul');
      for(const item of state.audit)audit.append(node('li',item.action+' · '+item.subject+' · '+new Date(item.at).toLocaleString('ja-JP')));
      display.append(node('h4','監査履歴'),audit);
      content.append(display);
    } catch {
      if(isCurrent(owner,generation))content.append(node('p','市場管理には担当権限とMFA認証が必要です。'));
    }
  }

  async function updatePreview() {
    const generation=++previewGeneration;
    const owner=window.user?.id;
    mount.hidden=true;
    mount.open=false;
    if (!owner || document.body.classList.contains('mv128Kids')) return;
    try {
      const allowed=await request('market_can_preview',{},owner,()=>generation===previewGeneration&&!document.body.classList.contains('mv128Kids'));
      if(generation===previewGeneration && window.user?.id===owner
        && !document.body.classList.contains('mv128Kids')) mount.hidden=allowed!==true;
    } catch { /* The existing collection stays available without the market. */ }
  }
  mount.querySelector('summary').after(button('市場管理を確認',monitor));
  mount.addEventListener('toggle',()=>{if(mount.open)void load();else{accountGeneration++;content.replaceChildren();}});
  document.addEventListener('mushiverse:profile-account',()=>{
    accountGeneration++;page=0;query='';rarity='';sort='recent';watched=false;content.replaceChildren();
    void updatePreview();
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',updatePreview,{once:true});
  else void updatePreview();
})();
