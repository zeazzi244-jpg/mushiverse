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
 page=b.new_page(viewport={'width':375,'height':667},is_mobile=True,has_touch=True,reduced_motion='no-preference')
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
 page.wait_for_function("document.querySelector('#mvPaidCoinSingle')?.dataset.drawSource==='legacy'")
 pre=page.locator('#mv88Reveal .mvWoodPrelude')
 orb=page.locator('#mv88Reveal .mv88CapsuleOrb')
 with page.expect_response(lambda r: r.url.endswith('/assets/gacha/wood-crank.svg') and r.ok):
  single.tap()
 assert pre.is_visible()
 styles=pre.evaluate("""el=>{const s=getComputedStyle(el,'::after');return [s.animationName,s.backgroundImage,s.transform]}""")
 assert styles[0]=='mvWoodAxleSpin' and 'wood-crank.svg' in styles[1],styles
 initial=styles[2]
 page.wait_for_function("""initial=>{
  const e=document.querySelector('#mv88Reveal .mvWoodPrelude');
  const t=e&&getComputedStyle(e,'::after').transform;
  return t&&t!==initial&&t!=='none'
 }""",arg=initial)
 assert pre.locator('.mvDeluxeDrop').count()==1
 if __import__('os').environ.get('VISUAL_PREVIEW'):
  page.screenshot(path='/tmp/mv-crank.png')
 orb.wait_for(state='visible')
 assert orb.evaluate("e=>getComputedStyle(e).backgroundImage.split('gradient').length>=6")
 assert orb.evaluate("e=>getComputedStyle(e,'::after').content")=='""'
 if __import__('os').environ.get('VISUAL_PREVIEW'):
  page.screenshot(path='/tmp/mv-shell.png')
 page.locator('#mv88Reveal .mv88Close').tap()
 page.locator('#mv88Reveal .mv88Close').tap()
 page.wait_for_selector('#mv88Reveal',state='detached')
 page.evaluate("fixture.amount=550;document.dispatchEvent(new Event('mushiverse:shop-closed'))")
 page.wait_for_function("document.querySelector('#mvPaidCoinSingle')?.dataset.drawSource==='shared'")
 single.tap()
 pre.wait_for(state='visible')
 assert pre.evaluate("e=>getComputedStyle(e,'::after').animationName")=='mvWoodAxleSpin'
 page.locator('#mv88Reveal .mv88Close').tap()
 page.locator('#mv88Reveal .mv88Close').tap()
 page.wait_for_selector('#mv88Reveal',state='detached')
 assert page.evaluate("fixture.spent===50")
 page.emulate_media(reduced_motion='reduce')
 single.tap()
 page.wait_for_selector('#mv88Reveal .mv88Results:not([hidden])')
 assert not pre.is_visible()
 assert not failures,failures
 b.close()
server.shutdown()
print('Wooden crank turns on a real tap, custom asset loads, polished shell renders, reduced motion skips the turn.')
