from playwright.sync_api import sync_playwright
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
 page=b.new_page(viewport={'width':375,'height':667},is_mobile=True,has_touch=True,reduced_motion='reduce')
 page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
 page.on("pageerror",lambda e: print(str(e)[:100],e.stack[:240]))
 page.goto(url,wait_until='domcontentloaded')
 page.set_default_timeout(3500)
 page.wait_for_selector('#hubSearch')
 page.evaluate("""()=>{
 window.user={id:'me'};
 window.follows=[{follower_id:'other',followed_id:'me'}];
 const tables={
   insect_posts:[{id:1,user_id:'me',insect_name:'オオムラサキ',created_at:'2026-12-10T01:02:00Z'},
     {id:2,user_id:'me',insect_name:'オオムラサキ',created_at:'2026-12-09T01:02:00Z'},
     {id:3,user_id:'other',insect_name:'<b>Test</b>',created_at:'2026-12-01T01:02:00Z'}],
   gacha_collection_leaderboard:[{user_id:'other',display_name:'Forest'}],
   user_follows:follows,gacha_coin_wallets:[{user_id:'me',balance:50}],
   gacha_paid_draws:[{user_id:'me',coins_spent:50,created_at:'2026-12-10T01:02:00Z'}],
   gacha_coin_purchase_credits:[{user_id:'me',coins:100,verified_at:'2026-12-09T01:02:00Z'}],
   gacha_coin_spends:[{user_id:'not-me',coins:9999}]
 };
 window.db={functions:{invoke:async(fn,{body})=>{window.report=[fn,body.details];return {data:{report_id:1}}}},
 from(name){
   let data=tables[name]||[],del=false;
   return {select(){return this},order(){return this},range(){return this},limit(){return this},
   eq(k,v){data=data.filter(x=>x[k]===v);return this},
   neq(k,v){data=data.filter(x=>x[k]!==v);return this},
   in(k,v){data=data.filter(x=>v.includes(x[k]));return this},
   ilike(k,v){data=data.filter(x=>x[k].includes(v.slice(1,-1)));return this},
   delete(){del=true;return this},insert(row){follows.push(row);return this},
   then(done){if(del)for(const r of data)follows.splice(follows.indexOf(r),1);done({data,count:data.length})}}
 }};
 document.dispatchEvent(new Event('mushiverse:profile-account'));
 }""")
 hub=page.locator('#mvHub')
 def tap(label): hub.get_by_role('button',name=label,exact=True).click()
 def show(tab): page.locator('[data-hub='+tab+']').click()
 for locale in ['ja','ko','zh-Hans','zh-Hant','fr','es','de','en']:
  page.evaluate("""locale=>{localStorage.setItem('mushiverse-language-v1',locale);document.dispatchEvent(new Event('mushiverse:language-changed'))}""",locale)
  assert page.locator('#mv86Stats button').count()==8
  assert page.evaluate('document.body.scrollWidth<=innerWidth'),locale
  show('level')
  assert hub.get_attribute('lang')==locale and 'XP' in hub.inner_text(),hub.inner_text()
  page.keyboard.press('Escape')
 print('8 locales OK')
 show('species')
 assert hub.locator('article').count()==1
 tap('Close')
 show('posts')
 assert hub.locator('article').count()==2
 tap('Close')
 show('coins')
 assert '+100' in hub.inner_text() and '-50' in hub.inner_text() and '9999' not in hub.inner_text()
 tap('Close')
 show('followers')
 tap('Forest ›')
 assert '<b>Test</b>' in hub.inner_text()
 tap('Follow')
 tap('‹ Back')
 tap('Close')
 show('following')
 tap('Forest ›')
 tap('Unfollow')
 assert page.evaluate('follows.length')==1
 tap('Close')
 page.locator('#hubSearch').click()
 hub.locator('input').fill('For')
 tap('Find people')
 tap('Forest ›')
 tap('Report')
 hub.locator('textarea').fill('fixture')
 tap('Send report')
 assert page.evaluate('window.report')==['submit-report','Profile other · fixture']
 tap('‹ Back')
 tap('Hide author on this device')
 assert hub.locator('input').input_value()=='For' and 'Forest' not in hub.inner_text()
 page.evaluate("window.user=null;document.dispatchEvent(new Event('mushiverse:profile-account'))")
 assert not hub.is_visible()
 print('Records, wallet, relationships, search, report, local hide and logout OK')
 b.close()
server.shutdown()
