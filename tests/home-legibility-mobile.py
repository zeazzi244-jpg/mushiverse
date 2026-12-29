"""Offline actual rendered 320/390/428px home/settings; no production requests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

with ThreadingHTTPServer(("127.0.0.1",0), partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in [(320,568),(390,844),(428,926)]:
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(url+"/") else route.abort())
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');
              window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{MushiverseCoins:{async openShop(){},async closeShop(){},async addListener(){}}}};
              """)
            page.goto(url,wait_until="domcontentloaded")
            page.locator('nav [data-tab="profile"]').tap()
            page.evaluate("""()=>{document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px')}""")
            hud=page.locator("#mv116Hud")
            expect(hud).to_be_visible()
            expect(page.locator("#mv86ProfileCard")).to_be_visible()
            expect(page.locator("#mv86AdvancedToggle")).to_be_visible()
            expect(page.locator("#mv128Settings")).to_be_hidden()
            intro=page.locator("#profile>.mvSectionIntro")
            expect(intro).to_be_hidden()
            expect(intro).to_have_attribute("inert","")
            expect(hud.locator(".mvHeaderMark strong")).to_have_text("MUSHIVERSE")
            expect(hud.locator(".mvHeaderMark")).to_be_visible()
            assert page.locator("nav.nav button:visible").count()==4
            page.evaluate("window.scrollTo(0,0)")
            b=hud.bounding_box()
            print("HUD",width,b,hud.evaluate("""e=>Array.from(e.children).map(x=>({cls:x.className,id:x.id,box:x.getBoundingClientRect().toJSON(),display:getComputedStyle(x).display}))"""),flush=True)
            bell=hud.locator("#mvHomeAnnouncementsOpen")
            expect(bell).to_be_visible()
            assert bell.bounding_box()["width"]>=44 and bell.bounding_box()["height"]>=44
            assert b["y"]>=46 and b["height"]<=160 and b["x"]>=0 and b["x"]+b["width"]<=width+1,(width,b)
            assert page.locator("#mv116Hud").evaluate("e=>getComputedStyle(e).position")=="relative"
            plus=page.locator("#mv116CoinsPlus")
            expect(plus).to_be_visible()
            assert plus.bounding_box()["width"]>=44 and plus.bounding_box()["x"]+plus.bounding_box()["width"]<=width+1
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            expect(page.locator("#mv86AdvancedToggle")).to_have_attribute("aria-expanded","false")
            page.locator("#mv86AdvancedToggle").tap()
            expect(page.locator("#mv128Settings")).to_be_visible()
            expect(page.locator("#mv86AdvancedToggle")).to_have_attribute("aria-expanded","true")
            settings=page.locator("#mv128Settings")
            assert settings.evaluate("e=>e.previousElementSibling.id")=="mv86AdvancedToggle"
            assert settings.bounding_box()["y"]>=hud.bounding_box()["y"]+hud.bounding_box()["height"]
            # Actual foreground/background colors, including nested form fields.
            for selector in ["#mv86Name","#mv128Settings h3","#mv128Settings select"]:
                target=page.locator(selector+":visible")
                assert target.count()>0,selector
                assert target.evaluate_all(r"""nodes=>nodes.every(e=>{let fg=getComputedStyle(e).color,bg=getComputedStyle(e).backgroundColor,n=e;
                    while(bg==='rgba(0, 0, 0, 0)'&&n.parentElement){n=n.parentElement;bg=getComputedStyle(n).backgroundColor}
                    function lum(rgb){const v=rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]}
                    const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5})"""),selector
            expect(page.locator("#authArea")).to_be_visible()
            page.locator("#mv86AdvancedToggle").tap();expect(settings).to_be_hidden()
            page.locator('nav [data-tab="gacha"]').tap()
            expect(page.locator("#mv116Hud .mv116HudIdentity")).to_be_hidden()
            # Avoid actual gacha purchases or draws; switch to cards/home only.
            page.locator('nav [data-tab="collection"]').tap()
            expect(page.locator("#mv116Hud .mv116HudIdentity")).to_be_hidden()
            assert page.locator("nav.nav button:visible").count()==4
            page.locator('nav [data-tab="profile"]').tap();expect(page.locator("#mv116Hud .mv116HudIdentity")).to_be_visible()
            page.close()
        browser.close()
print("Home 320/390/428px: safe area, compact HUD, contrast, settings, four tabs and shop link passed.")
