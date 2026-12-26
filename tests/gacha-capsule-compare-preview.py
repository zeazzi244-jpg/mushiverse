"""Capture real 1x and 10x gacha UI under an isolated wallet fixture.
No production network, account, or real purchases. Product code untouched."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright,expect
from PIL import Image

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

OUT=Path("capsule-comparison");OUT.mkdir(exist_ok=True)
locale=environ.get("RARITY_CAPTURE_LOCALE","ja")
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        page=browser.new_page(viewport={"width":428,"height":926},is_mobile=True,has_touch=True,reduced_motion="no-preference",device_scale_factor=1)
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1',"+repr(locale)+")")
        page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
        errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(url,wait_until="domcontentloaded")
        page.wait_for_function("typeof window.mushiversePresentSettledGacha==='function'&&window.mushiverseClassicCards?.length>=100")
        page.evaluate("qaGacha.setup()")
        page.locator('nav [data-tab="gacha"]').tap()
        page.clock.install()
        page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
        overlay=page.locator("#mv88Reveal")
        orb=overlay.locator(".mv88CapsuleOrb")
        page.evaluate("Math.random=()=>.99")
        initial=page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-a'))")
        for count,selector in ((1,"#mvPaidCoinSingle"),(10,"#mvPaidCoinTen")):
            button=page.locator(selector)
            expect(button).to_have_attribute("data-draw-source","legacy",timeout=6000)
            expect(button).to_be_enabled()
            button.evaluate("e=>e.click()")
            expect(overlay).to_have_attribute("data-count",str(count))
            expect(overlay.locator(".mvWoodPrelude")).to_be_visible()
            page.clock.run_for(1350)
            expect(overlay).to_have_attribute("data-phase","1")
            expect(orb).to_have_count(1);expect(orb).to_be_visible()
            page.screenshot(path=str(OUT/f"capsule-{count}.png"),animations="disabled")
            page.clock.run_for(4000)
            expect(overlay.locator(".mv88Results")).to_be_visible()
            expect(overlay.locator(".mv88Card")).to_have_count(count)
            if count==10:expect(overlay.locator(".mv88DrawSummary")).to_be_visible()
            else:expect(overlay.locator(".mv88DrawSummary")).not_to_be_visible()
            overlay.evaluate("e=>e.scrollTop=0")
            page.screenshot(path=str(OUT/f"results-{count}.png"),animations="disabled")
            if count==10:
                overlay.evaluate("e=>e.scrollTop=e.scrollHeight")
                page.screenshot(path=str(OUT/"results-10-bottom.png"),animations="disabled")
            overlay.locator(".mv88Close").evaluate("e=>e.click()")
            expect(overlay).to_have_count(0)
        final=page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-a'))")
        assert initial["coins"]-final["coins"]==500 and len(final["cards"])-len(initial["cards"])==11
        assert page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==0
        assert not errors,errors
        browser.close()
for prefix in ("capsule","results"):
    left=Image.open(OUT/f"{prefix}-1.png").convert("RGB")
    right=Image.open(OUT/f"{prefix}-10.png").convert("RGB")
    preview=Image.new("RGB",(left.width+right.width+12,max(left.height,right.height)),(15,28,21))
    preview.paste(left,(0,0));preview.paste(right,(left.width+12,0));preview.save(OUT/f"{prefix}-comparison.jpg",quality=94)
print("Actual offline 428x926 fixture: single + ten each one capsule; results count 1 vs 10; only fixture local coins/cards changed; no shared wallet debit.")
