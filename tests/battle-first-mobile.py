"""Mobile smoke of the bottom-nav battle entry and real five-round CPU game."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        page=browser.new_page(viewport={"width":320,"height":568},is_mobile=True,has_touch=True,reduced_motion="reduce")
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','en')")
        page.set_default_timeout(5000)
        page.goto(url,wait_until="domcontentloaded")
        nav=page.locator("nav.nav")
        assert nav.locator("button:visible").count()==4
        battle=nav.locator("#mvBattleNav")
        assert battle.get_attribute("aria-label")=="Battle"
        battle.tap()
        dialog=page.locator("#mvDuel")
        dialog.get_by_role("button",name="5 vs 5",exact=True).tap()
        assert dialog.locator(".duelChip").count()==5
        dialog.locator("button.duelGo").tap()
        for round_number in range(1,6):
            assert dialog.locator("#mvDuelTitle").inner_text().startswith(f"{round_number}/5")
            assert dialog.locator(".duelGrid button").count()==6-round_number
            dialog.locator(".duelGrid button").first.tap()
            assert dialog.locator(".duelResult").count()==1
            if round_number<5: dialog.locator("button.duelGo").tap()
        assert dialog.get_by_role("status").is_visible()
        assert page.evaluate("localStorage.getItem('mv-duel-v2:guest:results')!==null")
        browser.close()
    server.shutdown()
print("Four-button navigation and five real CPU rounds completed in a 320px mobile browser")
