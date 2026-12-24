"""Offline MP3 actually decodes and plays in Chromium at iPhone CSS size.

Chromium is muted at the device output only; media playback state is real.
No production network or user data is used.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--mute-audio"])
        page=browser.new_page(viewport={"width":428,"height":926},device_scale_factor=1,is_mobile=True,has_touch=True)
        page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(url+"/") else route.abort())
        page.add_init_script("""
localStorage.setItem('mushiverse-language-v1','ja');
localStorage.setItem('mushiverse-battle-mute','false');
localStorage.setItem('mushiverse-gacha-mute','true');
localStorage.setItem('mushiverse-screen-ambience','false');
const OriginalAudio=window.Audio;
window.Audio=function(src){const a=new OriginalAudio(src);if(String(src).includes('battle-mindgame-heavy-bass.mp3')){window.__battleTrack=a;}return a;};
window.Audio.prototype=OriginalAudio.prototype;
""")
        page.goto(url,wait_until="domcontentloaded")
        page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'")
        page.evaluate("""()=>{window.user={id:'track-fixture'};const cards=window.mushiverseGachaCatalogue.slice(0,2).map(([name,rarity])=>({name,rarity}));localStorage.setItem('mushiverse-v77-game:user:track-fixture',JSON.stringify({coins:70,cards}));}""")
        page.locator("#mvBattleNav").tap()
        d=page.locator(".mvBattleV1Dialog")
        expect(d).to_be_visible()
        page.wait_for_function("window.__battleTrack && !window.__battleTrack.paused && window.__battleTrack.currentTime > .15",timeout=15000)
        before=page.evaluate("__battleTrack.currentTime")
        d.locator('[data-tutorial-skip="true"]').tap()
        d.locator(".soloRosterRow").first.tap()
        d.locator(".rpsPrimary").tap()
        page.wait_for_function("window.__battleTrack && !window.__battleTrack.paused && window.__battleTrack.currentTime > .15",timeout=15000)
        assert page.evaluate("__battleTrack.currentTime")>=before,"the track must not restart when the fight begins"
        info=page.evaluate("({duration:__battleTrack.duration,loop:__battleTrack.loop,ready:__battleTrack.readyState})")
        assert 38 < info["duration"] < 39 and info["loop"] and info["ready"]>=2,info
        d.locator(".rpsAudioToggle").tap()
        page.wait_for_function("window.__battleTrack.paused")
        d.locator(".rpsAudioToggle").tap()
        page.wait_for_function("!window.__battleTrack.paused")
        d.locator(".mvBattleV1Top button").last.tap()
        page.wait_for_function("window.__battleTrack.paused && __battleTrack.currentTime===0")
        expect(d).not_to_be_visible()
        assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:track-fixture')).coins===70")
        browser.close()
print("Actual offline MP3 decode, playback, loop, mute, resume, close, and wallet isolation passed.")
