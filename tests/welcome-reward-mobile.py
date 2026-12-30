"""Actual home entry on three iPhone-sized browser viewports; isolated mock auth/RPC."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

setup="""({off,hold})=>{
 qaGacha.setup();
 const q=window.qaWelcome={off,hold,receipts:{},calls:[],releases:[]};
 window.db.auth.getSession=async()=>({data:{session:{access_token:'fixture-'+qaGacha.owner,user:{id:qaGacha.owner}}}});
 window.db.rpc=(name,params)=>{
  if(name!=='welcome_reward_v1')return Promise.resolve({data:null,error:null});
  if(Object.keys(params).join(',')!=='p_action')throw Error('client writable gift fields');
  return {setHeader:async(key,value)=>{
   const who=value.replace('Bearer fixture-','');
   if(key!=='Authorization'||!qaGacha.wallets[who])throw Error('unbound token');
   q.calls.push([who,params.p_action]);
   let state=q.off?'off':who==='gacha-role-b'?'ineligible':q.receipts[who]?'received':'ready';
   if(params.p_action==='claim'&&state==='ready'){
    q.receipts[who]=true;qaGacha.wallets[who].free+=100;state='received';
    if(q.hold)await new Promise(resolve=>q.releases.push(resolve));
   }
   return {data:{version:'welcome100-v1',owner:who,amount:100,state},error:null};
  }};
 };
}"""

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            for mode in ['off','ready','race']:
                page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
                page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
                page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
                page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
                page.goto(url,wait_until='domcontentloaded')
                page.wait_for_function("document.querySelector('#mv86ProfileBody')&&window.mushiverseGachaCatalogue?.length===400")
                page.evaluate(setup,{'off':mode=='off','hold':mode=='race'})
                panel=page.locator('#mvWelcomeGift')
                bell=page.locator('#mvHomeAnnouncementsOpen')
                badge=bell.locator('.mvHomeAnnouncementsBadge')
                page.wait_for_function("qaWelcome.calls.length>=1")
                if mode=='off':
                    page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:onboarding-home-ready',{detail:{owner:'gacha-role-a'}}))")
                    page.wait_for_timeout(200);expect(panel).to_have_count(0)
                    expect(bell).to_have_attribute('aria-expanded','false')
                    assert page.evaluate("qaWelcome.calls.every(c=>c[1]==='status')")
                    assert page.evaluate("qaGacha.wallets['gacha-role-a'].free")==24
                elif mode=='ready':
                    expect(badge).to_have_text('1')
                    assert page.evaluate("qaWelcome.calls.every(c=>c[1]==='status')")
                    assert page.evaluate("qaGacha.wallets['gacha-role-a'].free")==24
                    expect(bell).to_have_attribute('aria-expanded','false')
                    page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:onboarding-home-ready',{detail:{owner:'gacha-role-b'}}))")
                    expect(bell).to_have_attribute('aria-expanded','false')
                    page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:onboarding-home-ready',{detail:{owner:'gacha-role-a'}}))")
                    expect(panel).to_be_visible()
                    expect(bell).to_have_attribute('aria-expanded','true')
                    assert page.evaluate("qaWelcome.calls.every(c=>c[1]==='status')")
                    assert page.evaluate("qaGacha.wallets['gacha-role-a'].free")==24
                    expect(panel.locator('#mvWelcomeGiftRetry')).to_have_text('100ムシコインを受け取る')
                    panel.locator('#mvWelcomeGiftRetry').tap()
                    expect(panel).to_contain_text('無料ムシコイン100枚をプレゼントしました！')
                    expect(badge).to_be_hidden()
                    assert panel.evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.width>0}")
                    assert page.evaluate("qaGacha.wallets['gacha-role-a'].free")==124
                    page.wait_for_function("document.getElementById('mvPaidCoinBalance')?.textContent?.includes('124')")
                    assert page.evaluate("qaWelcome.calls.filter(c=>c[1]==='claim').length")==1
                    page.evaluate("qaGacha.switchOwner('gacha-role-b')")
                    expect(panel).to_have_count(0)
                    page.wait_for_function("qaWelcome.calls.some(c=>c[0]==='gacha-role-b')")
                    assert page.evaluate("qaGacha.wallets['gacha-role-b'].free")==24
                    page.evaluate("qaGacha.switchOwner('gacha-role-a')")
                    bell.tap();expect(panel).to_be_visible()
                    expect(panel).to_contain_text('無料ムシコイン100枚をプレゼントしました！')
                    assert page.evaluate("qaWelcome.calls.filter(c=>c[1]==='claim').length")==1
                else:
                    expect(badge).to_have_text('1')
                    assert page.evaluate("qaWelcome.calls.every(c=>c[1]==='status')")
                    bell.tap();expect(panel).to_be_visible()
                    panel.locator('#mvWelcomeGiftRetry').tap()
                    page.wait_for_function("qaWelcome.releases.length===1")
                    expect(panel).to_contain_text('受け取りを確認中')
                    page.evaluate("qaGacha.switchOwner('gacha-role-b')")
                    expect(panel).to_have_count(0)
                    page.evaluate("qaWelcome.releases.shift()()")
                    page.wait_for_timeout(200)
                    expect(panel).to_have_count(0)
                    assert page.evaluate("qaGacha.wallets['gacha-role-b'].free")==24
                    page.evaluate("qaGacha.switchOwner('gacha-role-a')")
                    bell.tap();expect(panel).to_be_visible()
                    expect(panel).to_contain_text('無料ムシコイン100枚をプレゼントしました！')
                    assert page.evaluate("qaWelcome.calls.filter(c=>c[1]==='claim').length")==1
                assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')).coins")==1500
                assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-b')).coins")==19
                page.close()
        browser.close()
print('PASS: 3 viewport bell entry, OFF invisible, unread badge, explicit claim only, exact +100 receipt, server wallet refresh, account switch and late response isolation, local balances unchanged.')
