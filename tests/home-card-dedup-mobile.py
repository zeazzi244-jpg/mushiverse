"""Actual home/catalogue deduplication and owner-scoped training entry.
Offline fixture only. No account/coin/card or purchase modifications."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

SDK = """
(() => {
 const A='qa-wallet-a',B='qa-wallet-b';
 const users={
  [A]:{id:A,email:'qa-a@example.invalid',user_metadata:{display_name:'Fixture A'}},
  [B]:{id:B,email:'qa-b@example.invalid',user_metadata:{display_name:'Fixture B'}}
 };
 const sessionFor=id=>id?{user:users[id],access_token:'fixture-'+id}:null;
 const s={owner:null,reads:[],writes:[],listeners:[],held:[],hold:false,
  balances:{[A]:2000000,[B]:503}};
 s.switchOwner=id=>{
  s.owner=id; for(const cb of [...s.listeners])cb(id?'SIGNED_IN':'SIGNED_OUT',sessionFor(id));
 };
 s.release=()=>{s.hold=false;for(const f of s.held.splice(0))f();};
 window.qaWallet=s;
 const client={
  auth:{
   onAuthStateChange(cb){s.listeners.push(cb);return {data:{subscription:{unsubscribe(){}}}};},
   async getSession(){if(!s.initialReleased)await (s.initialPromise??=new Promise(resolve=>s.releaseInitial=()=>{s.initialReleased=true;resolve()}));return {data:{session:sessionFor(s.owner)},error:null}},
   async getUser(){return {data:{user:users[s.owner]||null},error:null}},
  },
  functions:{async invoke(service,{body}={}){
   if(service!=='paid-gacha-wallet')return {error:'fixture offline'};
   const owner=s.owner,action=body?.action;
   if(!['unified_status','legendary_status'].includes(action)){
    s.writes.push({owner,action});throw Error('Mutation forbidden in wallet QA');
   }
   if(!owner){s.writes.push({owner,action});throw Error('Unauthenticated wallet request');}
   s.reads.push({owner,action});
   if(action==='unified_status'){
    const amount=s.balances[owner];
    if(s.hold&&owner===A)await new Promise(resolve=>s.held.push(resolve));
    return {data:{ok:true,balance:amount,free_balance:amount,paid_balance:0,
      paid_draws_enabled:false,draws:[],draws_enabled:true}};
   }
   return {data:{ok:true,legendary:{cap:3,issued:0,remaining:3,enabled:true}}};
  }},
  async rpc(){return {data:[],error:null}}
 };
 window.supabase={createClient(){return client;}};
})();
"""
FIXTURE = """
localStorage.setItem('mushiverse-language-v1','ja');
localStorage.setItem('mushiverse-screen-ambience','false');
localStorage.setItem('mushiverse-battle-mute','true');
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
 MushiverseCoins:{async openShop(){throw Error('Shop must not open in balance QA')},async closeShop(){},async addListener(){return {remove(){}}}},
 MushiverseHaptics:{async impact(){}},
 MushiverseAuthStorage:{async readSession(){return {state:'missing'}},async storeSession(){},async forgetSession(){}}
}};
const wallets={'qa-wallet-a':17,'qa-wallet-b':30};
for(const [id,coins] of Object.entries(wallets)){
 const key='mushiverse-v77-game:user:'+id;
 localStorage.setItem(key,JSON.stringify({coins,cards:[]}));
}
"""
A='qa-wallet-a'; B='qa-wallet-b'


OUT=Path('rarity-artifacts');OUT.mkdir(exist_ok=True)
def run(page,url,width):
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
    page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body=SDK))
    page.add_init_script("(()=>{if(window.top!==window)return;"+FIXTURE+"""
    localStorage.setItem('mushiverse-profile-v86:user:qa-wallet-a',JSON.stringify({name:'採集家A'}));
    localStorage.setItem('mushiverse-profile-v86:user:qa-wallet-b',JSON.stringify({name:'採集家B'}));
    localStorage.setItem('mushiverse-profile-v86:guest',JSON.stringify({name:'ゲスト採集家'}));
    const owned={
      'qa-wallet-a':[{name:'神威クワガタ',rarity:'SSR'},{name:'嵐峰角ヴォルネ',rarity:'SSR'},{name:'神威クワガタ',rarity:'SSR'}],
      'qa-wallet-b':[{name:'葉刻カディル',rarity:'SSR'}]
    };
    for(const [id,cards] of Object.entries(owned)){
      const key='mushiverse-v77-game:user:'+id;
      const v=JSON.parse(localStorage.getItem(key));v.cards=cards;localStorage.setItem(key,JSON.stringify(v));
      localStorage.setItem('mushiverse-solo-tutorial-v1:user:'+id,'done');
    }
    })();""")
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("window.qaWallet?.listeners.length>=2 && typeof qaWallet.releaseInitial==='function'")
    page.evaluate('qaWallet.releaseInitial()')
    page.wait_for_function('window.user===null')
    expect(page.locator('#mv116Name')).to_have_text('ゲスト採集家')
    before=page.evaluate("""()=>['qa-wallet-a','qa-wallet-b'].map(id=>localStorage.getItem('mushiverse-v77-game:user:'+id))""")
    page.evaluate("qaWallet.switchOwner('qa-wallet-a')")
    page.wait_for_function("window.user?.id==='qa-wallet-a'")
    page.locator('nav [data-tab="profile"]').tap()
    expect(page.locator('#profile > .mvSectionIntro')).not_to_be_visible()
    expect(page.locator('#profile > .mvSectionIntro')).to_have_attribute('inert','')
    expect(page.locator('#mv86ProfileCard')).to_be_visible()
    expect(page.locator('#mv116Name')).to_have_text('採集家A')
    expect(page.locator('#mv86Name')).to_have_text('採集家A')
    plus=page.locator('#mv116CoinsPlus')
    expect(plus).to_be_visible()
    assert plus.evaluate("e=>{const r=e.getBoundingClientRect(),p=getComputedStyle(e,'::before');return r.width>=44&&r.height>=44&&parseFloat(p.left)===6&&parseFloat(p.right)===6&&parseFloat(getComputedStyle(e).fontSize)<=19}")
    page.locator('#mv86ProfileEdit').tap()
    page.locator('#mv86EditName').fill('新しい採集家A')
    page.locator('#mv86SaveProfile').tap()
    expect(page.locator('#mv116Name')).to_have_text('新しい採集家A')
    expect(page.locator('#mv86Name')).to_have_text('新しい採集家A')
    expect(page.locator('#mvHomeRecentCards')).to_have_count(0)
    expect(page.locator('#mv86ProfileCard .mvCollectorShowcase')).to_have_count(0)
    expect(page.locator('#mv86AdvancedToggle')).to_be_visible()
    expect(page.locator('#mvStoryHome')).to_be_visible()
    expect(page.locator('#mv86Posts')).to_have_text('3')
    expect(page.locator('#mv86Species')).to_have_text('2')
    expect(page.locator('nav button:visible')).to_have_count(4)
    assert page.locator('#profile > .mvSectionIntro').evaluate('e=>e.getBoundingClientRect().height===0')
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path=str(OUT/f'dedup-home-{width}.png'),animations='disabled')
    page.locator('nav [data-tab="collection"]').tap()
    expect(page.locator('#mvDuelOpen')).not_to_be_visible()
    expect(page.locator('#mvTrainingOpen')).not_to_be_visible()
    for id in ['mv90Search','mv90Sort','mv90Filter','mv90Page']:
        expect(page.locator('#'+id)).to_be_visible()
    assert page.locator('#mv90Filter option').evaluate_all('es=>es.map(e=>e.value)')==['all','owned','missing','favorite']
    page.locator('#mv90Filter').select_option('owned')
    expect(page.locator('#mv90CardList .mv90Tile')).to_have_count(2)
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path=str(OUT/f'dedup-cards-{width}.png'),animations='disabled')
    # Page-scale round-trip in the actual mobile viewport. CDP scale emulation
    # exercises the real browser visualViewport, not a mocked CSS property.
    # This is independent of the native WKWebView recognizer tested at install.
    cdp=page.context.new_cdp_session(page)
    cdp.send('Emulation.setPageScaleFactor',{'pageScaleFactor':1.65})
    page.wait_for_function('visualViewport.scale>1.4')
    cdp.send('Emulation.setPageScaleFactor',{'pageScaleFactor':1})
    page.wait_for_function('Math.abs(visualViewport.scale-1)<0.05')
    cdp.detach()
    # LR guide: its existing single zoom button is now above the artwork.
    # Test both tap-to-reduce and explicit-button recovery, then close/reopen.
    lr=page.locator('#collection details.mvAlbaseraph')
    lr.locator('summary').tap()
    lr.locator('[data-mv-alba-guide-open]').tap()
    guide=page.locator('#mvAlbaGuide');expect(guide).to_be_visible()
    ga=guide.locator('.mvAlbaGuideArt')
    gz=guide.locator('[data-alba-guide=zoom]')
    expect(gz).to_have_attribute('aria-pressed','false')
    assert gz.bounding_box()['y']<ga.bounding_box()['y']
    small=ga.bounding_box()['width']
    gz.tap();expect(gz).to_have_attribute('aria-pressed','true')
    assert ga.bounding_box()['width']>small+12,(width,small,ga.bounding_box())
    expect(gz).to_contain_text('拡大を戻す')
    guide.locator('[data-alba-guide=art]').tap()
    expect(gz).to_have_attribute('aria-pressed','false')
    assert abs(ga.bounding_box()['width']-small)<1.5
    gz.tap();expect(gz).to_have_attribute('aria-pressed','true')
    guide.evaluate('e=>e.scrollTop=Math.min(e.scrollHeight-e.clientHeight, 220)')
    gz.tap();expect(gz).to_have_attribute('aria-pressed','false')
    gz.tap();expect(gz).to_have_attribute('aria-pressed','true')
    guide.locator('[data-alba-guide=close]').tap();expect(guide).not_to_be_visible()
    lr.locator('[data-mv-alba-guide-open]').tap();expect(guide).to_be_visible()
    expect(gz).to_have_attribute('aria-pressed','false')
    guide.locator('[data-alba-guide=close]').tap()
    lr.locator('summary').tap()
    def open_detail(name):
        page.locator('#mv90CardList .mv90Tile[data-card-name="'+name+'"]').tap()
        expect(page.locator('#mv90Dialog')).to_be_visible()
    open_detail('神威クワガタ')
    detail=page.locator('#mv90Dialog')
    art=detail.locator('.mv90ArtZoom')
    hint=art.locator('.mv90ZoomHint')
    expect(art).to_have_attribute('aria-pressed','false')
    expect(hint).to_have_text('イラストを拡大')
    small=art.bounding_box()['width']
    for _ in range(2):
        art.tap();expect(art).to_have_attribute('aria-pressed','true')
        expect(hint).to_have_text('イラストを縮小')
        large=art.bounding_box()
        assert large['width']>small+20,(width,small,large)
        assert large['x']>=0 and large['x']+large['width']<=width+1,(width,large)
        if width==428:page.screenshot(path=str(OUT/'card-zoom-428.png'),animations='disabled')
        # Even the actual image can be tapped to reduce; not a separate tiny tap target.
        image=art.locator('.mvSharedCardArt').bounding_box()
        x=image['x']+image['width']/2;y=image['y']+image['height']/2
        target=page.evaluate("([x,y])=>Boolean(document.elementFromPoint(x,y)?.closest('.mv90ArtZoom'))",[x,y])
        assert 0<=x<=width and 0<=y<=page.viewport_size['height'] and target,(width,image,x,y)
        page.touchscreen.tap(x,y)
        expect(art).to_have_attribute('aria-pressed','false')
        expect(hint).to_have_text('イラストを拡大')
        assert abs(art.bounding_box()['width']-small)<1.5
    art.tap();expect(art).to_have_attribute('aria-pressed','true')
    detail.locator('.mv90Close').tap();expect(detail).not_to_be_visible()
    open_detail('神威クワガタ')
    expect(art).to_have_attribute('aria-pressed','false')
    train=page.locator('#mv90Dialog .mv90TrainingAction')
    expect(train).to_be_visible()
    assert train.bounding_box()['height']>=44 and train.bounding_box()['width']>=44
    if width==428:page.screenshot(path=str(OUT/'dedup-owned-detail-428.png'),animations='disabled')
    train.tap()
    overlay=page.locator('#mvBattleV2Overlay');expect(overlay).to_be_visible()
    frame=page.frame_locator('#mvBattleV2Overlay iframe')
    expect(frame.locator('#trainingScreen')).to_be_visible()
    expect(frame.locator('#battleScreen')).not_to_be_visible()
    expect(frame.locator('#trainingSelect option')).to_have_count(2)
    labels=frame.locator('#trainingSelect option').all_text_contents()
    assert any('神威クワガタ' in x for x in labels) and any('嵐峰角ヴォルネ' in x for x in labels) and not any('葉刻カディル' in x for x in labels),labels
    index=next(i for i,x in enumerate(labels) if '神威クワガタ' in x)
    frame.locator('#trainingSelect').select_option(index=index)
    expect(frame.locator('#trainingLevel')).to_contain_text('2枚')
    if width==428:page.screenshot(path=str(OUT/'dedup-training-428.png'),animations='disabled')
    # The actual training entry must reject missing/null source, wrong origin,
    # same-origin other windows, and null contentWindow during frame removal.
    page.evaluate("""()=>{
      const fr=document.querySelector('#mvBattleV2Overlay iframe');
      const data={type:'mv-battle-return-cards'};
      const missing=new Event('message');
      Object.defineProperties(missing,{origin:{value:location.origin},data:{value:data}});
      if(missing.source!==undefined)throw Error('missing source fixture failed');
      window.dispatchEvent(missing);
      if(!fr.isConnected)throw Error('missing source closed training');
      window.dispatchEvent(new MessageEvent('message',{source:null,origin:location.origin,data}));
      if(!fr.isConnected)throw Error('null source closed training');
      window.dispatchEvent(new MessageEvent('message',{source:fr.contentWindow,origin:'https://wrong.example.invalid',data}));
      if(!fr.isConnected)throw Error('wrong origin closed training');
      window.dispatchEvent(new MessageEvent('message',{source:window,origin:location.origin,data}));
      if(!fr.isConnected)throw Error('wrong window closed training');
    }""")
    expect(overlay).to_be_visible()
    # Legitimate return uses the actual iframe's existing postMessage handler.
    assert frame.locator('#returnCards').is_hidden()
    frame.locator('#returnCards').evaluate('e=>e.click()')
    expect(overlay).to_have_count(0)
    expect(page.locator('#collection')).to_be_visible()
    open_detail('神威クワガタ');train.tap();expect(overlay).to_be_visible()
    expect(frame.locator('#trainingScreen')).to_be_visible()
    page.evaluate("""()=>{
      const fr=document.querySelector('#mvBattleV2Overlay iframe');
      fr.remove();
      if(fr.contentWindow!==null)throw Error('detached frame fixture failed');
      const evt=new MessageEvent('message',{origin:location.origin,data:{type:'mv-battle-return-cards'}});
      if(evt.source!==null)throw Error('detached null-source fixture failed');
      window.dispatchEvent(evt);
      if(!document.getElementById('mvBattleV2Overlay'))throw Error('detached null window accepted null source');
    }""")
    # Existing close and account-change protection work from the new entry.
    overlay.locator('button').tap();expect(overlay).to_have_count(0)
    open_detail('神威クワガタ');train.tap();expect(overlay).to_be_visible()
    page.evaluate("qaWallet.switchOwner('qa-wallet-b')")
    page.wait_for_function("window.user?.id==='qa-wallet-b'")
    expect(page.locator('#mv116Name')).to_have_text('採集家B')
    expect(overlay).to_have_count(0)
    expect(page.locator('#mv90CardList .mv90Tile')).to_have_count(1)
    open_detail('葉刻カディル');expect(train).to_be_visible()
    stale=train.element_handle()
    page.evaluate("qaWallet.switchOwner('qa-wallet-a')")
    page.wait_for_function("window.user?.id==='qa-wallet-a'")
    expect(page.locator('#mv116Name')).to_have_text('新しい採集家A')
    expect(page.locator('#mv90Dialog')).not_to_be_visible()
    stale.evaluate('e=>e.click()');expect(overlay).to_have_count(0)
    # Unowned cards still have detail but no training CTA.
    page.locator('#mv90Filter').select_option('missing')
    page.locator('#mv90CardList .mv90Tile').first.tap()
    expect(page.locator('#mv90Dialog')).to_be_visible()
    expect(train).to_have_count(0)
    page.locator('#mv90Dialog .mv90Close').tap()
    page.locator('#mv90Filter').select_option('favorite')
    expect(page.locator('#mv90CardList .mv90Empty')).to_be_visible()
    page.locator('#mv90Filter').select_option('all')
    expect(page.locator('#mv90CardList .mv90Tile').first).to_be_visible()
    # Hidden duplicate is still the battle tab's internal entry.
    page.locator('#mvBattleNav').tap()
    expect(page.locator('.mvBattleV1Dialog')).to_be_visible()
    expect(page.locator('.soloRosterRow')).to_have_count(2)
    page.locator('.mvBattleV1Top button').last.tap()
    expect(page.locator('.mvBattleV1Dialog')).not_to_be_visible()
    page.locator('nav [data-tab=gacha]').tap();expect(page.locator('#gacha')).to_be_visible()
    assert before==page.evaluate("""()=>['qa-wallet-a','qa-wallet-b'].map(id=>localStorage.getItem('mushiverse-v77-game:user:'+id))""")
    assert page.evaluate('qaWallet.writes.length')==0
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    print(f'{width}px: page-scale recovery, card/LR artwork toggle and close/reopen; home hero and both duplicate catalogue CTAs not visible; four tabs/filter values intact; owned detail training actual isolated frame A/B, stale click denied, unowned no CTA, missing/null/foreign/detached messages rejected and actual iframe return accepted, battle/gacha functional.')

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.set_default_timeout(10000)
            run(page,url,width);page.close()
        browser.close()
