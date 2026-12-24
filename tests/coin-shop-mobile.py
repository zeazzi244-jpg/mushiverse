from playwright.sync_api import sync_playwright, expect
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory='www'))
Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 page=b.new_page(locale='ja-JP',viewport={'width':375,'height':667},is_mobile=True,has_touch=True,reduced_motion='reduce')
 page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
 # Use one mocked client for startup and later foreground/account reads.
 page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body="""
window.supabase={createClient(){return {auth:{onAuthStateChange(cb){fixture.authCallbacks.add(cb);return {data:{subscription:{unsubscribe(){fixture.authCallbacks.delete(cb)}}}}},async getSession(){return {data:{session:fixture.user?{user:fixture.user,access_token:'test'}:null},error:null}},async getUser(){return {data:{user:fixture.user},error:null}}},functions:{async invoke(name,{body}){if(name!=='paid-gacha-wallet')return {error:'offline'};
fixture.calls.push([name,body.action]);if(body.action==='legendary_status')return {data:{ok:true,legendary:{cap:3,issued:0,remaining:3,enabled:true}}};if(body.action!=='unified_status')throw Error('Unexpected wallet action');return {data:{ok:true,balance:fixture.amount,free_balance:0,paid_balance:fixture.amount,paid_draws_enabled:true,draws:[],draws_enabled:true}};}},async rpc(){return {data:[],error:null}}};}};
"""))
 page.set_default_timeout(3500)
 failures=[]
 page.on('pageerror',lambda e: failures.append(e.stack[:380]))
 page.add_init_script("""
 localStorage.setItem('mushiverse-language-v1','ja');
 window.fixture={open:0,impacts:0,amount:100,calls:[],authCallbacks:new Set(),user:{id:'fixture'}};
 localStorage.setItem('mushiverse-v77-game:user:fixture',JSON.stringify({coins:1000000,cards:[]}));
 window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
   MushiverseAuthStorage:{async readSession(){return {state:'missing'}},async storeSession(){},async forgetSession(){}},
   MushiverseCoins:{async openShop(){fixture.open++},async closeShop(){},async addListener(name,cb){fixture[name]=cb}},
   MushiverseHaptics:{async impact(){fixture.impacts++}}
 }};
 """)
 page.goto(url,wait_until='domcontentloaded')
 page.wait_for_function("window.user?.id==='fixture'")
 page.evaluate("document.dispatchEvent(new Event('mushiverse:profile-account'));window.dispatchEvent(new Event('pageshow'))")
 expect(page.locator('#mv116Paid')).to_have_text('ムシコイン 1,000,100',timeout=7000)
 assert page.evaluate("window.globalPreferredLanguage()")== 'ja'
 assert page.locator('#mv116Coins').is_hidden()
 assert page.locator('#mv116Free').text_content()==''
 page.wait_for_function("document.querySelector('#mv116Coins')?.textContent==='1,000,000'")
 def click_shop(selector,amount):
  trigger=page.locator(selector)
  trigger.scroll_into_view_if_needed()
  previous=page.evaluate('[document.body.dataset.screen,scrollY,fixture.open]')
  trigger.tap()
  page.wait_for_function('count=>fixture.open===count+1',arg=previous[2])
  trigger.evaluate('b=>b.click()')
  assert page.evaluate('fixture.open')==previous[2]+1
  page.evaluate('amount=>{fixture.amount=amount;fixture.shopClosed()}',amount)
  page.wait_for_function("amount=>document.querySelector('#mv116Paid').textContent.includes((1000000+amount).toLocaleString('ja-JP'))",arg=amount)
  assert page.evaluate('[document.body.dataset.screen,scrollY]')==previous[:2]
  assert trigger.evaluate('b=>document.activeElement===b')
  assert page.locator('#mv116Coins').text_content()=='1,000,000'
 click_shop('#mv116CoinsPlus',200)
 assert page.evaluate('fixture.impacts')==0
 page.emulate_media(reduced_motion='no-preference')
 page.locator('nav [data-tab="gacha"]').click()
 assert page.locator('#mvGachaMode').count()==0
 assert page.locator('#mv86GachaMount').is_visible()
 assert page.locator('#mvPaidCoinPanel').is_hidden()
 assert page.locator('#mvGachaOptionsToggle').is_visible()
 assert page.locator('#mv101Machine').count()==1
 page.locator('#mvGachaOptionsToggle').tap()
 assert page.locator('#mvPaidCoinPanel').is_visible()
 assert page.locator('#gacha > .mvSectionIntro').is_hidden()
 assert page.locator('header .topstats').is_hidden()
 assert page.locator('header #globalLanguage').is_hidden()
 assert page.locator('#mv116Hud').is_hidden()
 assert page.locator('.mvGachaRetiredGallery').is_hidden()
 assert page.locator('#mvPaidCoinHistory').is_hidden()
 assert page.locator('#mv116GoGacha').is_hidden()
 assert page.locator('#mvOneOddsSummary').is_visible()
 assert page.locator('.mvAlbaPaidOdds').is_hidden()
 assert 'LR' not in page.locator('#mvPaidCoinSingle').text_content()
 assert 'LR' not in page.locator('#mvPaidCoinTen').text_content()
 assert page.locator('#mv101Machine #mvPaidCoinSingle').is_visible()
 assert page.locator('#mv101Machine #mvPaidCoinTen').is_visible()
 assert page.locator('#mvPaidCoinSingle').get_attribute('data-draw-source')=='shared'
 assert page.locator('#mvPaidCoinTen').get_attribute('data-draw-source')=='legacy'
 assert page.locator('#mv77Draw').is_hidden()
 assert page.locator('#mv77Ten').is_hidden()
 click_shop('#mv77CoinsPlus',300)
 assert page.locator('#mvPaidCoinBalancePlus').is_hidden()
 page.locator('#mvOneOddsSummary').click()
 click_shop('#mvPaidCoinBalancePlus',400)
 assert page.evaluate('fixture.impacts')==2
 assert page.evaluate("fixture.calls.every(([service,action])=>service==='paid-gacha-wallet'&&['unified_status','legendary_status'].includes(action))"),page.evaluate('fixture.calls')
 labels=set()
 for width in [320,375,390,430]:
  page.set_viewport_size({'width':width,'height':667})
  for locale in ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']:
   page.evaluate("""lang=>{localStorage.setItem('mushiverse-language-v1',lang);document.dispatchEvent(new Event('mushiverse:language-changed'))}""",locale)
   assert page.locator('.mvShopPlus:visible').count()==2
   labels.add(page.locator('#mv116CoinsPlus').get_attribute('aria-label'))
   errors=page.evaluate("""()=>[...document.querySelectorAll('.mvShopPlus')].flatMap(b=>{
     const r=b.getBoundingClientRect(),group=b.parentNode,amt=group.firstElementChild;
     return b.getClientRects().length===0||r.left>=0&&r.right<=innerWidth&&r.width>=44&&r.height>=44&&
       amt.getBoundingClientRect().right<=r.left+.5&&group.scrollWidth<=group.clientWidth+1?
       []:[[b.id,r.x,r.width,r.height,group.scrollWidth,group.clientWidth]]
   })""")
   assert not errors,(locale,width,errors)
 assert len(labels)==8,labels
 print('32 viewport/language combinations, compact gacha entry points, no charge, return focus, haptics and paid refresh OK')
 page.set_viewport_size({'width':320,'height':568})
 assert page.locator('nav.nav button:visible').count()==4,page.locator('nav.nav button:visible').evaluate_all('(buttons)=>buttons.map(b=>[b.id,b.dataset.tab,b.textContent])')
 assert page.locator('#mvWalletNav').count()==0
 assert page.locator('#mvPaidCoinPanel').is_visible()
 assert page.locator('#mv86GachaMount').is_visible()
 assert page.locator('#mvPaidCoinPanel').is_visible()
 for tab in ['profile','gacha','collection']:
  page.locator('nav [data-tab="'+tab+'"]').click()
  selector='#mv77CoinsPlus' if tab=='gacha' else '#mv116CoinsPlus'
  assert page.locator(selector).is_visible(),tab
  assert page.locator(selector).evaluate('b=>b.getBoundingClientRect().right<=innerWidth'),tab
 print('One signed-in gacha entry, one cabinet, one pair of draw controls, correct funding source and three content tabs OK')
 page.locator('nav [data-tab="gacha"]').tap()
 page.evaluate("document.body.classList.add('mv128Kids');document.dispatchEvent(new Event('mushiverse:profile-account'))")
 assert not page.locator('.mvShopPlus:visible').count()
 assert page.locator('#mvGachaMode').count()==0
 assert page.locator('#mvPaidCoinPanel').is_hidden()
 assert page.locator('#mv86GachaMount').is_visible()
 page.evaluate("document.body.classList.remove('mv128Kids');fixture.user=null;for(const cb of fixture.authCallbacks)cb('SIGNED_OUT',null)")
 page.wait_for_function('window.user===null')
 page.locator('#mv77CoinsPlus').tap()
 page.wait_for_selector('#mvShopNotice:not(:empty)')
 assert page.evaluate('fixture.open')==3
 assert page.locator('#mv116Paid').is_hidden()
 page.locator('nav [data-tab="gacha"]').tap()
 assert page.locator('#mvGachaMode').count()==0
 assert page.locator('#mv86GachaMount').is_visible()
 assert page.locator('nav.nav button:visible').count()==4
 print('Kids mode, sign-out and sign-in prompt OK')
 assert not failures,failures
 b.close()
server.shutdown()
