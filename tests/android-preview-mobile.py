"""Check the staged Android preview UI (Chromium, not native WebView)."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

path = "android/app/src/main/assets/public"
with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=path)) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=environ.get("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
        page = browser.new_page(viewport={"width":393,"height":824}, is_mobile=True, has_touch=True, reduced_motion="reduce")
        external = []
        def route(request):
            if request.request.url.startswith(url+"/"):
                request.continue_()
            else:
                external.append(request.request.url)
                request.abort()
        page.route("**/*", route)
        page.add_init_script("""window.Capacitor={getPlatform:()=>'android',isNativePlatform:()=>true,Plugins:{}};""")
        page.goto(url,wait_until="domcontentloaded")
        expect(page.get_by_text("Android 試作版",exact=False)).to_be_visible()
        assert page.evaluate("window.db === undefined")
        assert page.locator("nav.nav button:visible").count()==4
        page.locator('nav [data-tab="gacha"]').tap()
        expect(page.locator("#mv77Draw")).to_be_enabled()
        page.locator("#mv77Draw").tap()
        expect(page.locator("#mv88Reveal")).to_be_visible()
        snapshot = lambda: page.evaluate("""()=>JSON.parse(localStorage.getItem('mushiverse-v77-game:guest'))""")
        assert snapshot()["coins"] == 100 and len(snapshot()["cards"]) == 1
        page.reload(wait_until="domcontentloaded")
        assert snapshot()["coins"] == 100 and len(snapshot()["cards"]) == 1
        page.locator("#mvBattleNav").tap()
        page.locator("#mvBattleV1Preview").tap()
        dialog = page.locator(".mvBattleV1Dialog")
        dialog.get_by_role("button", name="1対1バトル開始",exact=True).tap()
        hand = dialog.locator('[data-hand="paper"]')
        expect(hand).to_be_visible()
        page.evaluate('Math.random=()=>0')  # CPU picks rock in Classic.
        for _ in range(14):
            if not hand.count(): break
            hand.tap()
        expect(dialog.get_by_text("勝利報酬：虫コイン ＋3")).to_be_visible()
        assert snapshot()["coins"] == 103 and len(snapshot()["cards"]) == 1
        assert not external, external
        assert page.request.get(url+"/mushiverse_admin.html").status == 404
print("Offline Android assets: isolated preview, local draw, persisted card, and janken started.")
