"""Check the real local/shared result renderer without spending any coins."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
import re
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width in (320,430):
            page=browser.new_page(viewport={"width":width,"height":690},is_mobile=True,has_touch=True)
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.clock.install()
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("typeof window.mushiversePresentSettledGacha==='function'")
            page.locator('nav [data-tab="gacha"]').tap()
            header=page.locator('#mv101Machine .mvWoodHeader')
            expect(header.locator('time')).to_have_text(re.compile(r'^\d{2}:\d{2}$'))
            h,t=(header.locator(name).bounding_box() for name in ('h2','time'))
            assert h and t and h['x']+h['width']<=t['x'] and t['x']+t['width']<=width+1
            stamp=header.locator('time').inner_text()
            page.clock.fast_forward(65000)
            assert header.locator('time').inner_text()!=stamp
            def show(rarity, scene=0, count=1):
                assert page.evaluate("""([rarity,scene,count])=>{
                    Math.random=()=>scene;
                    return window.mushiversePresentSettledGacha(
                        Array.from({length:count},(_,i)=>({name:'試験カード'+i,rarity:i===0?rarity:'N'})));
                }""",[rarity,scene,count])
            overlay=page.locator("#mv88Reveal")
            art=overlay.locator(".mvGachaConfirmMechanism")
            show("SSR", count=1 if width==320 else 10)
            expect(art).to_be_hidden()
            assert not overlay.evaluate("e=>e.classList.contains('mv88GoldScene')")
            page.clock.run_for(1400)
            overlay.locator(".mv88CapsuleCell").first.evaluate("e=>e.click()");page.clock.run_for(int(overlay.get_attribute('data-disclose-at')))
            expect(art).to_be_visible()
            expect(art).to_have_attribute("data-confirm-tier","SSR")
            expect(art).to_have_attribute("data-confirm-active","true")
            expect(art.locator(".mvConfirmWing")).to_have_count(2)
            assert "confirm-mechanism-wing.svg" in art.locator(".mvConfirmWingLeft").evaluate("e=>getComputedStyle(e,'::before').backgroundImage")
            expect(overlay).to_have_class(re.compile(r"\bmv88GoldScene\b"))
            assert overlay.evaluate("e=>getComputedStyle(e).getPropertyValue('--deluxe').trim()")=="#d4af37"
            expect(overlay.locator(".mv88Phase")).to_contain_text("SSR確定！")
            bb=art.bounding_box()
            assert bb and bb["x"]>=0 and bb["x"]+bb["width"]<=width+1
            if environ.get("SCARAB_SHOT") and width==430:
                page.screenshot(path="/tmp/mv-ssr-mascot.png")
            overlay.locator(".mv88Close").tap()
            expect(overlay.locator(".mv88Card-SSR")).to_have_count(1)
            title=overlay.locator('.mv88Title')
            assert title.evaluate("e=>getComputedStyle(e).backgroundImage")=="none"
            backdrop=overlay.evaluate("e=>getComputedStyle(e).backgroundImage")
            assert "rgb(79, 55, 19)" in backdrop and "rgb(101, 66, 156)" not in backdrop
            overlay.locator(".mv88Close").tap()
            for rarity,scene in [('N',0),('R',0),('SR',0),('SSR',.5)]:
                show(rarity,scene)
                page.clock.run_for(1400)
                overlay.locator('.mv88CapsuleCell').first.evaluate('e=>e.click()');page.clock.run_for(int(overlay.get_attribute('data-disclose-at')))
                expect(overlay.locator('.mv88RankBurst')).to_have_attribute('data-tier',rarity)
                expect(overlay.locator('.mv88RankBurst')).to_be_visible()
                assert overlay.evaluate("e=>e.classList.contains('mv88GoldScene')")==(rarity=="SSR")
                if rarity=="SSR":
                    expect(art).to_have_count(1);expect(art).to_be_visible()
                else:expect(art).to_have_count(0)
                expect(overlay.get_by_text("SSR確定！")).to_have_count(1 if rarity=="SSR" else 0)
                page.evaluate("window.mvCloseGachaReveal()")
            page.emulate_media(reduced_motion="reduce")
            show("SSR")
            expect(art).to_be_hidden()
            expect(overlay.locator('.mv88RankBurst')).to_be_hidden()
            overlay.locator(".mv88CapsuleCell").first.evaluate("e=>e.click()");page.clock.run_for(3000)
            overlay.locator(".mv88Close").evaluate("e=>e.click()")
            expect(overlay.locator(".mv88Card-SSR")).to_have_count(1)
            page.close()
print("320/430px: SSR-only mechanical role, loaded wing asset, ten draws, result skip and reduced motion.")
