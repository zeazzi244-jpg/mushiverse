"""Actual bundled local/server gacha entry, confirmed-only role, offline assets."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        page=browser.new_page(viewport={"width":428,"height":926},is_mobile=True,has_touch=True,reduced_motion="no-preference")
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
        page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
        errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(url,wait_until="domcontentloaded")
        page.wait_for_function("typeof window.mushiversePresentSettledGacha==='function'&&window.mushiverseClassicCards?.length>=100")
        page.evaluate("qaGacha.setup()")
        page.locator('nav [data-tab="gacha"]').tap()
        page.clock.install()
        single=page.locator("#mvPaidCoinSingle");ten=page.locator("#mvPaidCoinTen")
        overlay=page.locator("#mv88Reveal");alba=page.locator(".mvAlbaRevealDialog")
        role=page.locator(".mvGachaConfirmMechanism")
        A='gacha-role-a';B='gacha-role-b'
        def local(owner=A):return page.evaluate("id=>JSON.parse(localStorage.getItem('mushiverse-v77-game:user:'+id))",owner)
        def wallet(owner=A):return page.evaluate("id=>qaGacha.wallets[id]",owner)
        def conf():return page.evaluate("qaGacha.events.filter(e=>e.type==='mushiverse:gacha-confirmed-high-rarity').map(e=>e.detail)")
        def count():return len(conf())
        def event_count(kind):return page.evaluate("kind=>qaGacha.events.filter(e=>e.type===kind).length",kind)
        def wait_source(btn,source):expect(btn).to_have_attribute("data-draw-source",source,timeout=6000)
        def draw(btn):expect(btn).to_be_enabled();btn.evaluate("e=>e.click()")
        def close_ssr():
            if not overlay.locator(".mv88Results").is_visible():overlay.locator(".mv88Close").evaluate("e=>e.click()")
            expect(overlay.locator(".mv88Results")).to_be_visible()
            overlay.locator(".mv88Close").evaluate("e=>e.click()")
            expect(overlay).to_have_count(0)
        def fresh_ssr(btn,n,source):
            wait_source(btn,source);before=count();draw(btn)
            expect(overlay).to_be_visible();expect(role).to_have_count(0)
            assert count()==before
            page.clock.run_for(1400)
            expect(overlay.locator('.mv88CapsuleCell').first).to_be_enabled()
            assert count()==before
            overlay.locator('.mv88CapsuleCell').first.evaluate('e=>e.click()');page.clock.run_for(int(overlay.get_attribute('data-disclose-at')))
            expect(role).to_be_visible();expect(role).to_have_attribute("data-confirm-tier","SSR")
            expect(role.locator(".mvConfirmWing")).to_have_count(2)
            expect(overlay.locator(".mv88Phase")).to_contain_text("SSR確定")
            assert conf()[-1]=={"rarity":"SSR","count":n} and count()==before+1
            close_ssr();page.clock.run_for(15000);assert count()==before+1
        def funds(free,paid):
            page.evaluate("args=>qaGacha.setFunds(...args)",[free,paid])
        # Real local single and ten, after the existing save, one role per draw group.
        wait_source(single,"legacy");page.evaluate("Math.random=()=>0")
        local_before=local();fresh_ssr(single,1,"legacy");fresh_ssr(ten,10,"legacy")
        after=local();assert after["coins"]==local_before["coins"]-500
        assert len(after["cards"])==len(local_before["cards"])+11
        assert wallet()["spent"]==0 and count()==2
        # A real lower rarity can reach phase3 but never trigger mechanical confirmation.
        page.evaluate("Math.random=()=>.99");draw(single);expect(overlay).to_be_visible()
        page.clock.run_for(1400);overlay.locator('.mv88CapsuleCell').first.evaluate('e=>e.click()');page.clock.run_for(int(overlay.get_attribute('data-disclose-at')));expect(role).to_have_count(0);assert count()==2
        close_ssr()
        # Skip before actual confirmed phase: awarded SSR still appears once.
        page.evaluate("Math.random=()=>0");draw(single);expect(overlay).to_be_visible()
        expect(role).to_have_count(0);close_ssr();page.clock.run_for(15000);assert count()==2
        # OS reduced motion: real awarded SSR, no mechanical animation.
        page.emulate_media(reduced_motion="reduce");draw(single);expect(overlay).to_be_visible()
        expect(role).to_have_count(0);overlay.locator(".mv88CapsuleCell").first.evaluate("e=>e.click()");page.clock.run_for(4500);overlay.locator(".mv88Close").evaluate("e=>e.click()")
        expect(overlay.locator(".mv88Card-SSR")).to_have_count(1);close_ssr();assert count()==2
        page.emulate_media(reduced_motion="no-preference")
        # Shared earned and purchased balances each exercise the real server entry.
        local_snapshot=local();funds(550,0);fresh_ssr(single,1,"shared")
        assert wallet()["free"]==500 and wallet()["spent"]==50
        funds(600,0);fresh_ssr(ten,10,"shared")
        assert wallet()["free"]==150 and wallet()["spent"]==500
        funds(0,600);fresh_ssr(single,1,"shared")
        assert wallet()["paid"]==550 and wallet()["spent"]==550
        funds(0,600);fresh_ssr(ten,10,"shared")
        assert wallet()["paid"]==150 and wallet()["spent"]==1000 and local()==local_snapshot
        # Valid fresh LR receipt opens platinum exactly once for one and ten.
        def fresh_lr(btn,n,expected_serial):
            wait_source(btn,"shared");before=count();draw(btn)
            expect(overlay).to_be_visible();expect(alba).to_have_count(0)
            page.clock.run_for(1400)
            cells=overlay.locator(".mv88CapsuleCell")
            expect(cells).to_have_count(n)
            assert cells.locator(".mv88CapsuleOrb").evaluate_all("els=>els.every(e=>e.dataset.capsuleTone==='neutral')")
            assert count()==before
            cells.first.evaluate("e=>e.click()");page.clock.run_for(int(overlay.get_attribute('data-disclose-at')))
            expect(role).to_be_visible();expect(role).to_have_attribute("data-confirm-tier","LR")
            expect(cells.first.locator(".mv88CapsuleOrb")).to_have_attribute("data-capsule-tone","LR")
            assert "251, 216, 247" in cells.first.locator(".mv88ShellTop").evaluate("e=>getComputedStyle(e).backgroundImage")
            assert conf()[-1]=={"rarity":"LR","count":n} and count()==before+1
            page.clock.run_for(2700)
            card=overlay.locator(".mv88IndividualCard")
            expect(card).to_have_attribute("data-card-index","1")
            expect(card).to_have_attribute("data-tier","LR")
            expect(card.locator(".mv88LegendSerial")).to_contain_text(expected_serial)
            for index in range(2,n+1):
                cells.nth(index-1).evaluate("e=>e.click()");page.clock.run_for(4500)
                expect(card).to_have_attribute("data-card-index",str(index))
            overlay.locator(".mv88Close").evaluate("e=>e.click()")
            expect(overlay.locator(".mv88Card")).to_have_count(n)
            expect(overlay.locator(".mv88Card-LR .mv88LegendSerial")).to_contain_text(expected_serial)
            assert overlay.locator(".mv88Card > strong").all_text_contents()==["LR"]+["N"]*(n-1)
            close_ssr();page.clock.run_for(10000);assert count()==before+1
        page.evaluate("qaGacha.rarity='LR'");funds(550,0);fresh_lr(single,1,"001/003")
        funds(0,600);fresh_lr(ten,10,"002/003")
        assert wallet()["spent"]==1500 and local()==local_snapshot
        # Replayed and recovered SSR may show the actual card, not the cinematic/sting.
        page.evaluate("qaGacha.rarity='SSR';qaGacha.replayNext=true");funds(100,0)
        wait_source(single,"shared");before=count();audio_before=event_count("mushiverse:gacha-audio-start")
        draw(single);expect(overlay).to_be_visible();expect(overlay).to_have_attribute("data-presentation-mode","recovered");overlay.locator(".mv88CapsuleCell").first.evaluate("e=>e.click()");page.clock.run_for(4500);overlay.locator(".mv88Close").evaluate("e=>e.click()")
        expect(overlay.locator(".mv88Card-SSR")).to_have_count(1);expect(role).to_have_count(0)
        assert overlay.locator(".mv88Card-SSR").first.evaluate("e=>getComputedStyle(e).animationName")=="none"
        assert count()==before and event_count("mushiverse:gacha-audio-start")==audio_before
        close_ssr()
        # Lost response after settlement: same receipt recovered, no extra debit or role.
        funds(100,0);wait_source(single,"shared");page.evaluate("qaGacha.loseNext=true")
        spent=wallet()["spent"];draw(single)
        retry=page.locator("#mvPaidCoinRetry");expect(retry).to_be_visible(timeout=6000)
        expect(overlay).to_have_count(0);assert wallet()["spent"]==spent+50
        retry.evaluate("e=>e.click()");expect(overlay).to_be_visible(timeout=6000)
        overlay.locator(".mv88CapsuleCell").first.evaluate("e=>e.click()");page.clock.run_for(4500);overlay.locator(".mv88Close").evaluate("e=>e.click()");expect(overlay.locator(".mv88Card-SSR")).to_have_count(1)
        expect(role).to_have_count(0);assert wallet()["spent"]==spent+50 and count()==before
        assert event_count("mushiverse:gacha-audio-start")==audio_before
        requests=page.evaluate("qaGacha.actions.filter(x=>['unified_draw','unified_receipt'].includes(x.action)).slice(-2)")
        assert requests[0]["action"]=="unified_draw" and requests[1]["action"]=="unified_receipt"
        assert requests[0]["draw_id"]==requests[1]["draw_id"] and requests[0]["owner"]==requests[1]["owner"]==A
        close_ssr()
        # Recovered LR-containing ten-draw: exactly ten actual awards, serial retained, no fresh cue.
        page.evaluate("qaGacha.rarity='LR';qaGacha.replayNext=true");funds(500,0)
        wait_source(ten,"shared");spent=wallet()["spent"];new_before=event_count("mushiverse:gacha-new-card")
        draw(ten);expect(overlay).to_have_attribute("data-presentation-mode","recovered");overlay.locator(".mv88CapsuleCell").first.evaluate("e=>e.click()");page.clock.run_for(4500)
        card=overlay.locator(".mv88IndividualCard")
        expect(card).to_have_attribute("data-card-index","1")
        expect(card).to_have_attribute("data-new","false")
        expect(card.locator(".mv88LegendSerial")).to_contain_text("003/003")
        page.clock.run_for(15000);expect(card).to_have_attribute("data-card-index","1")
        overlay.locator(".mv88Close").evaluate("e=>e.click()")
        expect(overlay.locator(".mv88Card")).to_have_count(10)
        expect(overlay.locator(".mv88Card-LR .mv88LegendSerial")).to_contain_text("003/003")
        assert count()==before and event_count("mushiverse:gacha-audio-start")==audio_before and event_count("mushiverse:gacha-new-card")==new_before
        assert wallet()["spent"]==spent+450 and local()==local_snapshot
        close_ssr()
        page.evaluate("qaGacha.rarity='SSR'")
        # Delayed old-owner receipt: account change suppresses the old role and sound.
        funds(100,0);wait_source(single,"shared");page.evaluate("qaGacha.delayNext=true")
        b_before=wallet(B);b_local=local(B);draw(single)
        page.wait_for_function("typeof qaGacha.release==='function'")
        page.evaluate("qaGacha.switchOwner('gacha-role-b');qaGacha.release()")
        page.clock.run_for(15000);expect(role).to_have_count(0);expect(overlay).to_have_count(0)
        assert count()==before and wallet(B)==b_before and local(B)==b_local and local(A)==local_snapshot
        assert event_count("mushiverse:gacha-audio-start")==audio_before
        assert not errors,errors
        browser.close()
print("Real gacha UI: legacy single/ten, earned/purchased SSR, LR single/ten, lower/skip/reduced, replay/recovery/owner-delay, exactly one high-role cue per fresh result; wallet/card integrity passed.")
