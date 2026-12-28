"""Exact shipped build, signed-out guest only. No real accounts, purchase or production network."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
fixture=Path("tests/fixtures/first-partner-auth.js").read_text()
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((320,568),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.fulfill(body=fixture,content_type="application/javascript") if r.request.url.endswith("/assets/vendor/supabase/supabase.js") else r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("window.user===null&&typeof window.mushiverseOpenBattlePreview==='function'&&window.mushiverseGachaCatalogue?.length===400")
            assert page.evaluate("window.mushiverseFirstPartnerState?.('guest')===null")
            expect(page.locator("#mvFirstPartnerDialog")).not_to_be_visible()
            page.locator("#mvBattleNav").tap()
            d=page.locator(".mvBattleV1Dialog")
            expect(d).to_be_visible()
            expect(page.locator("#mvOnlineRoomDialog")).not_to_be_visible()
            expect(d.locator(".soloTutorial")).to_be_visible()
            d.locator('[data-tutorial-sample="0"]').tap()
            d.locator('[data-tutorial-hand="paper"]').tap()
            d.locator('[data-tutorial-skill="true"]').tap()
            d.locator('[data-tutorial-done="true"]').tap()
            expect(d.locator(".soloNotice")).to_contain_text("報酬なし")
            d.locator(".rpsPrimary").tap()
            expect(d.locator(".soloCompare")).to_have_count(2)
            page.clock.install()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
            d.locator(".rpsPrimary").evaluate("e=>e.click()")
            page.clock.run_for(3000)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            expect(d.locator(".mvBattleV1Panel")).to_have_count(2)
            expect(d.locator(".mvBattleV1Hands [data-hand]")).to_have_count(3)
            d.locator('[data-hand="rock"]').evaluate("e=>e.click()")
            page.clock.run_for(4000)
            assert page.evaluate("window.user===null")
            assert page.evaluate("(()=>{const w=JSON.parse(localStorage.getItem('mushiverse-v77-game:guest')||'{}');return !w.cards?.length&&!(w.coins>0)})()")
            # Close only the local practice dialog and browse public game information.
            page.clock.resume()
            d.evaluate("e=>e.close()")
            page.locator('nav [data-tab="gacha"]').tap()
            expect(page.locator('#mvPreDrawOdds')).to_be_visible()
            expect(page.locator('#mvPreDrawOdds')).to_contain_text('LR')
            page.locator('nav [data-tab="collection"]').tap()
            expect(page.locator("#mv90CardList .mv90Tile").first).to_be_visible()
            page.locator("#mv90CardList .mv90Tile").first.tap()
            expect(page.locator("#mv90Dialog")).to_be_visible()
            assert page.evaluate("window.user===null")
            assert page.evaluate("qaFirst.actions.every(x=>!['first_partner_v1','submit_invite_code','online_pilot_lobby_v1'].includes(x[0]))")
            page.close()
        browser.close()
print("Guest-only actual UI: CPU practice/10-sec hand/2D, no rewards, gacha odds, card catalogue detail; first-partner and online unavailable without auth; no real login or production network.")
