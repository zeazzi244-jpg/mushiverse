"""Actual built-home recent cards and owner-scoped collection order.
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

def run(page,url):
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
    page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body=SDK))
    page.add_init_script(FIXTURE+"""
    localStorage.setItem('mushiverse-v77-game:guest',JSON.stringify({coins:0,cards:[{name:'QA_GUEST_SENTINEL',rarity:'N'}]}));
    const owned={
      'qa-wallet-a':[{name:'神威クワガタ',rarity:'SSR'},{name:'嵐峰角ヴォルネ',rarity:'SSR'},{name:'神威クワガタ',rarity:'SSR'}],
      'qa-wallet-b':[{name:'葉刻カディル',rarity:'SSR'}]
    };
    for(const [id,cards] of Object.entries(owned)){
      const k='mushiverse-v77-game:user:'+id;
      const value=JSON.parse(localStorage.getItem(k));value.cards=cards;localStorage.setItem(k,JSON.stringify(value));
    }
    """)
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("window.qaWallet?.listeners.length>=2 && typeof qaWallet.releaseInitial==='function'")
    page.locator('nav [data-tab="profile"]').tap()
    panel=page.locator('#mvHomeRecentCards')
    expect(panel).to_be_visible()
    expect(panel).not_to_contain_text('神威クワガタ')
    expect(panel).not_to_contain_text('QA_GUEST_SENTINEL')
    page.evaluate('qaWallet.releaseInitial()')
    page.wait_for_function('window.user===null')
    before=page.evaluate("""()=>['qa-wallet-a','qa-wallet-b'].map(id=>localStorage.getItem('mushiverse-v77-game:user:'+id))""")
    page.evaluate("qaWallet.switchOwner('qa-wallet-a')")
    page.wait_for_function("window.user?.id==='qa-wallet-a'")
    expect(panel.locator('.mvHomeRecentItems span')).to_have_count(2)
    assert panel.locator('.mvHomeRecentItems span').all_text_contents()==['SSR · 神威クワガタ','SSR · 嵐峰角ヴォルネ']
    panel.locator('button').tap()
    expect(page.locator('#collection')).to_be_visible()
    expect(page.locator('#mv90Sort')).to_have_value('newest')
    assert page.locator('#mv90CardList button.mv90Tile').first.get_attribute('data-card-name')=='神威クワガタ'
    page.locator('#mv90Sort').select_option('copiesAsc')
    expect(page.locator('#mv90Sort')).to_have_value('copiesAsc')
    page.locator('nav [data-tab="profile"]').tap()
    page.evaluate("qaWallet.switchOwner('qa-wallet-b')")
    page.wait_for_function("window.user?.id==='qa-wallet-b'")
    expect(panel.locator('.mvHomeRecentItems span')).to_have_count(1)
    expect(panel).to_contain_text('葉刻カディル')
    expect(panel).not_to_contain_text('神威クワガタ')
    page.evaluate("qaWallet.switchOwner(null)")
    page.wait_for_function("window.user===null")
    expect(panel).not_to_contain_text('葉刻カディル')
    page.evaluate("qaWallet.switchOwner('qa-wallet-a')")
    expect(panel).to_contain_text('神威クワガタ')
    after=page.evaluate("""()=>['qa-wallet-a','qa-wallet-b'].map(id=>localStorage.getItem('mushiverse-v77-game:user:'+id))""")
    assert before==after
    assert page.evaluate("qaWallet.writes.length")==0
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    print('Home recent cards: actual mobile home -> collection newest, duplicate recency, copiesAsc preserved, A/B/guest isolated, zero mutations.')

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=b.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.set_default_timeout(10000)
        try: run(page,url)
        finally: b.close()
