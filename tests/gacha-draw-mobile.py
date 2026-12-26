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
 page.set_default_timeout(3500)
 failures=[]
 page.on('pageerror',lambda e: failures.append(e.stack[:380]))
 page.add_init_script("""
 window.fixture={open:0,impacts:0,amount:24,calls:[],spent:0,history:[]};
 window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
   MushiverseCoins:{async openShop(){fixture.open++},async closeShop(){},async addListener(name,cb){fixture[name]=cb}},
   MushiverseHaptics:{async impact(){fixture.impacts++}}
 }};
 """)
 page.goto(url,wait_until='domcontentloaded')
 page.evaluate("""()=>{
   window.user={id:'fixture'};
   localStorage.setItem('mushiverse-v77-game:user:fixture',JSON.stringify({coins:1000000,cards:[]}));
   window.db={auth:{getSession:async()=>({data:{session:{access_token:'test',user:{id:'fixture'}}}})},
    functions:{invoke:async(name,{body})=>{
      if(name!=='paid-gacha-wallet')return {error:'offline'};
      fixture.calls.push([name,body.action]);
      if(body.action==='legendary_status')return {data:{ok:true,legendary:{cap:3,issued:0,remaining:3,enabled:true}}};
      if(body.action==='unified_draw'){
        const cost=body.count===10?450:50;
        fixture.spent+=cost;fixture.amount-=cost;
        const results=Array.from({length:body.count},()=>({card_id:1,rarity:'N'}));
        const row={draw_id:body.draw_id,draw_count:body.count,coins_spent:cost,results,created_at:'2026-12-19T07:00:00Z'};
        fixture.history=[row,...fixture.history];
        return {data:{ok:true,replayed:false,...row,balance:fixture.amount,free_balance:fixture.amount,paid_balance:0}};
      }
      if(body.action!=='unified_status')throw Error('Unexpected wallet action');
      return {data:{ok:true,balance:fixture.amount,free_balance:fixture.amount,paid_balance:0,paid_draws_enabled:false,draws:fixture.history,draws_enabled:true}};
    }}};
   document.dispatchEvent(new Event('mushiverse:profile-account'));
   window.dispatchEvent(new Event('pageshow'));
 }""")

 page.locator('nav [data-tab="gacha"]').tap()
 single=page.locator('#mvPaidCoinSingle')
 ten=page.locator('#mvPaidCoinTen')
 page.wait_for_function("document.querySelector('#mvPaidCoinSingle')?.dataset.drawSource==='legacy'")
 def local():
  return page.evaluate("""()=>JSON.parse(localStorage.getItem('mushiverse-v77-game:user:fixture'))""")
 before=local()
 single.tap()
 page.wait_for_selector('#mv88Reveal .mv88Results:not([hidden])')
 assert local()['coins']==before['coins']-50 and len(local()['cards'])==len(before['cards'])+1
 page.locator('#mv88Reveal .mv88Close').tap()
 page.wait_for_selector('#mv88Reveal',state='detached')
 assert single.is_enabled(), "signed-in legacy button stayed disabled after closing the result"
 assert ten.is_enabled(), "10-draw stayed disabled after closing the result"
 ten.tap()
 page.wait_for_selector('#mv88Reveal .mv88IndividualCard[data-card-index="1"]')
 # Ten draws remain sequential with reduced motion. Allow ten verified NEW
 # discoveries to hold for 1.8s each before the same settled result appears.
 page.wait_for_selector('#mv88Reveal .mv88Results:not([hidden])',timeout=23000)
 assert page.locator('#mv88Reveal .mv88Card').count()==10
 assert local()['coins']==before['coins']-500 and len(local()['cards'])==len(before['cards'])+11
 page.locator('#mv88Reveal .mv88Close').tap()
 page.wait_for_selector('#mv88Reveal',state='detached')
 assert page.evaluate("fixture.spent===0")
 page.evaluate("fixture.amount=550;document.dispatchEvent(new Event('mushiverse:shop-closed'))")
 page.wait_for_function("document.querySelector('#mvPaidCoinSingle')?.dataset.drawSource==='shared'")
 single.tap()
 page.wait_for_selector('#mv88Reveal .mv88Results:not([hidden])')
 assert page.evaluate("fixture.spent===50")
 assert local()['coins']==before['coins']-500
 page.locator('#mv88Reveal .mv88Close').tap()
 page.wait_for_selector('#mv88Reveal',state='detached')
 assert single.is_enabled() and ten.is_enabled()
 assert page.evaluate("fixture.calls.filter(([,action])=>action==='unified_draw').length===1")
 # A corrupted on-device ledger may still have valuable unreadable records.
 # Reopening must not grant or overwrite it, and restoration must work on the same login.
 valid=local();valid['freeCoinGrantV2']=True
 raw='{"coins":921,"cards":[{"name":"owned"}],'
 page.evaluate("""raw=>{window.user.app_metadata={mushiverse_free_coin_grant_v2:1000};fixture.amount=24;localStorage.setItem('mushiverse-v77-game:user:fixture',raw);window.dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('mushiverse:shop-closed'));}""",raw)
 page.wait_for_function("document.querySelector('#mvPaidCoinSingle')?.dataset.drawSource===''")
 assert single.is_disabled() and ten.is_disabled()
 assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:fixture')")==raw
 assert page.evaluate("window.user.id==='fixture'&&fixture.spent===50")
 page.evaluate("""value=>{localStorage.setItem('mushiverse-v77-game:user:fixture',JSON.stringify(value));window.dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('mushiverse:shop-closed'));}""",valid)
 page.wait_for_function("document.querySelector('#mvPaidCoinSingle')?.dataset.drawSource==='legacy'")
 single.tap()
 page.wait_for_selector('#mv88Reveal .mv88Results:not([hidden])')
 assert local()['coins']==valid['coins']-50 and local()['cards'][:len(valid['cards'])]==valid['cards'] and len(local()['cards'])==len(valid['cards'])+1
 assert page.evaluate("window.user.id==='fixture'&&fixture.spent===50")
 page.locator('#mv88Reveal .mv88Close').tap()
 page.wait_for_selector('#mv88Reveal',state='detached')
 assert single.is_enabled()
 print('Recovered protected legacy ledger with same login, no duplicate grant and exactly one explicit debit.')
 assert not failures,failures
 b.close()
server.shutdown()
print('Actual taps: legacy single and ten, result close, shared receipt reveal, no cross-wallet debit or extra draws.')
