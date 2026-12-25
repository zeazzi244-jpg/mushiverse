"""Actual home / gacha entry with isolated wallet fixture. No native shop, production requests, or currency writes."""
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from os import environ
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url='http://127.0.0.1:'+str(server.server_port)+'/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':375,'height':667},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja'); localStorage.setItem('mushiverse-screen-ambience','false');")
        page.set_default_timeout(10000)
        page.goto(url,wait_until='domcontentloaded')
        page.evaluate("""()=>{
          window.fixture={id:'owner-test-a',free:1950000,paid:50000,fail:false,calls:[]};
          window.user={id:fixture.id};
          localStorage.setItem('mushiverse-v77-game:user:'+fixture.id,JSON.stringify({coins:0,cards:[]}));
          window.db={auth:{getSession:async()=>({data:{session:{access_token:'test',user:{id:fixture.id}}}})},functions:{invoke:async(name,{body})=>{
            if(name!=='paid-gacha-wallet')return {error:'offline'};
            fixture.calls.push(body.action);
            if(body.action==='legendary_status')return {data:{ok:true,legendary:{cap:3,issued:0,remaining:3,enabled:true}}};
            if(body.action!=='unified_status')throw Error('Unexpected wallet mutation attempt');
            if(fixture.fail)return {error:'connection failure'};
            return {data:{ok:true,balance:fixture.free+fixture.paid,free_balance:fixture.free,paid_balance:fixture.paid,paid_draws_enabled:true,draws:[],draws_enabled:true}};
          }}};
          document.dispatchEvent(new Event('mushiverse:profile-account'));window.dispatchEvent(new Event('pageshow'));
        }""")
        def expect_balance(n):
            expected=format(n,',')
            page.wait_for_function("n=>document.querySelector('#mv116Paid')?.textContent.includes(n) && document.querySelector('#mv77Coins .mv118CoinRow > span:last-child')?.textContent.includes(n)",arg=expected)
            assert page.locator('#mv116Paid').evaluate('e=>!e.hidden')
        expect_balance(2000000)
        assert page.locator('#mv116CoinsPlus').count()==0
        page.locator('nav [data-tab="gacha"]').click()
        expect_balance(2000000)
        page.evaluate("""()=>{fixture.id='owner-test-b';fixture.free=20;fixture.paid=10;window.user={id:fixture.id};localStorage.setItem('mushiverse-v77-game:user:'+fixture.id,JSON.stringify({coins:7,cards:[]}));document.dispatchEvent(new Event('mushiverse:profile-account'));window.dispatchEvent(new Event('pageshow'));}""")
        expect_balance(37)
        page.evaluate("()=>window.mushiverseCoinLinks.wallet('owner-test-a',2000000,true)")
        expect_balance(37)
        if page.locator('#mvPaidCoinPanel').is_hidden():page.locator('#mvGachaOptionsToggle').click()
        page.evaluate('fixture.fail=true')
        count=page.evaluate('fixture.calls.length')
        page.locator('#mvPaidCoinRefresh').evaluate('e=>e.click()')
        page.wait_for_function('n=>fixture.calls.length>n',arg=count)
        try:
            page.wait_for_function("document.querySelector('#mv116Paid')?.hidden && !document.querySelector('#mv77Coins .mv118CoinRow > span:last-child')?.textContent.includes('37') && document.querySelector('#mv77Coins .mv118CoinRow > span:last-child')?.textContent.includes('7')")
        except Exception:
            print(page.evaluate("()=>({home:document.querySelector('#mv116Paid')?.outerHTML,cabinet:document.querySelector('#mv77Coins')?.textContent,local:document.querySelector('#mv116Coins')?.textContent,message:document.querySelector('#mvPaidCoinMessage')?.textContent,actions:fixture.calls})"),flush=True)
            raise
        page.evaluate('fixture.fail=false')
        page.locator('#mvPaidCoinRefresh').evaluate('e=>e.click()')
        expect_balance(37)
        assert page.evaluate("fixture.calls.every(x=>['unified_status','legendary_status'].includes(x))")
        browser.close()
print('Actual home and cabinet: confirmed 2M aggregate without native shop, account switch, old callback isolation, failed status and recovery.')
