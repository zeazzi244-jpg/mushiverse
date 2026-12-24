"""Validate the actual mobile gacha viewport and compact battle preview."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in [(320,568),(390,690),(428,926)]:
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.add_init_script("""window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
                MushiverseCoins:{async openShop(){},async closeShop(){},async addListener(){}}}}""")
            page.goto(url,wait_until='domcontentloaded')
            page.evaluate("""()=>{
                window.user={id:'size-fixture'};
                localStorage.setItem('mushiverse-v77-game:user:size-fixture',JSON.stringify({coins:815902,cards:[]}));
                window.db={auth:{getSession:async()=>({data:{session:{user:window.user,access_token:'mock'}}})},
                  functions:{invoke:async(_, {body})=>({data:body.action==='unified_status'
                    ?{ok:true,balance:24,free_balance:24,paid_balance:0,draws:[],draws_enabled:true}
                    :{ok:true,legendary:null}})}};
                document.dispatchEvent(new Event('mushiverse:profile-account'));
                window.dispatchEvent(new Event('pageshow'));
                document.documentElement.style.setProperty('--safe-top','47px');
            }""")
            page.locator('nav [data-tab="gacha"]').tap()
            expect(page.locator('#mvPaidCoinSingle')).to_be_visible()
            assert page.locator('#globalLanguage').is_hidden()
            assert page.locator('.mvGachaRetiredGallery').is_hidden()
            assert page.locator('#mvPaidCoinHistory').is_hidden()
            assert page.locator('nav.nav button:visible').count()==4
            assert page.evaluate("""()=>document.documentElement.scrollWidth<=innerWidth &&
              [...document.querySelectorAll('nav.nav button')].filter(n=>n.getClientRects().length).every(n=>n.getBoundingClientRect().right<=innerWidth+1) &&
              document.querySelector('#mv77CoinsPlus').getBoundingClientRect().right<=innerWidth+1""")
            # Exercise the shipped battle entry, not the retired 30-second
            # mode selector and two/three-card preview.
            page.evaluate("""()=>{const [a,b]=window.mushiverseClassicCards;const key='mushiverse-v77-game:user:size-fixture';const save=JSON.parse(localStorage.getItem(key));save.cards=[a,a,b].map(({name,rarity})=>({name,rarity}));localStorage.setItem(key,JSON.stringify(save));}""")
            page.clock.install()
            page.locator('#mvBattleNav').tap()
            dialog=page.locator('.mvBattleV1Dialog')
            expect(dialog).to_be_visible()
            dialog.locator('[data-tutorial-skip="true"]').tap()
            expect(dialog.locator('.soloRosterRow')).to_have_count(2)
            dialog.locator('.soloRosterRow').first.tap()
            expect(dialog.locator('.soloCompare')).to_have_count(2)
            expect(dialog.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute('aria-pressed','true')
            dialog.locator('.solo3dChoice[data-mode=art]').tap()
            dialog.locator('.rpsPrimary').tap()
            expect(dialog.locator('.soloIntro')).to_have_text('READY')
            page.clock.run_for(3000)
            expect(dialog.locator('.mvBattleV1Panel')).to_have_count(2)
            expect(dialog.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10')
            hands=dialog.locator('.mvBattleV1Hands button')
            assert hands.count()==3
            boxes=[n.bounding_box() for n in hands.all()]
            assert all(b['height']>=44 and b['width']>=44 and b['y']+b['height']<=height+1 and b['x']+b['width']<=width+1 for b in boxes)
            wallet=lambda:page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:size-fixture'))")
            before=wallet()
            hands.first.evaluate('e=>e.click()')
            expect(hands.first).to_be_disabled()
            expect(dialog.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
            expect(dialog.locator('.rpsRoundReadout')).to_be_visible()
            dialog.locator('.mvBattleV1Top button').last.tap()
            expect(dialog).not_to_be_visible()
            assert wallet()==before
            page.reload(wait_until='domcontentloaded')
            assert wallet()==before
            page.close()
print('320/390/428px: compact wallet, four navigation tabs, 1v1 10-second battle, three hands and unchanged wallet after close/reload.')
