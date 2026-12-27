"""Actual offline screen BGM on iPhone-sized Chromium, never production.
Native iOS player is validated separately by the unsigned simulator build
and mock bridge unit tests; this test verifies actual decoded WebAudio."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
AUDIO="""(()=>{
 window.qaBgm={sources:[],gainUpdates:[]};
 const C=window.AudioContext||window.webkitAudioContext;
 const create=C.prototype.createBufferSource;
 C.prototype.createBufferSource=function(){
   const source=create.call(this),ctx=this,id=qaBgm.sources.length;
   const rec={id,duration:null,loop:false,startedAt:null,stopAt:null,ended:false};qaBgm.sources.push(rec);
   const start=source.start.bind(source),stop=source.stop.bind(source);
   source.start=function(at=0,...rest){rec.duration=source.buffer?.duration;rec.loop=source.loop;rec.startedAt=Math.max(ctx.currentTime,at);return start(at,...rest)};
   source.stop=function(at=0){rec.stopAt=Math.max(ctx.currentTime,at);return stop(at)};
   source.addEventListener('ended',()=>{rec.ended=true});
   return source;
 };
})()"""
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--autoplay-policy=user-gesture-required"])
        for width,height in ((320,568),(390,844),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','true');localStorage.setItem('mushiverse-gacha-mute','false');localStorage.setItem('mushiverse-gacha-volume','0.45')")
            page.add_init_script(AUDIO);page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("window.mushiversePresentSettledGacha&&document.getElementById('mvScreenAmbienceStyle')")
            page.evaluate("qaGacha.setup()")
            def loops(duration):
                return page.evaluate("d=>qaBgm.sources.filter(x=>x.loop&&x.startedAt!==null&&Math.abs(x.duration-d)<.18)",duration)
            def wait_loop(duration,count):
                page.wait_for_function("([d,n])=>qaBgm.sources.filter(x=>x.loop&&x.startedAt!==null&&Math.abs(x.duration-d)<.18).length>=n",arg=[duration,count],timeout=10000)
                return loops(duration)[-1]
            def ended(id):
                page.wait_for_function("id=>qaBgm.sources[id]?.ended",arg=id,timeout=10000)
            page.locator('nav [data-tab="gacha"]').tap()
            g=wait_loop(82.285708,1);assert not g["ended"],g
            expect(page.locator("#mvPaidCoinSingle")).to_be_enabled(timeout=10000)
            page.locator("#mvPaidCoinSingle").evaluate("e=>e.click()")
            overlay=page.locator("#mv88Reveal");expect(overlay).to_be_visible()
            # The approved BGM remains the same loop throughout a real local
            # fixture draw and opening/reveal, never replaced by a second BGM.
            first=overlay.locator(".mv88CapsuleCell").first
            expect(first).to_be_enabled(timeout=10000);first.tap()
            page.wait_for_function("document.querySelector('#mv88Reveal')?.dataset.openedCount==='1'",timeout=10000)
            assert len(loops(82.285708))==1 and not loops(82.285708)[0]["ended"]
            overlay.locator(".mv88Close").evaluate("e=>e.click()")
            if overlay.count():overlay.locator(".mv88Close").evaluate("e=>e.click()")
            expect(overlay).to_have_count(0)
            assert len(loops(82.285708))==1
            page.locator('nav [data-tab="collection"]').tap()
            c=wait_loop(57.6,1);ended(g["id"]);assert c["startedAt"]+0.03>=loops(82.285708)[0]["stopAt"]
            page.locator("#mv90Search").fill("No.001")
            page.locator("#mv90CardList .mv90Tile").tap()
            expect(page.locator("#mv90Dialog")).to_be_visible()
            assert len(loops(57.6))==1 and not loops(57.6)[0]["ended"]
            page.locator("#mv90Dialog .mv90Close").tap();assert len(loops(57.6))==1
            # Background lifecycle simulates a real visibility transition, not
            # a forged music control. Stop and resume the same approved track.
            page.evaluate("""()=>{window.qaHidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.qaHidden});document.dispatchEvent(new Event('visibilitychange'));}""")
            ended(c["id"]);assert len(loops(57.6))==1
            page.evaluate("""()=>{window.qaHidden=false;document.dispatchEvent(new Event('visibilitychange'));}""")
            resumed=wait_loop(57.6,2)
            # The master and independent volumes live in Home > Details.
            page.locator('nav [data-tab="profile"]').tap();ended(resumed["id"])
            toggle=page.locator("#mvSoundBgm")
            if not toggle.is_visible():page.locator("#mv86AdvancedToggle").tap()
            expect(toggle).to_be_visible();expect(page.locator("#mvSoundSfx")).to_be_visible()
            expect(page.locator("#mvSoundGachaBgm")).to_have_value("55")
            expect(page.locator("#mvSoundCardBgm")).to_have_value("52")
            assert page.locator("#collection .mvScreenAmbience").is_hidden()
            toggle.tap();expect(toggle).to_have_attribute("aria-pressed","false")
            page.locator('nav [data-tab="collection"]').tap()
            assert len(loops(57.6))==2
            page.locator('nav [data-tab="profile"]').tap()
            if not toggle.is_visible():page.locator("#mv86AdvancedToggle").tap()
            toggle.tap();expect(toggle).to_have_attribute("aria-pressed","true")
            sfx=page.locator("#mvSoundSfx");sfx.tap();expect(sfx).to_have_attribute("aria-pressed","false")
            assert page.evaluate("localStorage.getItem('mushiverse-global-bgm-enabled-v1')")== "true"
            gacha_slider=page.locator("#mvSoundGachaBgm");gacha_slider.press("End")
            for _ in range(2):gacha_slider.press("ArrowLeft")
            card_slider=page.locator("#mvSoundCardBgm");card_slider.press("End")
            for _ in range(4):card_slider.press("ArrowLeft")
            assert page.evaluate("localStorage.getItem('mushiverse-gacha-bgm-volume')")=="0.58"
            assert page.evaluate("localStorage.getItem('mushiverse-card-bgm-volume')")=="0.61"
            sfx.tap();expect(sfx).to_have_attribute("aria-pressed","true")
            page.locator('nav [data-tab="collection"]').tap();c3=wait_loop(57.6,3)
            page.locator('nav [data-tab="gacha"]').tap();g2=wait_loop(82.285708,2);ended(c3["id"])
            assert g2["startedAt"]+0.03>=loops(57.6)[-1]["stopAt"]
            # Allow retiring AudioBufferSource ended events to complete after the\n            # scheduled sequential fade; no simultaneous audible start is allowed.\n            page.wait_for_function("qaBgm.sources.filter(r=>r.loop&&r.startedAt!==null&&!r.ended).length===1",timeout=10000)\n            assert page.evaluate("qaBgm.sources.filter(r=>r.loop&&r.startedAt!==null&&!r.ended).length===1"),page.evaluate("qaBgm.sources")
            assert not errors,errors
            print(f"{width}x{height}: actual V4 82.286s + Shadow Archive 57.6s, one loop through draw and card detail, sequential fade, mute and background resume verified")
            page.close()
        browser.close()
