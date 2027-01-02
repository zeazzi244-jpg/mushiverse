"""Actual mobile onboarding UI, isolated mock RPC. No production connections."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
fixture=Path("tests/fixtures/first-partner-server-auth.js").read_text()
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((428,926),(320,568)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.fulfill(body=fixture,content_type="application/javascript") if r.request.url.endswith("/assets/vendor/supabase/supabase.js") else r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            errors=[];page.on("pageerror",lambda e:errors.append(e.stack))
            page.goto(url,wait_until="domcontentloaded")
            welcome=page.locator("#mvFirstPartnerDialog");battle=page.locator(".mvBattleV1Dialog");invite=page.locator("#mvReferralDialog")
            page.wait_for_function("typeof window.mushiverseStartFirstPartnerBattle==='function'&&!!window.qaFirst&&typeof window.mushiverseOfferFirstReferral==='function'")
            assert not welcome.is_visible()
            def auth():
                page.locator('nav [data-tab="profile"]').tap()
                field=page.locator("#authEmail")
                if not field.is_visible() and not page.locator("#signOut").is_visible():
                    page.locator("#mv86AdvancedToggle").tap()
            def sign(mode,email):
                auth();page.locator("#authEmail").fill(email);page.locator("#authPassword").fill("fixture-pass-123")
                page.locator("#signUp" if mode=="up" else "#signIn").tap()
            def signout():
                auth();page.locator("#signOut").tap();page.wait_for_function("window.user===null")
            owner=page.evaluate("qaFirst.NEW");old=page.evaluate("qaFirst.OLD")
            email="new@example.test"
            sign("up",email)
            page.wait_for_function("!!JSON.parse(sessionStorage.getItem('qa-first-accounts')||'{}')[qaFirst.NEW]")
            assert not welcome.is_visible()
            page.evaluate("qaFirst.blockPartner=true")
            sign("in",email)
            page.wait_for_function("id=>window.user?.id===id",arg=owner)
            page.wait_for_function("qaFirst.actions.some(a=>a[0]==='first_partner_v1'&&a[1]==='resume')")
            assert not welcome.is_visible()
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==0
            page.evaluate("qaFirst.blockPartner=false;window.dispatchEvent(new Event('online'))")
            expect(welcome).to_be_visible(timeout=15000)
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
            first=page.evaluate("qaFirst.partner(qaFirst.NEW)")
            assert first=={"cardId":"mv-classic-001","rarity":"N","stage":"battle"}
            assert page.evaluate("window.mushiverseWithFirstPartner([]).length===1")
            assert page.evaluate("window.mushiverseWithFirstPartner(window.mushiverseWithFirstPartner([])).length===1")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert welcome.locator("[data-first-partner-start]").bounding_box()["height"]>=44
            page.reload(wait_until="domcontentloaded")
            expect(welcome).to_be_visible(timeout=15000)
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
            assert page.evaluate("qaFirst.partner(qaFirst.NEW)")==first
            page.evaluate("Math.random=()=>0")
            page.clock.install()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            welcome.locator("[data-first-partner-start]").tap()
            expect(battle).to_be_visible()
            page.clock.run_for(3000)
            expect(battle.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            expect(battle.locator(".mvBattleV1Panel")).to_have_count(2)
            # Verify mistakes, repeated timeout, all hands, special arming and exact victory.
            hp=battle.locator('[data-side=player] .rpsValue').inner_text()
            seen_special=False
            for round in range(4):
                expect(battle.locator(".mvBattleV1TopStatus")).to_contain_text(str(round+1))
                if round==3:
                    expect(battle.locator('.rpsSkill[data-guided-target=true]')).to_be_enabled()
                    battle.locator('[data-hand=rock]').evaluate("e=>e.click()")
                    expect(battle.locator('.rpsSkill[data-guided-target=true]')).to_be_enabled()
                    battle.locator(".rpsSkill").evaluate("e=>e.click()")
                    seen_special=True
                guide=battle.locator('[data-hand][data-guided-target=true]')
                expect(guide).to_have_count(1)
                target=guide.get_attribute('data-hand')
                if round<3:assert target==['rock','scissors','paper'][round]
                wrong=battle.locator('[data-hand]:not([data-guided-target=true])').first
                wrong.evaluate("e=>e.click()")
                expect(battle.locator('[data-side=player] .rpsValue')).to_have_text(hp)
                expect(guide).to_be_enabled()
                page.clock.run_for(10000)
                expect(battle.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
                expect(guide).to_be_enabled()
                expect(battle.locator('[data-side=player] .rpsValue')).to_have_text(hp)
                guide.evaluate("e=>e.click()")
                expect(battle.locator(".soloCpuHand[data-revealed=true]")).to_have_count(1)
                page.clock.run_for(2400)
            expect(battle.locator(".rpsResult")).to_be_visible()
            expect(battle.locator(".rpsResult")).to_contain_text("VICTORY")
            expect(battle.locator('[data-side=player] .rpsValue')).to_have_text(hp)
            expect(battle.locator('[data-side=cpu] .rpsValue')).to_contain_text('HP 0 /')
            assert seen_special
            expect(battle.locator("[data-first-partner-done]")).to_be_enabled()
            assert seen_special
            assert page.evaluate("qaFirst.partner(qaFirst.NEW)")==first
            page.evaluate("qaFirst.blockPartner=true")
            battle.locator("[data-first-partner-done]").evaluate("e=>e.click()")
            page.clock.run_for(100)
            expect(battle.locator(".soloFirstPartnerError")).not_to_be_empty()
            assert battle.is_visible()
            page.evaluate("qaFirst.blockPartner=false")
            battle.locator("[data-first-partner-done]").evaluate("e=>{e.click();e.click()}")
            page.clock.run_for(100)
            page.clock.resume()
            expect(battle).not_to_be_visible(timeout=10000)
            expect(invite).to_be_visible(timeout=15000)
            assert page.evaluate("qaFirst.partner(qaFirst.NEW).stage")== "invite"
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
            page.evaluate("qaFirst.blockInvite=true")
            invite.locator("#mvReferralSkip").tap()
            expect(invite.locator("#mvReferralStatus")).not_to_be_empty()
            assert invite.is_visible()
            page.evaluate("qaFirst.blockInvite=false")
            invite.locator("#mvReferralSkip").tap()
            expect(invite).not_to_be_visible(timeout=15000)
            assert page.evaluate("qaFirst.partner(qaFirst.NEW).stage")== "home"
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("window.mushiverseFirstPartnerState?.(qaFirst.NEW)?.stage==='home'")
            assert not welcome.is_visible() and not invite.is_visible()
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
            assert page.evaluate("window.mushiverseWithFirstPartner([]).length")==1
            signout();sign("in","old@example.test")
            page.wait_for_function("id=>window.user?.id===id",arg=old)
            page.wait_for_function("qaFirst.actions.some(a=>a[0]==='first_partner_v1'&&a[2]===qaFirst.OLD)")
            assert not welcome.is_visible() and not invite.is_visible()
            assert page.evaluate("window.mushiverseWithFirstPartner([]).length")==0
            assert page.evaluate("qaFirst.grants(qaFirst.OLD)")==0
            assert not errors,errors
            page.close()
        browser.close()
print("Two phone sizes: signup, offline recovery, one durable mock starter, reload, three hands, special and KO, retry, invite skip/retry, home and existing-account isolation.")
