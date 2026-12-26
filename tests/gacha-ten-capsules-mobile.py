"""Actual 1/10 capsule presentation on iPhone-sized fixture, never production."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from PIL import Image

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

OUT=Path("rarity-artifacts/gacha-capsules");OUT.mkdir(parents=True,exist_ok=True)
locale=environ.get("RARITY_CAPTURE_LOCALE","ja")
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((320,568),(390,844),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="no-preference",device_scale_factor=1)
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
            overlay=page.locator("#mv88Reveal");orb=overlay.locator(".mv88CapsuleOrb");role=overlay.locator(".mvGachaConfirmMechanism")
            page.evaluate("Math.random=()=>.99")
            def local():return page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-a'))")
            def tones():return orb.evaluate_all("els=>els.map(el=>el.dataset.capsuleTone)")
            def show(count,source):
                button=page.locator("#mvPaidCoinSingle" if count==1 else "#mvPaidCoinTen")
                expect(button).to_have_attribute("data-draw-source",source,timeout=6000)
                expect(button).to_be_enabled();button.evaluate("e=>e.click()")
                expect(overlay).to_have_attribute("data-count",str(count))
                expect(orb).to_have_count(count)
                expect(overlay.locator(".mv88CapsuleGrid")).to_have_count(1 if count==10 else 0)
            def phase_one(count):
                expect(overlay.locator(".mvWoodPrelude")).to_be_visible()
                assert tones()==[None]*count
                assert role.count()==0
                page.clock.run_for(1350)
                expect(overlay).to_have_attribute("data-phase","1")
                assert tones()==["neutral"]*count
                for elem in orb.all():
                    expect(elem).to_be_visible()
                    # Animation may be mid-emergence; CSS measured geometry still fits the scene.
                if count==10:
                    positions=overlay.locator(".mv88CapsuleCell").evaluate_all("els=>els.map(e=>({x:e.offsetLeft,y:e.offsetTop,w:e.offsetWidth,h:e.offsetHeight}))")
                    assert len(set(p["y"] for p in positions))==2,positions
                    assert len(set(p["x"] for p in positions))==5,positions
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            def results(count):
                expect(overlay.locator(".mv88Results")).to_be_visible()
                expect(overlay.locator(".mv88Card")).to_have_count(count)
                if count==10:expect(overlay.locator(".mv88DrawSummary")).to_be_visible()
                else:expect(overlay.locator(".mv88DrawSummary")).not_to_be_visible()
            def close():
                overlay.locator(".mv88Close").evaluate("e=>e.click()");expect(overlay).to_have_count(0)
            before=local()
            for count in (1,10):
                show(count,"legacy");phase_one(count)
                if width==428:page.screenshot(path=str(OUT/f"capsule-{count}.png"),animations="disabled")
                page.clock.run_for(1400)
                expect(overlay).to_have_attribute("data-phase","3")
                assert tones()==["N"]*count
                if count==10:
                    assert overlay.locator(".mv88CapsuleLabel").all_text_contents()==["N"]*10
                page.clock.run_for(1800);results(count)
                if width==428:
                    overlay.evaluate("e=>e.scrollTop=0")
                    page.screenshot(path=str(OUT/f"results-{count}.png"),animations="disabled")
                close()
            after=local();assert before["coins"]-after["coins"]==500 and len(after["cards"])-len(before["cards"])==11
            # Confirmed server fixture: one true SSR + 9 Ns, never reveal the Ns early or turn all capsules gold.
            page.evaluate("qaGacha.rarity='SSR';qaGacha.setFunds(550,0)")
            for count in (1,10):
                show(count,"shared");phase_one(count);page.clock.run_for(2600)
                expect(overlay).to_have_attribute("data-phase","2")
                expect(role).to_be_visible()
                assert tones()==["SSR"]+["charge"]*(count-1)
                page.clock.run_for(2700)
                expect(overlay).to_have_attribute("data-phase","3")
                assert tones()==["SSR"]+["N"]*(count-1)
                if count==10:
                    assert overlay.locator(".mv88CapsuleLabel").all_text_contents()==["SSR"]+["N"]*9
                    expect(overlay.locator(".mv88CapsuleOrb[data-capsule-tone='SSR']")).to_have_count(1)
                if width==428:page.screenshot(path=str(OUT/f"ssr-{count}.png"),animations="disabled")
                overlay.locator(".mv88Close").evaluate("e=>e.click()")
                results(count);close()
            assert local()==after and page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==500
            conf=page.evaluate("qaGacha.events.filter(e=>e.type==='mushiverse:gacha-confirmed-high-rarity').map(e=>e.detail)")
            assert conf==[{"rarity":"SSR","count":1},{"rarity":"SSR","count":10}],conf
            # Accessible reduced-motion setting: all awarded capsules stay static.
            page.emulate_media(reduced_motion="reduce")
            page.evaluate("qaGacha.setFunds(0,0)")
            show(10,"legacy");expect(overlay).to_have_attribute("data-phase","3")
            assert tones()==["N"]*10 and orb.evaluate_all("els=>els.every(e=>getComputedStyle(e).animationName==='none')")
            page.clock.run_for(1200);results(10);close()
            reduced=local()
            assert after["coins"]-reduced["coins"]==450 and len(reduced["cards"])-len(after["cards"])==10
            assert page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==500
            assert not errors,errors
            page.close()
            print(f"Actual capture {width}x{height}: single vs 10 separated capsules, actual SSR-only highlight, result count, reduced motion, no external traffic and fixture wallet safety")
        browser.close()
for prefix in ("capsule","ssr","results"):
    left=Image.open(OUT/f"{prefix}-1.png").convert("RGB")
    right=Image.open(OUT/f"{prefix}-10.png").convert("RGB")
    image=Image.new("RGB",(left.width+right.width+12,max(left.height,right.height)),(15,28,21))
    image.paste(left,(0,0));image.paste(right,(left.width+12,0));image.save(OUT/f"{prefix}-comparison.jpg",quality=94)
