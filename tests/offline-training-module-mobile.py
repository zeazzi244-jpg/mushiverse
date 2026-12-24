"""Verify the retained training page's actual offline ES-module evaluation."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--mute-audio"])
        page=browser.new_page(viewport={"width":428,"height":926},is_mobile=True,has_touch=True)
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
        missing=[]
        page.on("response",lambda response:missing.append(response.url) if response.status>=400 and response.url.startswith(url+"/") else None)
        page.goto(url+"/battle-v2.html?mode=training",wait_until="domcontentloaded")
        page.wait_for_function("typeof window.mushiverseCreateBattleModel==='function' && typeof window.mushiverseBattleV2Sfx?.play==='function'")
        assert not [path for path in missing if path.endswith((".js",".mjs"))],missing
        browser.close()
print("Retained training page dependencies evaluate offline; experimental demo is not required.")
