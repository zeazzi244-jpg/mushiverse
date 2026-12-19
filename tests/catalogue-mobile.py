"""Offline browser smoke for the dark card catalogue and compact controls."""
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
        page = browser.new_page(viewport={"width": 320, "height": 690}, is_mobile=True,
                                has_touch=True, reduced_motion="reduce")
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url + "/") else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
        page.goto(url, wait_until="domcontentloaded")
        page.locator('nav [data-tab="collection"]').tap()
        card_list = page.locator("#mv90CardList")
        card_list.locator(".mv90Tile").first.wait_for()
        assert page.locator("#collection").evaluate("e=>getComputedStyle(e).backgroundColor") == "rgba(0, 0, 0, 0)"
        assert page.locator("#mv90Gacha").evaluate("e=>getComputedStyle(e).backgroundColor") == "rgba(0, 0, 0, 0)"
        assert page.locator("#globalLanguage").is_visible()
        assert page.locator("#mv90Stats").evaluate("e=>getComputedStyle(e).color") == "rgb(245, 242, 252)"
        hud = page.locator("#mv116Hud")
        original = hud.evaluate("e=>parseFloat(getComputedStyle(e).paddingTop)")
        page.evaluate("document.documentElement.style.setProperty('--safe-top','59px')")
        padded = hud.evaluate("e=>parseFloat(getComputedStyle(e).paddingTop)")
        assert abs(padded - original - 59) < .1
        assert page.locator(".mv116HudCoin").evaluate("e=>e.getBoundingClientRect().top >= 59")
        page.evaluate("document.documentElement.style.removeProperty('--safe-top')")
        for width in (320, 375, 393, 430):
            page.set_viewport_size({"width": width, "height": 690})
            for lang in ("ja", "en", "ko", "zh-Hans", "zh-Hant", "es", "fr", "de"):
                page.locator("#globalLanguage").select_option(lang)
                assert page.locator(".mv90Tools").evaluate("e=>e.lang") == lang
                controls = page.locator(".mv90Field")
                assert controls.count() == 4
                assert controls.evaluate_all("""fields=>fields.every(f=>{
                    const label=f.querySelector('label'), input=f.querySelector('input,select');
                    const a=label.getBoundingClientRect(), b=input.getBoundingClientRect();
                    return label.htmlFor===input.id && a.bottom <= b.top &&
                      b.left >= 0 && b.right <= innerWidth && b.width >= 60 && b.height >= 44 &&
                      getComputedStyle(input).backgroundColor==='rgb(32, 32, 43)' &&
                      getComputedStyle(input).color==='rgb(245, 242, 252)';
                })"""), (width, lang)
                assert page.locator("#collection").evaluate("e=>e.scrollWidth <= e.clientWidth + 1"), (width, lang)
        search = page.locator("#mv90Search")
        search.fill("No.001")
        page.wait_for_function("document.querySelectorAll('#mv90CardList .mv90Tile').length === 1")
        assert "001" in card_list.locator(".mv90Num").text_content()
        search.press("Control+a")
        search.press("Backspace")
        assert search.input_value() == ""
        page.wait_for_function("document.querySelectorAll('#mv90CardList .mv90Tile').length > 1")
        page.locator("#mv90Sort").select_option("rarity")
        page.locator("#mv90Page").select_option(index=1)
        assert card_list.locator(".mv90Tile").count() > 0
        assert page.locator("#mvDuelOpen").is_visible()
        browser.close()
print("Dark catalogue, safe-area +59px, 32 device-width/locale cases, search, sort and range passed.")
