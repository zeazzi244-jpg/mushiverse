"""Check the real local/shared result renderer without spending any coins."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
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
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("typeof window.mushiversePresentSettledGacha==='function'")
            page.clock.install()
            def show(rarity, scene=0, count=1):
                assert page.evaluate("""([rarity,scene,count])=>{
                    Math.random=()=>scene;
                    return window.mushiversePresentSettledGacha(
                        Array.from({length:count},(_,i)=>({name:'試験カード'+i,rarity:i===0?rarity:'N'})));
                }""",[rarity,scene,count])
            overlay=page.locator("#mv88Reveal")
            art=overlay.locator(".mv88GoldScarab")
            show("SSR", count=1 if width==320 else 10)
            expect(art).to_be_hidden()
            page.clock.run_for(3800)
            expect(art).to_be_visible()
            assert art.evaluate("e=>e.complete&&e.naturalWidth>0")
            expect(overlay.locator(".mv88Phase")).to_contain_text("SSR確定！")
            bb=art.bounding_box()
            assert bb and bb["x"]>=0 and bb["x"]+bb["width"]<=width+1
            if environ.get("SCARAB_SHOT") and width==430:
                page.screenshot(path="/tmp/mv-ssr-mascot.png")
            overlay.locator(".mv88Close").tap()
            expect(overlay.locator(".mv88Card-SSR")).to_have_count(1)
            overlay.locator(".mv88Close").tap()
            for rarity,scene in [('N',0),('SR',0),('SSR',.5)]:
                show(rarity,scene)
                page.clock.run_for(3900)
                expect(art).to_have_count(0)
                expect(overlay.get_by_text("SSR確定！")).to_have_count(0)
                page.evaluate("window.mvCloseGachaReveal()")
            page.emulate_media(reduced_motion="reduce")
            show("SSR")
            expect(art).to_be_hidden()
            expect(overlay.locator(".mv88Card-SSR")).to_have_count(1)
            page.close()
print("320/430px: SSR-only mascot, loaded image, ten draws, result skip and reduced motion.")
