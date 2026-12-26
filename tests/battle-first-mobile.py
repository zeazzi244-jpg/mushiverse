"""Offline mobile smoke for the player-facing 1v1 entry (no production network)."""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in [(320,568),(390,844),(428,926)]:
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(url+"/") else route.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'")
            page.evaluate("""() => {window.user={id:'solo-fixture'}; const cards=window.mushiverseGachaCatalogue.slice(0,2).map(([name,rarity])=>({name,rarity}));localStorage.setItem('mushiverse-v77-game:user:solo-fixture',JSON.stringify({coins:70,cards}));}""")
            page.clock.install()
            page.locator("#mvBattleNav").tap()
            d=page.locator(".mvBattleV1Dialog")
            expect(d).to_be_visible()
            expect(d.locator('.soloTutorial')).to_be_visible()
            d.locator('[data-tutorial-sample="0"]').tap()
            d.locator('[data-tutorial-hand="paper"]').tap()
            d.locator('[data-tutorial-skill="true"]').tap()
            d.locator('[data-tutorial-done="true"]').tap()
            expect(d.locator(".soloRosterRow")).to_have_count(2)
            expect(d.locator(".soloVisualChoice")).to_have_count(0)
            expect(d.locator(".rpsPrimary")).to_have_count(0)
            expect(d.locator(".soloComparison")).to_have_count(0)
            expect(d.locator(".soloRosterThumb")).to_have_count(2)
            expect(d.locator(".soloRosterRow .mvSharedCardArt")).to_have_count(2)
            page.wait_for_function("Array.from(document.querySelectorAll('.soloRosterRow img')).length===2 && Array.from(document.querySelectorAll('.soloRosterRow img')).every(i=>i.complete && i.naturalWidth>0)")
            assert d.locator(".soloRosterRow").evaluate_all("rows=>rows.every(row=>{const r=row.getBoundingClientRect(), c=row.querySelector('.soloRosterCaption').getBoundingClientRect();return r.height>=44 && c.bottom<=r.bottom && c.right<=r.right && r.right<=innerWidth})")
            d.locator(".soloRosterRow").first.tap()
            expect(d.locator(".soloCompare")).to_have_count(2)
            expect(d.locator(".soloMatchup")).to_be_visible()
            expect(d.locator(".soloRoster")).to_have_count(0)
            d.locator(".soloBack").tap()
            expect(d.locator(".soloRosterRow")).to_have_count(2)
            d.locator(".soloRosterRow").first.tap()
            expect(d.locator(".rpsPrimary")).to_be_enabled()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            d.locator(".rpsPrimary").evaluate('e=>e.click()')
            expect(d.locator(".soloIntro")).to_have_text("READY")
            page.clock.run_for(2000)
            expect(d.locator(".soloIntro")).to_have_text("BATTLE")
            page.clock.run_for(1000)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            # The single timer is in the lower center of the battlefield, not in the top HUD.
            arena=d.locator(".rpsArena").bounding_box()
            timer=d.locator(".rpsArena #mvBattleV1ChoiceTimer").bounding_box()
            assert abs((timer["x"]+timer["width"]/2)-(arena["x"]+arena["width"]/2))<8
            assert timer["y"]+timer["height"]/2>arena["y"]+arena["height"]*.60
            assert timer["y"]+timer["height"]<=arena["y"]+arena["height"]
            assert timer["height"]>=30
            expect(d.locator(".mvBattleV1Panel")).to_have_count(2)
            expect(d.locator(".rpsCard[data-art=true]")).to_have_count(2)
            expect(d.locator("canvas.rpsInsectModel")).to_have_count(0)
            expect(d).to_have_class("mvBattleV1Dialog soloBattleFocus")
            expect(d.locator(".rpsCard[data-art=true] img")).to_have_count(2)
            page.wait_for_function("Array.from(document.querySelectorAll('.rpsArena .rpsCard[data-art=true] img')).length===2 && Array.from(document.querySelectorAll('.rpsArena .rpsCard[data-art=true] img')).every(i=>i.complete && i.naturalWidth>0)")
            expect(d.locator(".mvBattleV1Hands [data-hand-art]")).to_have_count(3)
            expect(d.locator(".soloFoeHands [data-hand-art]")).to_have_count(3)
            expect(d.locator(".soloCpuHand[data-revealed=true]")).to_have_count(0)
            left=d.locator(".soloHandSide[data-side=player]").bounding_box()
            right=d.locator(".soloHandSide[data-side=cpu]").bounding_box()
            assert left["x"]+left["width"]<=right["x"]
            assert right["x"]+right["width"]<=width
            # Both sides use the same three-corner arcade arrangement.
            for attr in ["data-hand","data-cpu-option"]:
                rock=d.locator(f'[{attr}="rock"]').bounding_box()
                scissors=d.locator(f'[{attr}="scissors"]').bounding_box()
                paper=d.locator(f'[{attr}="paper"]').bounding_box()
                assert rock["y"]+rock["height"]<=min(scissors["y"],paper["y"])
                assert scissors["x"]<rock["x"]<paper["x"]
                assert scissors["x"]+scissors["width"]<=paper["x"]
            assert d.locator(".mvBattleV1Hands button").evaluate_all("rows=>rows.every(b=>b.getBoundingClientRect().width>=44)")
            expect(d.locator(".mvBattleV1Hands .mv120Icon")).to_have_count(0)
            # Catch the large dead space reported on iPhone 12 Pro Max.
            gap=d.locator(".rpsControls").bounding_box()["y"]-(d.locator(".rpsArena").bounding_box()["y"]+d.locator(".rpsArena").bounding_box()["height"])
            assert 0<=gap<=45, f"arena/controls gap {gap}"
            assert d.locator(".soloDuelHands").bounding_box()["y"]+d.locator(".soloDuelHands").bounding_box()["height"]<=height
            # The unrevealed CPU hand has already committed; only elapsed time
            # changes the deadline, even if the device clock jumps.
            now=page.evaluate('Date.now()')
            page.clock.set_system_time((now+3600000)/1000)
            page.clock.run_for(3000)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("7")
            page.clock.set_system_time((now-3600000)/1000)
            page.clock.run_for(4000)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("3")
            expect(d.locator(".soloCpuHand[data-revealed=true]")).to_have_count(0)
            d.locator('[data-hand="rock"]').evaluate('e=>e.click()')
            expect(d.locator('[data-hand="rock"]')).to_be_disabled()
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_have_count(0)
            expect(d.locator(".rpsRoundReadout")).to_be_visible()
            expect(d.locator(".soloCpuHand[data-revealed=true]")).to_have_count(1)
            page.clock.run_for(280)
            if d.locator('.rpsDamage').count():
                page.clock.run_for(1500)
                expect(d.locator('.rpsDamage')).to_be_visible()
                expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
                page.clock.run_for(500)
            else:page.clock.run_for(270)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:solo-fixture')).coins===70")
            assert d.locator(".mvBattleV1Hands button").evaluate_all("buttons=>buttons.every(b=>b.getBoundingClientRect().height>=44)")
            d.locator(".mvBattleV1Top button").last.evaluate("e=>e.click()")
            expect(d).not_to_be_visible()
            page.close()
        browser.close()
print("Solo battle mobile smoke: passed")
