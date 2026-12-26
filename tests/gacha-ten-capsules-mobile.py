"""Actual 1/10 capsule presentation on iPhone-sized fixture, never production."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from PIL import Image
from math import cos, sin, pi
from io import BytesIO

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
            expect(page.locator("#mvImmersiveOpen")).to_be_visible()
            page.locator("#mvImmersiveOpen").tap()
            expect(page.locator("#mv101Machine")).to_have_class(__import__("re").compile("mvImmersive"))
            expect(page.locator("#mvFocusDraw")).to_be_visible()
            for n in (1,10):
                page.locator(f'.mvCrankSelection [data-crank-count="{n}"]').tap()
                if width==428:page.screenshot(path=str(OUT/f"focus-entry-{n}.png"),animations="disabled")
            page.clock.install()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
            overlay=page.locator("#mv88Reveal");orb=overlay.locator(".mv88CapsuleOrb");role=overlay.locator(".mvGachaConfirmMechanism")
            page.evaluate("Math.random=()=>.99")
            def local():return page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-a'))")
            def tones():return orb.evaluate_all("els=>els.map(el=>el.dataset.capsuleTone)")
            def gesture(count):
                mode=page.locator(f'.mvCrankSelection [data-crank-count="{count}"]')
                mode.tap()
                expect(mode).to_have_attribute("aria-pressed","true")
                handle=page.locator("#mv101Machine .mvWoodHandle")
                handle.scroll_into_view_if_needed()
                r=handle.bounding_box()
                x,y=r["x"]+r["width"]/2,r["y"]+r["height"]/2
                cdp=page.context.new_cdp_session(page)
                def touch(kind,deg):
                    pts=[] if kind=="touchEnd" else [{"x":x+r["width"]*.36*cos(deg*pi/180),"y":y+r["height"]*.36*sin(deg*pi/180)}]
                    cdp.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":pts})
                touch("touchStart",0)
                for deg in range(15,361,15):touch("touchMove",deg)
                expect(overlay).to_have_count(0)
                touch("touchEnd",360)
                cdp.detach()
            def show(count,source):
                button=page.locator("#mvPaidCoinSingle" if count==1 else "#mvPaidCoinTen")
                expect(button).to_have_attribute("data-draw-source",source,timeout=6000)
                expect(button).to_be_enabled();gesture(count)
                expect(overlay).to_have_attribute("data-count",str(count))
                expect(orb).to_have_count(count)
                expect(overlay.locator(".mv88CapsuleGrid")).to_have_count(1 if count==10 else 0)
            def phase_one(count):
                expect(overlay.locator(".mvWoodPrelude")).to_be_visible()
                assert tones()==[None]*count
                assert role.count()==0
                drops=overlay.locator(".mvWoodRollout .mvDeluxeDrop")
                expect(drops).to_have_count(count)
                assert drops.evaluate_all("""els=>els.every(e=>{
                    const c=e.style, read=k=>parseFloat(c.getPropertyValue('--roll-'+k));
                    return Math.abs(read('x')+read('dx')*read('size')/100-54.5)<.02 &&
                           Math.abs(read('y')+read('dy')*read('size')/100-80.5)<.02;
                })""")
                delays=drops.evaluate_all("els=>els.map(e=>parseFloat(e.style.getPropertyValue('--roll-delay')))")
                assert all(b>a for a,b in zip(delays,delays[1:]))
                if width==428:
                    frames=[]
                    for ms in ([400,250,100,150,100] if count==1 else [400,250,125,125,125,125,125,125,125,125]):
                        page.clock.run_for(ms)
                        frames.append(Image.open(BytesIO(page.screenshot(animations="allow"))).convert("RGB"))
                    frames[0].save(OUT/f"rollout-{count}.gif",save_all=True,append_images=frames[1:],duration=110,loop=0)
                    frames[-1].save(OUT/f"rollout-{count}.png")
                else:
                    page.clock.run_for(2050 if count==10 else 1350)
                if width==428:
                    page.clock.run_for(400 if count==10 else 350)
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
                page.clock.run_for(1800)
                if count==10:
                    expect(overlay).to_have_attribute("data-opened-count","1")
                    expect(overlay.locator(".mv88IndividualCard")).to_be_visible()
                    page.clock.run_for(6500)
                results(count)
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
            show(10,"legacy");expect(overlay).to_have_attribute("data-phase","1")
            assert tones()==["neutral"]*10 and orb.evaluate_all("els=>els.every(e=>getComputedStyle(e).animationName==='none')")
            page.clock.run_for(1200)
            card=overlay.locator(".mv88IndividualCard")
            for index in range(1,11):
                expect(card).to_have_attribute("data-card-index",str(index))
                expect(card).to_have_attribute("data-new","false")
                assert tones()==["N"]*index+["neutral"]*(10-index)
                assert card.locator(".mv88IndividualArt").evaluate("e=>getComputedStyle(e).animationName==='none'")
                page.clock.run_for(550)
            results(10);close()
            reduced=local()
            assert after["coins"]-reduced["coins"]==450 and len(reduced["cards"])-len(after["cards"])==10
            assert page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==500
            if width==428:
                page.emulate_media(reduced_motion="no-preference")
                page.evaluate("document.body.classList.add('mvGachaEco');qaGacha.sequence=['N','R','R','N','SR','SR','N','SSR','N','R'];qaGacha.setFunds(1000,0)")
                b_before=page.evaluate("qaGacha.wallets['gacha-role-b']")
                show(10,"shared")
                expect(overlay).to_have_attribute("data-motion","still")
                page.clock.run_for(1200)
                card=overlay.locator(".mv88IndividualCard")
                expect(card).to_have_attribute("data-card-index","1")
                expect(card).to_have_attribute("data-new","false")
                expect(overlay.locator(".mv88CapsuleCell")).to_have_count(10)
                expect(overlay.locator(".mv88Close")).to_be_visible()
                page.clock.run_for(550)
                expect(card).to_have_attribute("data-card-index","2")
                expect(card).to_have_attribute("data-tier","R")
                expect(card).to_have_attribute("data-new","true")
                expect(card.locator(".mv88New")).to_be_visible()
                page.screenshot(path=str(OUT/"individual-new.png"),animations="disabled")
                page.clock.run_for(1700)
                expect(card).to_have_attribute("data-card-index","2")
                page.clock.run_for(100)
                expect(card).to_have_attribute("data-card-index","3")
                expect(card).to_have_attribute("data-new","false")
                page.screenshot(path=str(OUT/"individual-duplicate.png"),animations="disabled")
                overlay.locator(".mv88IndividualNext").evaluate("e=>e.click()")
                expect(card).to_have_attribute("data-card-index","4")
                page.clock.run_for(550)
                expect(card).to_have_attribute("data-card-index","5")
                expect(card).to_have_attribute("data-tier","SR")
                expect(card).to_have_attribute("data-new","true")
                page.clock.run_for(1800)
                expect(card).to_have_attribute("data-card-index","6")
                expect(card).to_have_attribute("data-new","false")
                page.clock.run_for(4000)
                results(10)
                assert overlay.locator(".mv88Card .mv88New").count()==2
                assert overlay.locator(".mv88Card > strong").all_text_contents()==["N","R","R","N","SR","SR","N","SSR","N","R"]
                assert page.evaluate("qaGacha.events.filter(e=>e.type==='mushiverse:gacha-new-card').map(e=>e.detail.index)")==[2,5]
                close()
                assert page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==950
                page.evaluate("document.body.classList.remove('mvGachaEco')")
                # A separate settled draw can be skipped mid-opening, without
                # repeating NEW or committing any additional award.
                show(10,"shared");page.clock.run_for(12255)
                expect(card).to_have_attribute("data-card-index","1")
                overlay.locator(".mv88Close").evaluate("e=>e.click()")
                results(10);page.clock.run_for(19000)
                assert page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==1400
                assert overlay.locator(".mv88Card .mv88New").count()==0
                close()
                assert local()==reduced and page.evaluate("qaGacha.wallets['gacha-role-b']")==b_before
                # Account transition invalidates the presentation/timer.
                page.evaluate("qaGacha.setFunds(550,0)")
                show(10,"shared");page.clock.run_for(12255)
                expect(card).to_have_attribute("data-card-index","1")
                b_local=page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-b')")
                page.evaluate("qaGacha.switchOwner('gacha-role-b')")
                expect(overlay).to_have_count(0)
                page.clock.run_for(20000)
                assert page.evaluate("qaGacha.wallets['gacha-role-b']")==b_before
                assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-b')")==b_local
                assert page.evaluate("qaGacha.wallets['gacha-role-a'].spent")==1850
            assert not errors,errors
            page.close()
            print(f"Actual capture {width}x{height}: single vs 10 separated capsules, actual SSR-only highlight, result count, reduced motion, no external traffic and fixture wallet safety")
        browser.close()
for prefix in ("capsule","ssr","results","rollout","focus-entry"):
    left=Image.open(OUT/f"{prefix}-1.png").convert("RGB")
    right=Image.open(OUT/f"{prefix}-10.png").convert("RGB")
    image=Image.new("RGB",(left.width+right.width+12,max(left.height,right.height)),(15,28,21))
    image.paste(left,(0,0));image.paste(right,(left.width+12,0));image.save(OUT/f"{prefix}-comparison.jpg",quality=94)
