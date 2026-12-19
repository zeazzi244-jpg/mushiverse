"""Offline mobile smoke: live morphs without delaying play or altering stats."""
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
        for roll, skill, assisted, mode, expected in (
            (.50, True, False, "no-preference", "skill"),
            (.20, False, True, "no-preference", "assist"),
            (.20, True, True, "reduce", "fusion"),
        ):
            page = browser.new_page(viewport={"width":320,"height":690},is_mobile=True,
                                    has_touch=True,reduced_motion=mode)
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.goto(url,wait_until="domcontentloaded")
            page.locator("#mvBattleNav").tap()
            d=page.locator("#mvDuel")
            d.get_by_role("button",name="3 vs 3",exact=True).tap()
            page.evaluate("(r)=>{Math.random=()=>r}",roll)
            d.locator(".duelGo").tap()
            if skill:
                d.locator(".duelSkills button").first.tap()
            if assisted:
                d.locator(".duelSupportUse").tap()
            d.locator(".duelGrid button").first.tap()
            player=d.locator(".duelPair > .duelCard").first
            armor=player.locator(".duelMorphArmor")
            assert player.get_attribute("data-duel-morph")==expected
            assert armor.is_visible()
            assert "変身" in player.locator(".duelMorphBadge").text_content()
            power=player.locator(".duelPower")
            assert " = " in power.text_content()
            assert power.evaluate("e=>getComputedStyle(e).visibility") == "visible"
            assert armor.evaluate("e=>getComputedStyle(e).animationName")==("duelFormArmor" if mode=="no-preference" else "none")
            assert d.locator(".duelGo").is_enabled()
            if roll==.20:
                assert d.locator(".duelPair > .duelCard").last.get_attribute("data-duel-morph")=="skill"
            page.evaluate("document.dispatchEvent(new Event('mushiverse:language-changed'))")
            assert not d.locator(".duelTransforming").count()
            assert armor.is_visible()
            d.locator(".duelGo").tap()
            d.locator(".duelGrid button").first.tap()
            assert d.locator(".duelPair > .duelCard").first.get_attribute("data-duel-morph") is None
            if assisted:
                assert "CPU −1" in d.locator(".duelSupportResult").text_content()
            page.close()
        browser.close()
print("Skill, support and fusion forms, CPU form, no replay, and reduced motion passed at 320px.")
