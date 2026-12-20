"""Exercise the actual offline battle tab on touch viewports, without any account or production API."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from os import environ
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for lang in ["ja","en","ko","zh-Hans","zh-Hant","es","fr","de"]:
            page=browser.new_page(viewport={"width":320,"height":568},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','"+lang+"')")
            if lang=="ja": page.clock.install()
            page.set_default_timeout(7000)
            page.goto(origin,wait_until="domcontentloaded")
            page.locator("#mvBattleNav").tap()
            expect(page.locator('#mvDuel .duelChip')).to_have_count(3)
            page.locator("#mvBattleV1Preview").tap()
            d=page.locator(".mvBattleV1Dialog")
            expect(d).to_have_attribute('lang',lang)
            expect(d.locator('.rpsLineup li')).to_have_count(3)
            d.locator('.rpsPrimary').tap()
            expect(d.get_by_role('meter')).to_have_count(2)
            expect(d.locator('.rpsGauge')).to_have_count(2)
            expect(d.locator('.rpsCard img')).to_have_count(2)
            page.wait_for_function("Array.from(document.querySelectorAll('.rpsCard img')).every(i=>i.complete && i.naturalWidth>0)")
            for side in ['player','cpu']:
                expect(d.locator('.mvBattleV1Panel[data-side='+side+'] h3')).to_contain_text('3/3')
                expect(d.locator('.mvBattleV1Panel[data-side='+side+'] .rpsBench [data-state=ready]')).to_have_count(2)
            hands=d.locator('[data-hand]')
            assert hands.count()==3
            assert hands.evaluate_all("""els=>els.every(el=>{const r=el.getBoundingClientRect();
               return r.width>=44&&r.height>=44&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})""")
            assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            if lang=="ja":
                page.evaluate('Math.random=()=>0.99')
                meter=d.locator('[data-side=cpu] [role=meter]')
                start=int(meter.get_attribute('aria-valuenow'))
                d.locator('[data-hand=scissors]').tap()
                end=int(meter.get_attribute('aria-valuenow'))
                expect(d.locator('.mvBattleV1Last')).to_contain_text('−'+str(start-end))
                expect(d.locator('.rpsHitSummary strong')).to_have_text('−'+str(start-end))
                d.locator('.rpsLog summary').tap()
                expect(d.locator('.rpsLog li')).to_have_count(1)
                # An entire rematch and its reward summary come from the same transitions as HP.
                for _ in range(90):
                    if d.locator('.rpsResult').count(): break
                    d.locator('[data-hand=scissors]').evaluate('el=>el.click()')
                verdict=d.locator('.rpsResult')
                expect(verdict).to_have_attribute('data-verdict','win')
                expect(verdict).to_contain_text('相手の最後のカードを倒した')
                expect(d.locator('.mvBattleV1Panel[data-side=cpu] .rpsBench i[data-state=out]')).to_have_count(3)
                expect(verdict).to_contain_text('獲得経験値 +0 XP')
                verdict.locator('.rpsPrimary').tap()
                expect(d.locator('.rpsLog')).to_have_count(0)
                expect(d.locator('.rpsBench i[data-state=out]')).to_have_count(0)
                # Timers pause while the app is hidden; one timeout resolves exactly one turn.
                d.locator('[data-hand=paper]').tap()
                page.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
                page.clock.fast_forward(31000)
                page.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
                expect(d.locator('.rpsLog li')).to_have_count(1)
                page.clock.fast_forward(31000)
                expect(d.locator('.rpsLog li')).to_have_count(2)
                expect(d.locator('.mvBattleV1Last')).to_contain_text('自動選択')
            page.close()
        browser.close()
print('Three-card RPS, two reserves per side, HP, actual art, controls and eight locales passed at 320px; knockouts, rematch, pause and timeout passed.')
