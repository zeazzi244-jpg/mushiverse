"""Actual settled manual reveal, no live wallet or network."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
with ThreadingHTTPServer(("127.0.0.1",0), partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((320,568),(390,844),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="no-preference")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');window.pachinkoCues=[];document.addEventListener('mushiverse:gacha-pachinko-cue',e=>pachinkoCues.push(e.detail));")
            page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("typeof mushiverseCreatePachinkoGachaController==='function' && typeof mushiversePresentSettledGacha==='function'&&mushiverseClassicCards?.length>=100")
            page.evaluate("qaGacha.setup()");page.locator('nav [data-tab="gacha"]').tap()
            page.clock.install()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
            page.evaluate("""()=>{const cards=Array.from({length:10},(_,i)=>({name:mushiverseClassicCards[0].name,rarity:i===0?'SSR':'N'}));if(!mushiversePresentSettledGacha(cards))throw Error('presentation refused')}""")
            overlay=page.locator("#mv88Reveal");omen=overlay.locator(".mvPachinkoOmen");cells=overlay.locator(".mv88CapsuleCell")
            page.clock.run_for(2500);expect(cells.first).to_be_enabled();expect(omen).not_to_be_visible()
            expect(cells.nth(1)).to_be_disabled();cells.first.tap()
            expect(omen).to_have_attribute("data-phase","pulse");expect(omen).to_have_attribute("data-tier","neutral")
            page.clock.run_for(700);expect(omen).to_have_attribute("data-phase","freeze")
            assert page.evaluate("pachinkoCues.map(x=>x.phase)")==["heartbeat"]
            assert overlay.locator(".mv88CapsuleOrb").evaluate_all("es=>es.slice(1).every(e=>e.dataset.capsuleTone==='neutral')")
            page.clock.run_for(400);expect(omen).to_have_attribute("data-phase","upgrade");expect(omen).to_have_attribute("data-tier","SSR")
            page.clock.run_for(1950);expect(overlay).to_have_attribute("data-opened-count","1");expect(cells.nth(1)).to_be_enabled()
            page.clock.run_for(4000);expect(overlay).to_have_attribute("data-opened-count","1")
            cells.nth(1).tap();expect(omen).to_be_visible();page.emulate_media(reduced_motion="reduce")
            page.clock.run_for(50);expect(omen).not_to_be_visible()
            page.clock.run_for(3000);expect(overlay).to_have_attribute("data-opened-count","2")
            cells.nth(2).tap();expect(omen).not_to_be_visible()
            page.clock.run_for(3000);expect(overlay).to_have_attribute("data-opened-count","3")
            overlay.locator(".mv88Close").evaluate("e=>e.click()");expect(overlay.locator(".mv88Card")).to_have_count(10)
            overlay.locator(".mv88Close").evaluate("e=>e.click()");expect(overlay).to_have_count(0)
            page.clock.run_for(5000);assert not errors,errors
            print(f"Pachinko presentation {width}x{height}: current capsule only, neutral freeze, actual SSR, no autoplay, motion fallback, skip and close.")
            page.close()
        browser.close()
