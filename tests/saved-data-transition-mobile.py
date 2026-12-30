"""Exact source bundle overwrite reheasal at the same WebView-like origin.
No live account or paid wallet access; this is browser storage, NOT an App Store binary install."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import json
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
(() => {
 if(window.top!==window)return;
 window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
  MushiverseCoins:{async openShop(){throw Error('Purchase forbidden')},async closeShop(){},async addListener(){return {remove(){}}}},
  MushiverseHaptics:{async impact(){}},
  MushiverseAuthStorage:{async readSession(){return {state:'missing'}},async storeSession(){},async forgetSession(){}}
 }};
 if(localStorage.getItem('qa-transition-seeded')===null){
  localStorage.setItem('qa-transition-seeded','once');
  localStorage.setItem('mushiverse-language-v1','ja');
  localStorage.setItem('mushiverse-screen-ambience','false');
  localStorage.setItem('mushiverse-battle-mute','true');
  const seed={
   'mushiverse-v77-game:user:qa-wallet-a':{coins:871,cards:[{name:'神威クワガタ',rarity:'SSR'},{name:'神威クワガタ',rarity:'SSR'},{name:'紅稜双翅ロクサ',rarity:'N'}],storyProgress:{cleared:['forest-01','forest-02'],settled:['fixture-battle01','fixture-battle02']}},
   'mushiverse-v77-game:user:qa-wallet-b':{coins:35,cards:[{name:'葉刻カディル',rarity:'SSR'}]},
   'mushiverse-v77-game:guest':{coins:51,cards:[{name:'神威クワガタ',rarity:'SSR'}]},
   'mushiverse-profile-v86:user:qa-wallet-a':{name:'採集家A'},
   'mushiverse-profile-v86:user:qa-wallet-b':{name:'採集家B'},
   'mushiverse-solo-growth-v1:user:qa-wallet-a':{xp:270,matches:4,wins:3,cards:{'神威クワガタ':{xp:80,wins:3,matches:4}},titles:['streak3']}
  };
  for(const [key,value] of Object.entries(seed))localStorage.setItem(key,JSON.stringify(value));
  localStorage.setItem('mushiverse-solo-tutorial-v1:user:qa-wallet-a','done');
 }
})();
"""
from_dir=Path(environ['TRANSITION_FROM_DIR']).resolve()
to_dir=Path(environ['TRANSITION_TO_DIR']).resolve()
active=[from_dir]
class Quiet(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(active[0]),**kwargs)
    def log_message(self,*args):pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
def storage(page):
    return page.evaluate("""()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('mushiverse-v77-game:')||k.startsWith('mushiverse-solo-growth-v1:')||k==='mushiverse-solo-tutorial-v1:user:qa-wallet-a'||k.startsWith('mushiverse-profile-v86:user:qa-wallet-')).sort().map(k=>[k,localStorage.getItem(k)]))""")
def verify(page,owner):
    page.wait_for_function("window.qaWallet?.listeners.length>=2&&typeof qaWallet.releaseInitial==='function'")
    page.evaluate("(owner)=>{qaWallet.owner=owner;qaWallet.releaseInitial()}",owner)
    page.wait_for_function("window.user?.id=== '"+owner+"'")
    page.locator('nav [data-tab=profile]').tap()
    expect(page.locator('#mv116Name')).to_have_text('採集家A')
    expect(page.locator('#mv86Posts')).to_have_text('3')
    expect(page.locator('#mv86Species')).to_have_text('2')
    story=page.locator('#mvStoryHome')
    expect(story).to_be_visible();story.get_by_role('button',name='冒険を始める').tap()
    expect(story.get_by_role('status')).to_contain_text('2/100クリア')
    page.locator('nav [data-tab=collection]').tap()
    page.locator('#mv90Filter').select_option('owned')
    expect(page.locator('#mv90CardList .mv90Tile')).to_have_count(2)
    assert page.evaluate("qaWallet.writes.length===0")
with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
        page.add_init_script(FIXTURE)
        page.goto(url,wait_until='domcontentloaded')
        verify(page,'qa-wallet-a')
        before=storage(page)
        assert json.loads(before['mushiverse-v77-game:user:qa-wallet-a'])['coins']==871
        assert json.loads(before['mushiverse-v77-game:user:qa-wallet-a'])['storyProgress']['cleared']==['forest-01','forest-02']
        assert len(json.loads(before['mushiverse-v77-game:user:qa-wallet-a'])['cards'])==3
        active[0]=to_dir
        # Same URL, same browser context and origin; no reseeding and no deletion.
        page.reload(wait_until='domcontentloaded')
        verify(page,'qa-wallet-a')
        after=storage(page)
        for key,value in before.items():assert after.get(key)==value,(key,before[key],after.get(key))
        page.evaluate("qaWallet.switchOwner('qa-wallet-b')")
        page.wait_for_function("window.user?.id==='qa-wallet-b'")
        page.locator('nav [data-tab=profile]').tap()
        expect(page.locator('#mv116Name')).to_have_text('採集家B')
        page.evaluate("qaWallet.switchOwner('qa-wallet-a')")
        page.wait_for_function("window.user?.id==='qa-wallet-a'")
        expect(page.locator('#mv116Name')).to_have_text('採集家A')
        assert page.evaluate("qaWallet.writes.length===0")
        final=storage(page)
        for key,value in before.items():assert final.get(key)==value,key
        print('BUNDLE_OVERWRITE_PASS',environ['TRANSITION_LABEL'],'seeded once; protected records untouched; no wallet writes',flush=True)
        browser.close()
