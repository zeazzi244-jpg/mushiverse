"""First partner through the real signup form, local award, real 1v1 and resume.
All service calls are mocked; no production reads or writes."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
OUT=Path("rarity-artifacts/first-partner");OUT.mkdir(parents=True,exist_ok=True)
fixture=Path("tests/fixtures/first-partner-auth.js").read_text()
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((428,926),(320,568)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.fulfill(body=fixture,content_type="application/javascript") if r.request.url.endswith("/assets/vendor/supabase/supabase.js") else r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');if(!sessionStorage.getItem('qa-first-init')){sessionStorage.setItem('qa-first-init','yes');sessionStorage.setItem('qa-first-delay','yes');}""")
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(url,wait_until="domcontentloaded")
            welcome=page.locator("#mvFirstPartnerDialog");battle=page.locator(".mvBattleV1Dialog")
            page.wait_for_function("typeof window.mushiverseRecordFreshSignup==='function'&&typeof window.mushiverseStartFirstPartnerBattle==='function'&&!!window.qaFirst")
            assert not welcome.is_visible()
            assert page.evaluate("window.mushiverseFirstPartnerState?.('guest')===null")
            assert page.evaluate("localStorage.getItem('mushiverse-v77-game:guest')===null||!JSON.parse(localStorage.getItem('mushiverse-v77-game:guest')).cards?.length")
            page.evaluate("qaFirst.allowRestore()")
            page.wait_for_function("window.user===null")
            def auth():
                page.locator('nav [data-tab="profile"]').tap()
                field=page.locator("#authEmail")
                if not field.is_visible() and not page.locator("#signOut").is_visible():
                    page.locator("#mv86AdvancedToggle").tap()
            def sign(mode,email):
                auth();page.locator("#authEmail").fill(email);page.locator("#authPassword").fill("fixture-pass-123")
                page.locator("#signUp" if mode=="up" else "#signIn").tap()
            def record(owner):
                return page.evaluate("id=>JSON.parse(localStorage.getItem('mushiverse-v77-game:user:'+id)||'null')",owner)
            def signout():
                auth();page.locator("#signOut").tap();page.wait_for_function("window.user===null")
            new=page.evaluate("qaFirst.NEW");old=page.evaluate("qaFirst.OLD")
            email="new@example.test" if width==428 else "skip@example.test"
            owner=new if width==428 else page.evaluate("qaFirst.SKIP")
            sign("up",email)
            page.wait_for_function("id=>!!localStorage.getItem('mushiverse-first-partner-signup-v1:'+id)",arg=owner)
            assert not welcome.is_visible() and record(owner) is None
            page.evaluate("qaFirst.blockWallet=true")
            sign("in",email)
            page.wait_for_function("id=>window.user?.id===id",arg=owner)
            page.wait_for_function("qaFirst.actions.some(a=>a[1]==='unified_status')")
            assert not welcome.is_visible()
            assert record(owner) is None or not record(owner).get("cards")
            page.evaluate("qaFirst.blockWallet=false;document.dispatchEvent(new Event('mushiverse:shop-closed'))")
            try:expect(welcome).to_be_visible(timeout=10000)
            except AssertionError:
                print("Onboarding diagnostic",page.evaluate("""id=>({owner:window.user?.id,screen:document.body.dataset.screen,
                    status:window.mushiverseFirstPartnerServerEmpty?.(id),proof:window.mushiverseHasFreshSignup?.(window.user),
                    wallet:localStorage.getItem('mushiverse-v77-game:user:'+id),record:window.mushiverseFirstPartnerState?.(id),
                    dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id||d.className),
                    actions:qaFirst.actions.slice(-15),kids:document.body.classList.contains('mv128Kids'),
                    statusMessage:document.getElementById('mvPaidCoinMessage')?.textContent})""",owner))
                print("Offline page errors",errors)
                raise
            first=record(owner);assert len(first["cards"])==1 and first["cards"][0]["rarity"]=="N"
            assert first["coins"]==0 and first["history"]==[] and first["firstPartnerTutorial"]["status"]=="pending"
            assert page.evaluate("id=>!localStorage.getItem('mushiverse-first-partner-signup-v1:'+id)",owner)
            expect(welcome.locator("[data-first-partner-start]")).to_be_enabled()
            assert welcome.locator("[data-first-partner-start]").bounding_box()["width"]>=44
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            page.screenshot(path=str(OUT/f"welcome-{width}.png"),animations="disabled")
            if width==320:
                welcome.locator("[data-first-partner-skip]").tap()
                expect(welcome).not_to_be_visible()
                assert record(owner)["firstPartnerTutorial"]["status"]=="skipped"
                assert record(owner)["cards"]==first["cards"]
                assert page.evaluate("qaFirst.events.length")==0
                page.reload(wait_until="domcontentloaded")
                page.wait_for_function("id=>window.user?.id===id&&typeof window.mushiverseFirstPartnerState==='function'",arg=owner)
                expect(welcome).not_to_be_visible();assert record(owner)["cards"]==first["cards"]
                page.close();continue
            # Reload and restore the actual authenticated session: no reroll or grant.
            page.reload(wait_until="domcontentloaded")
            expect(welcome).to_be_visible(timeout=10000)
            assert record(owner)==first
            page.evaluate("Math.random=()=>0")
            page.clock.install()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            welcome.locator("[data-first-partner-start]").tap()
            expect(battle).to_be_visible(timeout=5000)
            expect(welcome).not_to_be_visible()
            expect(battle.locator(".soloIntro")).to_have_text("READY")
            page.clock.run_for(3000)
            expect(battle.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            expect(battle.locator(".mvBattleV1Panel")).to_have_count(2)
            expect(battle.locator(".rpsCard[data-art=true]")).to_have_count(2)
            expect(battle.locator(".soloFirstPartnerTip")).to_contain_text("10秒")
            expect(battle.locator(".mvBattleV1Panel").first).to_contain_text(first["cards"][0]["name"])
            page.screenshot(path=str(OUT/"actual-battle.png"),animations="disabled")
            # Interrupt during a real round. Restore the same partner, never
            # a second award or a false completed lesson. Restart the match.
            battle.locator("[data-hand=paper]").evaluate("e=>e.click()")
            page.clock.run_for(2400)
            assert record(owner)==first and not battle.locator(".rpsResult").is_visible()
            page.clock.resume()
            page.reload(wait_until="domcontentloaded")
            expect(welcome).to_be_visible(timeout=10000)
            assert record(owner)==first and page.evaluate("qaFirst.events.length")==0
            page.evaluate("Math.random=()=>0")
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            welcome.locator("[data-first-partner-start]").tap()
            expect(battle).to_be_visible()
            page.clock.run_for(3000)
            expect(battle.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            seen_special=False
            for turn in range(20):
                if battle.locator(".rpsResult").is_visible():break
                expect(battle.locator("[data-hand=paper]")).to_be_enabled()
                if battle.locator(".rpsSkill").is_enabled():
                    battle.locator(".rpsSkill").evaluate("e=>e.click()");seen_special=True
                battle.locator("[data-hand=paper]").evaluate("e=>e.click()")
                expect(battle.locator(".soloCpuHand[data-revealed=true]")).to_have_count(1)
                page.clock.run_for(2400)
            expect(battle.locator(".rpsResult")).to_be_visible()
            expect(battle.locator("[data-first-partner-done]")).to_be_enabled()
            assert seen_special
            assert record(owner)==first
            page.screenshot(path=str(OUT/"actual-result.png"),animations="disabled")
            battle.locator("[data-first-partner-done]").evaluate("e=>e.click()")
            page.clock.run_for(100)
            expect(battle).not_to_be_visible()
            assert record(owner)["firstPartnerTutorial"]["status"]=="completed"
            assert record(owner)["cards"]==first["cards"] and record(owner)["coins"]==0
            assert page.evaluate("qaFirst.events")==[{"owner":owner}]
            page.clock.resume()
            completed=record(owner)
            # An existing signed-in player and their saved data are untouched.
            page.evaluate("id=>localStorage.setItem('mushiverse-v77-game:user:'+id,JSON.stringify({coins:777,cards:[{name:window.mushiverseClassicCards[0].name,rarity:'N'}],history:[],marker:'existing'}))",old)
            old_before=record(old)
            signout();sign("in","old@example.test")
            page.wait_for_function("id=>window.user?.id===id",arg=old)
            expect(welcome).not_to_be_visible();assert record(old)==old_before
            signout();sign("in",email)
            page.wait_for_function("id=>window.user?.id===id",arg=owner)
            expect(welcome).not_to_be_visible();assert record(owner)==completed
            assert page.evaluate("qaFirst.events")==[{"owner":owner}]
            assert not page.evaluate("qaFirst.actions.some(a=>['unified_draw','starter_claim'].includes(a[1]))")
            assert not errors,errors
            page.close()
        browser.close()
print("Actual signup + authenticated local single partner + resume + normal 10s 1v1 HP0 and special + exactly one completion event + explicit skip + existing owner untouched.")
