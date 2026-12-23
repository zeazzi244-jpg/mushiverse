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
        for width,height in [(320,568),(390,690),(428,812)]:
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
            page.locator('#mvBattleNav').tap()
            page.locator('#mvBattleV1Preview').tap()
            dialog=page.locator('.mvBattleV1Dialog')
            dialog.get_by_role('button',name='1対1',exact=True).tap()
            if width==428:
                dialog.get_by_role('button',name='閉じる ×').tap()
                page.evaluate('''()=>{
                    const [a,b]=window.mushiverseClassicCards;
                    const key='mushiverse-v77-game:user:size-fixture';
                    const save=JSON.parse(localStorage.getItem(key));
                    save.cards=[a,a,a,a,b].map(({name,rarity})=>({name,rarity}));
                    localStorage.setItem(key,JSON.stringify(save));
                }''')
                page.locator('#mvBattleNav').tap()
                page.locator('#mvBattleV1Preview').tap()
                dialog.get_by_role('button',name='1対1',exact=True).tap()
                expect(dialog.locator('.mvBattlePrep p').first).to_contain_text('ダブり強化＋2')
                select=dialog.get_by_label('出す虫を選ぶ')
                expect(select.locator('option')).to_have_count(2)
                select.select_option('1')
                expect(dialog.locator('.mvBattlePrep p').first).not_to_contain_text('ダブり強化')
                select.select_option('0')
                expect(dialog.locator('.mvBattlePrep p').first).to_contain_text('ダブり強化＋2')
            dialog.get_by_role('button',name='王道じゃんけん',exact=True).tap()
            dialog.get_by_role('button',name='1対1バトル開始',exact=True).tap()
            expect(dialog.get_by_role('meter')).to_have_count(2)
            expect(dialog.locator('#mvBattleV1ChoiceTimer')).to_have_text('残り 30 秒')
            hands=dialog.locator('.mvBattleV1Hands button')
            assert hands.count()==3
            boxes=[n.bounding_box() for n in hands.all()]
            assert len({b['y'] for b in boxes})==1
            assert all(b['y']+b['height']<=height and b['x']+b['width']<=width for b in boxes)
            if environ.get('VISUAL_PREVIEW') and width==390:page.screenshot(path='/tmp/mv-fit-battle.png')
            page.evaluate('Math.random=()=>0')  # CPU always picks rock in Classic.
            hands.first.tap()
            expect(dialog.locator('.mvBattleV1Status')).to_contain_text('ターン 2')
            if width==390:
                def saved():
                    return page.evaluate("""()=>JSON.parse(localStorage.getItem(
                       'mushiverse-v77-game:user:size-fixture'))""")
                def play_all(hand):
                    button=dialog.locator(f'[data-hand="{hand}"]')
                    for _ in range(80):
                        if button.count()==0: break
                        button.tap()
                    else: raise AssertionError('match did not end')
                play_all('paper')
                expect(dialog.get_by_text('勝利報酬：虫コイン ＋3')).to_be_visible()
                assert saved()['coins']==815905 and saved()['cards']==[]
                expect(page.locator('#mv77Coins')).to_contain_text('815,905')
                dialog.get_by_role('button',name='もう一度遊ぶ').tap()
                assert saved()['coins']==815905
                play_all('scissors')
                expect(dialog.locator('.rpsResult[data-verdict=loss]')).to_be_visible()
                assert saved()['coins']==815905
                dialog.get_by_role('button',name='もう一度遊ぶ').tap()
                hands.first.tap()
                dialog.get_by_role('button',name='閉じる ×').tap()
                assert saved()['coins']==815905
                page.reload(wait_until='domcontentloaded')
                assert saved()['coins']==815905
            page.close()
print('320/390/428px: one horizontal language row, wallet fits, four nav tabs, HP/clock/three hands visible without scrolling.')
