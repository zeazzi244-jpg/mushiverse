"""Offline smoke for all three optional CPU practice supports."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=environ.get("CHROMIUM", "/usr/bin/chromium"),
                                     args=["--no-sandbox"])
        for roll, name, id_, size in ((.02, "タランチュラ", "tarantula", 3),
                                      (.11, "リオック", "riock", 5),
                                      (.20, "オオムカデ", "centipede", 5)):
            page = browser.new_page(viewport={"width":320,"height":690}, is_mobile=True,
                                    has_touch=True, reduced_motion="reduce")
            page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url + "/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.goto(url, wait_until="domcontentloaded")
            page.locator("#mvBattleNav").tap()
            d = page.locator("#mvDuel")
            d.get_by_role("button", name=f"{size} vs {size}", exact=True).tap()
            assert d.locator(".duelChip").count() == size
            page.evaluate("(r)=>{Math.random=()=>r}", roll)
            d.locator(".duelGo").tap()
            panel = d.locator("section.duelSupport")
            assert panel.locator("strong").text_content() == name
            assert panel.locator("img").get_attribute("src") == f"assets/support/{id_}.svg"
            assert panel.locator("img").evaluate("(e)=>e.complete && e.naturalWidth > 0")
            assert panel.evaluate("e=>e.scrollWidth <= e.clientWidth + 1")
            d.locator(".duelSupportUse").tap()
            assert d.locator(".duelSupportUse").get_attribute("aria-pressed") == "true"
            d.locator(".duelGrid button").first.tap()
            assert name in d.locator(".duelSupportResult").text_content()
            assert "−" in d.locator(".duelPair .duelPower").last.text_content()
            d.locator(".duelGo").tap()
            assert not d.locator(".duelSupportUse").count()
            if id_ == "centipede":
                assert "毒が継続" in d.locator("p.duelSupport").text_content()
            for i in range(1,size):
                d.locator(".duelGrid button").first.tap()
                if i == 1 and id_ == "centipede":
                    assert "CPU −1" in d.locator(".duelSupportResult").text_content()
                else:
                    assert not d.locator(".duelSupportResult").count()
                if i < size-1:
                    d.locator(".duelGo").tap()
            assert "育成XPの対象外" in d.get_by_role("status").text_content()
            assert page.evaluate("()=>localStorage.getItem('mv-duel-v2:guest:results')") is None
            page.close()
        browser.close()
print("All three supports passed at 320px, including one use, two-round poison, and no record writes.")
