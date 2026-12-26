"""Actual shipped cabinet disclosure before any draw; no payment or wallet mutations."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        page=browser.new_page(viewport={"width":428,"height":926},is_mobile=True,has_touch=True,reduced_motion="reduce")
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
        page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
        page.goto(url,wait_until="domcontentloaded")
        page.wait_for_function("typeof window.mushiversePresentSettledGacha==='function'&&window.mushiverseClassicCards?.length>=100")
        page.evaluate("qaGacha.setup()")
        page.locator('nav [data-tab="gacha"]').tap()
        panel=page.locator('#mvPreDrawOdds')
        expect(panel).to_be_visible()
        expect(panel).to_contain_text('SSR 0.1%')
        expect(panel).to_contain_text('N 79.99%–80%')
        expect(panel).to_contain_text('LR 0%–0.01%')
        assert panel.evaluate("e=>!!(e.compareDocumentPosition(document.querySelector('.mvWoodMachine'))&Node.DOCUMENT_POSITION_FOLLOWING)")
        expect(page.locator('#mvPaidCoinSingle')).to_have_attribute('data-draw-source','legacy')
        expect(panel.locator('[data-odds-route]')).to_contain_text('1回: 旧端末コイン')
        page.evaluate("qaGacha.setFunds(50,0)")
        expect(page.locator('#mvPaidCoinSingle')).to_have_attribute('data-draw-source','shared')
        expect(page.locator('#mvPaidCoinTen')).to_have_attribute('data-draw-source','legacy')
        expect(panel.locator('[data-odds-route]')).to_contain_text('1回: ムシコイン（アカウント） / 10回: 旧端末コイン')
        panel.locator('summary').tap()
        expect(panel.locator('[data-odds-guarantee]')).to_be_visible()
        expect(panel.locator('[data-odds-guarantee]')).to_contain_text('30回以内SR以上')
        expect(panel.locator('[data-odds-individual]')).to_be_visible()
        for width in [320,390,428]:
            page.set_viewport_size({'width':width,'height':926})
            for locale in ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']:
                page.evaluate("lang=>{localStorage.setItem('mushiverse-language-v1',lang);document.dispatchEvent(new Event('mushiverse:language-changed'))}",locale)
                expect(panel).to_have_attribute('lang',locale)
                assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        assert page.evaluate("qaGacha.actions.every(a=>!['unified_draw','unified_receipt','starter_claim','claim_earned_bonus'].includes(a.action))")
        browser.close()
print('Actual cabinet: all base odds visible before draw, route switch and eight languages, no mutations.')
