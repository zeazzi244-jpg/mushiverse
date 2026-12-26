"""Offline actual account gacha control and authenticated summary display; no real requests."""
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
        single=page.locator("#mvPaidCoinSingle")
        pity=page.locator("#mvAccountPity")
        expect(single).to_have_attribute("data-draw-source","legacy")
        expect(pity).to_contain_text("天井情報は未確認")
        page.evaluate("""()=>{qaGacha.summaryMode='verified';qaGacha.summaries['gacha-role-a']={status:'verified',pity:{sr_remaining:1,ssr_remaining:71,basis:'proven_history_lower_bound'}};qaGacha.setFunds(1000,0)}""")
        expect(single).to_have_attribute("data-draw-source","shared")
        expect(pity).to_contain_text("SR以上まで最大 1 回")
        expect(pity).to_contain_text("確認済み履歴から計算")
        page.evaluate("""()=>{qaGacha.summaries['gacha-role-a']={status:'verified',pity:{sr_remaining:30,ssr_remaining:100,basis:'committed_counter'}};qaGacha.rarity='SSR'}""")
        single.evaluate("e=>e.click()")
        overlay=page.locator("#mv88Reveal");expect(overlay).to_be_visible()
        overlay.locator(".mv88Close").evaluate("e=>e.click()")
        expect(overlay.locator(".mv88Results")).to_be_visible()
        overlay.locator(".mv88Close").evaluate("e=>e.click()")
        expect(pity).to_contain_text("SSR以上まで最大 100 回")
        assert page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==50
        page.evaluate("""()=>{qaGacha.summaries['gacha-role-b']={status:'verified',pity:{sr_remaining:5,ssr_remaining:7,basis:'committed_counter'}};qaGacha.switchOwner('gacha-role-b')}""")
        expect(pity).to_contain_text("SSR以上まで最大 7 回")
        page.evaluate("""()=>{qaGacha.summaryMode='unverified';qaGacha.setFunds(1000,0)}""")
        expect(pity).to_contain_text("天井情報は未確認")
        expect(single).not_to_have_attribute("data-draw-source","shared")
        assert page.evaluate("qaGacha.wallets['gacha-role-b'].spent")==0
        print("Actual cabinet: old-server compatibility, verified lower bound, one settled draw, owner switch and unverified fail closed passed")
        browser.close()
