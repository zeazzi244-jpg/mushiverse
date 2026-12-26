"""Actual built-home / gacha wallet UI across a delayed owner switch.
Fixture SDK at the application's SDK entry. No production network or writes.
Does not verify a real iPhone or any particular person's account.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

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
   async getSession(){return {data:{session:sessionFor(s.owner)},error:null}},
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

def run(page,url):
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
    page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body=SDK))
    page.add_init_script(FIXTURE)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url,wait_until='domcontentloaded')
    try:
        page.wait_for_function("typeof window.mushiverseCoinLinks?.wallet==='function'&&window.qaWallet.listeners.length>=2&&window.user===null")
    except Exception:
        print("Startup fixture diagnostics",page.evaluate("({owner:window.user?.id??null,db:!!window.db,subscribers:window.qaWallet?.listeners.length,coinLinks:!!window.mushiverseCoinLinks,shop:!!document.querySelector('#mv116Paid')})"),errors)
        raise
    before=page.evaluate("""()=>['qa-wallet-a','qa-wallet-b'].map(id=>localStorage.getItem('mushiverse-v77-game:user:'+id))""")
    assert page.evaluate("qaWallet.reads.length")==0,"wallet requested whilst signed out"
    # Deliver actual SDK sign-in callback. The startup/profile code restores user.
    page.evaluate("qaWallet.switchOwner('qa-wallet-a')")
    page.wait_for_function("window.user?.id==='qa-wallet-a'")
    home=page.locator('#mv116Paid')
    cabinet=page.locator('#mv77Coins .mv118CoinRow > span:last-child')
    def show_home(value):
        page.locator('nav [data-tab="profile"]').tap()
        expect(home).to_be_visible()
        expect(home).to_have_text('ムシコイン '+value)
    def show_gacha(value):
        page.locator('nav [data-tab="gacha"]').tap()
        expect(cabinet).to_be_visible()
        expect(cabinet).to_have_text('ムシコイン '+value)
    show_home('2,000,017')
    show_gacha('2,000,017')
    # Trap the first-account refresh before it can return. Account switch
    # and late response must not publish A's balance to B or alter A's storage.
    page.evaluate("""()=>{qaWallet.hold=true;document.dispatchEvent(new Event('mushiverse:shop-closed'));}""")
    page.wait_for_function("qaWallet.held.length>0")
    # Record visible stale UI at mutation boundaries after owner switches.
    page.evaluate("""()=>{window.qaLeak=[]; const examine=()=>{
      if(window.user?.id!=='qa-wallet-b')return;
      const nodes=[document.querySelector('#mv116Paid'),document.querySelector('#mv77Coins .mv118CoinRow > span:last-child'),document.querySelector('#mvPaidCoinBalance')];
      const visible=nodes.filter(e=>e?.getClientRects().length>0).map(e=>e.textContent);
      if(visible.some(t=>t.includes('2,000,000')||t.includes('2,000,017')))qaLeak.push(visible);
    };new MutationObserver(examine).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','class']});}""")
    page.evaluate("qaWallet.switchOwner('qa-wallet-b')")
    page.wait_for_function("window.user?.id==='qa-wallet-b'")
    expect(cabinet).not_to_contain_text('2,000,017')
    page.evaluate("qaWallet.release()")
    show_gacha('533')
    show_home('533')
    # A known zero from the verified B session must be readable as local 30.
    page.evaluate("""()=>{qaWallet.balances['qa-wallet-b']=0;document.dispatchEvent(new Event('mushiverse:shop-closed'));}""")
    expect(home).to_have_text('ムシコイン 30')
    show_gacha('30')
    # Sign out and verify no prior owner wallet is shown, then restore A.
    page.evaluate("qaWallet.switchOwner(null)")
    page.wait_for_function("window.user===null")
    expect(home).to_be_hidden()
    expect(cabinet).not_to_contain_text('2,000,017')
    expect(cabinet).not_to_contain_text('533')
    page.evaluate("qaWallet.switchOwner('qa-wallet-a')")
    page.wait_for_function("window.user?.id==='qa-wallet-a'")
    show_gacha('2,000,017')
    show_home('2,000,017')
    after=page.evaluate("""()=>['qa-wallet-a','qa-wallet-b'].map(id=>localStorage.getItem('mushiverse-v77-game:user:'+id))""")
    assert before==after,(before,after)
    assert page.evaluate("qaWallet.writes.length")==0,page.evaluate("qaWallet.writes")
    assert page.evaluate("qaLeak.length")==0,page.evaluate("qaLeak")
    reads=page.evaluate("qaWallet.reads")
    assert {x['owner'] for x in reads if x['action']=='unified_status'}=={A,B},reads
    assert not errors,errors
    print('Actual bundled home and gacha: restore A, delayed A refresh during B switch, correct B balance/zero, sign-out and restore A; no stale display, no mutation, local assets unchanged.')

def run_cold_restore(page,url):
    """A previously signed-in account's SDK refresh temporarily fails after reopening."""
    startup_sdk=SDK.replace("const s={owner:null,reads:[]", "const s={owner:A,restoreFailure:true,sessionReads:0,reads:[]")
    startup_sdk=startup_sdk.replace(
        "async getSession(){return {data:{session:sessionFor(s.owner)},error:null}},",
        "async getSession(){s.sessionReads++;if(s.restoreFailure)return {data:{session:null},error:{name:'AuthRetryableFetchError'}};return {data:{session:sessionFor(s.owner)},error:null}},")
    assert startup_sdk!=SDK
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
    page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body=startup_sdk))
    page.add_init_script(FIXTURE+"""
localStorage.setItem('mushiverse-v77-game:guest',JSON.stringify({coins:1234567,cards:[{name:'神威クワガタ',rarity:'SSR'}]}));
""")
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("window.qaWallet?.sessionReads>0 && !!document.getElementById('authRestoreRetry')")
    assert page.evaluate("typeof window.user==='undefined'")
    before=page.evaluate("""()=>['guest','user:qa-wallet-a','user:qa-wallet-b'].map(k=>localStorage.getItem('mushiverse-v77-game:'+k))""")
    page.locator('nav [data-tab=profile]').tap()
    if not page.locator('#authRestoreRetry').is_visible():page.locator('#mv86AdvancedToggle').tap()
    expect(page.locator('#authRestoreRetry')).to_be_visible()
    expect(page.locator('#authEmail')).to_have_count(0)
    expect(page.locator('#authPassword')).to_have_count(0)
    expect(page.locator('#mv116Paid')).to_be_hidden()
    page.locator('nav [data-tab=gacha]').tap()
    for selector in ['#mv77Claim','#mv77Draw','#mv77Ten']:
        expect(page.locator(selector)).to_be_disabled()
    assert '1,234,567' not in page.locator('#mv77Coins').text_content()
    page.locator('nav [data-tab=collection]').tap()
    page.locator('#mv90Filter').select_option('owned')
    expect(page.locator('#mv90CardList button.mv90Tile')).to_have_count(0)
    assert page.evaluate("qaWallet.writes.length===0 && qaWallet.reads.length===0")
    page.locator('nav [data-tab=profile]').tap()
    if not page.locator('#authRestoreRetry').is_visible():page.locator('#mv86AdvancedToggle').tap()
    page.evaluate("qaWallet.restoreFailure=false")
    page.locator('#authRestoreRetry').tap()
    page.wait_for_function("window.user?.id==='qa-wallet-a'")
    expect(page.locator('#authRestoreRetry')).to_have_count(0)
    expect(page.locator('#authEmail')).to_have_count(0)
    expect(page.locator('#mv116Paid')).to_have_text('ムシコイン 2,000,017')
    # A genuine logout remains a normal login form and does not leak A's wallet.
    page.evaluate("qaWallet.switchOwner(null)")
    page.wait_for_function("window.user===null")
    expect(page.locator('#authEmail')).to_have_count(1)
    expect(page.locator('#authRestoreRetry')).to_have_count(0)
    expect(page.locator('#mv116Paid')).to_be_hidden()
    page.evaluate("qaWallet.switchOwner('qa-wallet-b')")
    page.wait_for_function("window.user?.id==='qa-wallet-b'")
    expect(page.locator('#mv116Paid')).to_have_text('ムシコイン 533')
    assert page.evaluate("""()=>['guest','user:qa-wallet-a','user:qa-wallet-b'].map(k=>localStorage.getItem('mushiverse-v77-game:'+k))""")==before
    assert page.evaluate("qaWallet.writes.length===0")
    assert not errors,errors
    print('Actual iPhone-sized route: failed cold session restore shows retry, no password form or guest/account wallet reads or draws; retry restores A, real logout permits login, then B has only B balance; all ledgers unchanged.')


with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=b.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.set_default_timeout(10000)
        try:
            run(page,url)
            page.close()
            page=b.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.set_default_timeout(10000)
            run_cold_restore(page,url)
        finally: b.close()
