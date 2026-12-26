"""Static visual mock only, no actual app actions or wallet operations."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from PIL import Image

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

OUT=Path("focus-preview");OUT.mkdir(exist_ok=True)
locale=environ.get("RARITY_CAPTURE_LOCALE","ja")
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=".")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((320,568),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            for mode in ("single","ten","reveal"):
                page.goto(url+"/tests/fixtures/gacha-focus-concept.html?mode="+mode+"&lang="+locale,wait_until="load")
                page.wait_for_function("document.querySelector('.machine').complete&&document.querySelector('.machine').naturalWidth>0")
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                expect(page.locator("header")).to_be_visible()
                expect(page.locator(".machine")).to_be_visible()
                if mode=="reveal":
                    expect(page.locator(".skip")).to_be_visible()
                else:
                    expect(page.locator(".odds")).to_be_visible()
                    expect(page.locator(".action")).to_be_visible()
                    expect(page.locator(".option[aria-pressed=true]")).to_have_count(1)
                    assert page.locator(".odds").bounding_box()["y"]<page.locator(".action").bounding_box()["y"]
                if width==428:page.screenshot(path=str(OUT/f"focus-{mode}.png"),animations="disabled")
            page.close()
        browser.close()
a=Image.open(OUT/"focus-single.png").convert("RGB")
b=Image.open(OUT/"focus-ten.png").convert("RGB")
out=Image.new("RGB",(a.width+b.width+12,a.height),(7,17,14));out.paste(a,(0,0));out.paste(b,(a.width+12,0))
out.save(OUT/"focus-pre-draw-comparison.jpg",quality=94)
print("Original forest cabinet focus-only concepts at 320x568 and 428x926. No app draws, purchase or data operations.")
