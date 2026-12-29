"""Actual current-card-only cinematic overlay. No production reads or draws."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
OUT=Path("rarity-artifacts/gacha-cinematic");OUT.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(("127.0.0.1",0), partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((320,568),(390,844),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="no-preference")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("typeof mushiverseCreatePachinkoGachaController==='function'&&typeof mushiversePresentSettledGacha==='function'&&mushiverseClassicCards?.length>=100")
            page.evaluate("qaGacha.setup()");page.locator('nav [data-tab="gacha"]').tap()
            page.clock.install();page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
            page.evaluate("""()=>{const cards=Array.from({length:10},(_,i)=>({name:i===1?'アルバセラフ':mushiverseClassicCards[0].name,rarity:i===0?'SSR':i===1?'LR':'N',isNew:i===1}));if(!mushiversePresentSettledGacha(cards))throw Error('presentation refused')}""")
            o=page.locator("#mv88Reveal");film=o.locator(".mvGachaCinematic");cells=o.locator(".mv88CapsuleCell")
            page.clock.run_for(2500);expect(cells.first).to_be_enabled();expect(film).not_to_be_visible()
            cells.first.tap();page.clock.run_for(319);expect(film).not_to_be_visible()
            assert o.locator(".mv88CapsuleOrb").evaluate_all("es=>es.slice(1).every(e=>e.dataset.capsuleTone==='neutral')")
            page.clock.run_for(1);expect(film).to_have_attribute("data-effect","gold");expect(film).to_have_attribute("data-new","false")
            assert film.evaluate("e=>getComputedStyle(e).pointerEvents==='none'")
            assert film.locator(".mvCineParticles i").count()==6
            expect(film).to_have_attribute("data-reserve","gold")
            expect(film).to_have_attribute("data-role","none")
            expect(film.locator(".mvV5Role")).not_to_be_visible()
            assert film.locator(".mvV5Reserve i").count()==6
            def expect_v5_art(selector,filename):
                layer=film.locator(selector)
                expect(layer).to_be_visible()
                assert filename in layer.evaluate("e=>getComputedStyle(e).backgroundImage")
                assert layer.evaluate("""async e=>{
                    const url=getComputedStyle(e).backgroundImage.slice(5,-2);
                    const img=new Image();img.src=url;await img.decode();return img.naturalWidth>0;
                }""")
            expect_v5_art(".mvV5Mechanism","mech_beetle.svg")
            expect_v5_art(".mvV5Reserve","reserve_gold.svg")
            page.clock.run_for(150);page.screenshot(path=str(OUT/f"ssr-{width}.png"),animations="allow")
            page.clock.run_for(329);expect(film).to_be_visible()
            expect(cells.nth(1)).to_be_disabled();page.clock.run_for(1);expect(film).not_to_be_visible();expect(cells.nth(1)).to_be_enabled()
            cells.nth(1).tap();page.clock.run_for(1500);expect(film).to_have_attribute("data-effect","legendary");expect(film).to_have_attribute("data-new","true");expect(film.locator(".mvCineBanner")).to_have_text("LR · アルバセラフ")
            expect(film).to_have_attribute("data-role","albaseraph")
            expect(film).to_have_attribute("data-reserve","rainbow")
            expect(film.locator(".mvV5Role")).to_have_attribute("src","assets/gacha/v5/mech_albaseraph.svg")
            expect(film.locator(".mvV5Mechanism")).not_to_be_visible()
            assert film.locator(".mvV5Role").evaluate("async e=>{await e.decode();return e.naturalWidth>0}")

            expect_v5_art(".mvV5Reserve","reserve_rainbow.svg")
            page.clock.run_for(350);page.screenshot(path=str(OUT/f"lr-{width}.png"),animations="allow")
            page.clock.run_for(550);expect(film).to_be_visible();page.clock.run_for(1800);expect(film).not_to_be_visible()
            page.clock.run_for(100);expect(cells.nth(2)).to_be_enabled()
            page.clock.run_for(5000);expect(o).to_have_attribute("data-opened-count","2")
            cells.nth(2).tap();page.emulate_media(reduced_motion="reduce");page.clock.run_for(900);expect(film).not_to_be_visible()
            page.clock.run_for(2100);expect(o).to_have_attribute("data-opened-count","3")
            page.emulate_media(reduced_motion="no-preference");cells.nth(3).tap();page.clock.run_for(180);expect(film).to_be_visible()
            o.locator(".mv88Close").evaluate("e=>e.click()");expect(o.locator(".mv88Card")).to_have_count(10);expect(film).to_have_count(0)
            page.clock.run_for(6000);expect(o.locator(".mv88Card")).to_have_count(10);o.locator(".mv88Close").evaluate("e=>e.click()");expect(o).to_have_count(0)
            assert not errors,errors
            print(f"Actual cinematic {width}x{height}: SSR 800ms, Alba LR 4200ms, explicit manual timing, sealed future, motion/skip, finite particles.")
            page.close()
        browser.close()
