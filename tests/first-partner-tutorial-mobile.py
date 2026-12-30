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
            page.add_init_script(path='tests/fixtures/approved-battle-audio-spy.js')
            page.add_init_script("""(()=>{
              window.qaHandTones=[];
              const create=AudioContext.prototype.createOscillator;
              AudioContext.prototype.createOscillator=function(){
                const osc=create.call(this),set=osc.frequency.setValueAtTime.bind(osc.frequency);
                osc.frequency.setValueAtTime=(f,t)=>{qaHandTones.push([osc.type,f]);return set(f,t);};
                return osc;
              };
            })()""")
            errors=[];page.on("pageerror",lambda e:errors.append(e.stack))
            page.goto(url,wait_until="domcontentloaded")
            welcome=page.locator("#mvFirstPartnerDialog");battle=page.locator(".mvBattleV1Dialog");invite=page.locator("#mvReferralDialog")
            page.wait_for_function("typeof window.mushiverseStartFirstPartnerBattle==='function'&&!!window.qaFirst&&typeof window.mushiverseOfferFirstReferral==='function'")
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
            def signout():
                auth();page.locator("#signOut").tap();page.wait_for_function("window.user===null")
            def local_wallet(owner):
                return page.evaluate("id=>localStorage.getItem('mushiverse-v77-game:user:'+id)",owner)
            def assert_no_device_award(owner):
                raw=local_wallet(owner)
                if raw is not None:
                    import json
                    wallet=json.loads(raw)
                    assert not wallet.get('cards') and 'firstPartnerTutorial' not in wallet
                    assert wallet.get('coins',0)==0
            owner=page.evaluate("qaFirst.NEW");old=page.evaluate("qaFirst.OLD");legacy=page.evaluate("qaFirst.SKIP")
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
            assert_no_device_award(owner)
            page.evaluate("qaFirst.blockPartner=false;window.dispatchEvent(new Event('online'))")
            expect(welcome).to_be_visible(timeout=15000)
            # Actual card-grant intro uses the locally bundled, archived approved IRON VAULT.
            page.wait_for_function("qaApprovedAudio.names().join(',')==='iron'&&qaApprovedAudio.verified('iron')&&qaApprovedAudio.luckyLevel()<.005",timeout=15000)
            assert page.evaluate("qaApprovedAudio.clean()")
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
            assert_no_device_award(owner)
            assert page.evaluate("id=>!localStorage.getItem('mushiverse-first-partner-signup-v1:'+id)",owner)
            first=page.evaluate("qaFirst.partner(qaFirst.NEW)")
            assert first=={"cardId":"mv-classic-001","rarity":"N","stage":"battle"}
            assert page.evaluate("window.mushiverseWithFirstPartner([]).length===1")
            assert page.evaluate("window.mushiverseWithFirstPartner(window.mushiverseWithFirstPartner([])).length===1")
            assert page.evaluate("""()=>{const partner=window.mushiverseWithFirstPartner([])[0];return window.mushiverseWithFirstPartner([{...partner,source:'real-draw'}]).length===2}""")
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
            expect(battle.locator(".soloFirstPartnerTip")).to_contain_text("10秒")
            # Preserve the original real-round interruption/reload regression.
            if width==428:
                battle.locator("[data-hand=rock]").evaluate("e=>e.click()")
                page.clock.run_for(2400)
                assert page.evaluate("qaFirst.partner(qaFirst.NEW)")==first
                assert not battle.locator(".rpsResult").is_visible()
                page.clock.resume()
                page.reload(wait_until="domcontentloaded")
                expect(welcome).to_be_visible(timeout=15000)
                assert page.evaluate("qaFirst.partner(qaFirst.NEW)")==first
                assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
                assert page.evaluate("qaFirst.events.length")==0
                assert_no_device_award(owner)
                page.evaluate("Math.random=()=>0")
                page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
                welcome.locator("[data-first-partner-start]").tap()
                expect(battle).to_be_visible()
                page.clock.run_for(3000)
                expect(battle.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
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
                # Both incorrect hands must accept genuine touch, expose the result and keep the same turn.
                cpu_hp=battle.locator('[data-side=cpu] .rpsValue').inner_text()
                if round==0:
                    wrong=battle.locator('[data-hand=scissors]')
                    page.evaluate("localStorage.setItem('mushiverse-global-sfx-enabled-v1','false');document.dispatchEvent(new Event('mushiverse:global-sound-settings'));qaHandTones=[]")
                    wrong.tap(timeout=5000)
                    expect(battle.locator('[data-guided-attempt]')).to_have_attribute('data-player-hand','scissors')
                    page.clock.run_for(100)
                    assert not page.evaluate("qaHandTones.some(([t,f])=>f===980||f===660)")
                    page.evaluate("localStorage.setItem('mushiverse-global-sfx-enabled-v1','true');document.dispatchEvent(new Event('mushiverse:global-sound-settings'))")
                for value in ['rock','scissors','paper']:
                    expect(battle.locator('[data-hand='+value+']')).to_be_enabled()
                    if value==target:continue
                    control=battle.locator('[data-hand='+value+']')
                    page.evaluate("qaHandTones=[]")
                    control.tap(timeout=5000)
                    feedback=battle.locator('[data-guided-attempt]')
                    expect(feedback).to_have_attribute("data-player-hand",value)
                    expect(feedback).to_have_attribute("data-cpu-hand",dict(rock='scissors',scissors='paper',paper='rock')[target])
                    expect(battle.locator(".soloCpuHand[data-revealed=true]")).to_have_count(1)
                    expect(battle.locator('[data-side=player] .rpsValue')).to_have_text(hp)
                    expect(battle.locator('[data-side=cpu] .rpsValue')).to_have_text(cpu_hp)
                    expect(battle.locator(".mvBattleV1TopStatus")).to_contain_text(str(round+1))
                    expect(guide).to_be_enabled()
                    page.clock.run_for(100)
                    assert page.evaluate("v=>qaHandTones.some(([t,f])=>f===v)",arg=dict(rock=430,scissors=980,paper=650)[value]),(value,page.evaluate("qaHandTones"))
                page.clock.run_for(10000)
                expect(battle.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
                expect(guide).to_be_enabled()
                expect(battle.locator('[data-side=player] .rpsValue')).to_have_text(hp)
                if round==0:
                    page.evaluate("qaFirst.blockPartner=true")
                    guide.tap(timeout=5000)
                    page.clock.run_for(100)
                    expect(battle.locator(".soloFirstPartnerTip")).to_contain_text("通信")
                    expect(battle.locator('[data-side=player] .rpsValue')).to_have_text(hp)
                    assert page.evaluate("qaFirst.proof(qaFirst.NEW).turns")==0
                    page.evaluate("qaFirst.blockPartner=false")
                page.evaluate("qaHandTones=[]")
                guide.tap(timeout=5000)
                page.clock.run_for(100)
                assert page.evaluate("v=>qaHandTones.some(([t,f])=>f===v)",arg=dict(rock=430,scissors=980,paper=650)[target])
                expect(battle.locator(".soloCpuHand[data-revealed=true]")).to_have_count(1)
                page.clock.run_for(2400)
                assert page.evaluate("qaFirst.proof(qaFirst.NEW).turns")==round+1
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
            assert page.evaluate("qaFirst.actions.filter(a=>a[0]==='first_partner_v1'&&a[1]==='finish_battle').length")==2
            assert page.evaluate("localStorage.getItem('mushiverse-solo-tutorial-v1:user:'+qaFirst.NEW)!=='done'")
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
            page.evaluate("window.qaOnboardingHome=[];document.addEventListener('mushiverse:onboarding-home-ready',e=>qaOnboardingHome.push(e.detail.owner));qaFirst.blockInvite=true")
            expect(invite.locator('#mvReferralTitle')).to_have_text('チュートリアル完了！')
            expect(invite.locator('#mvReferralFirstHint')).to_contain_text('招待コードは任意')
            invite.locator("#mvReferralSkip").tap()
            expect(invite.locator("#mvReferralStatus")).to_contain_text("通信できません")
            assert invite.is_visible()
            assert page.evaluate('qaOnboardingHome.length')==0
            page.evaluate("qaFirst.blockInvite=false")
            invite.locator("#mvReferralSkip").tap()
            expect(invite).not_to_be_visible(timeout=15000)
            assert page.evaluate("qaFirst.partner(qaFirst.NEW).stage")== "home"
            assert page.evaluate('qaOnboardingHome.length===1&&qaOnboardingHome[0]===qaFirst.NEW')
            assert page.evaluate("localStorage.getItem('mushiverse-solo-tutorial-v1:user:'+qaFirst.NEW)==='done'")
            assert_no_device_award(owner)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("window.mushiverseFirstPartnerState?.(qaFirst.NEW)?.stage==='home'")
            assert not welcome.is_visible() and not invite.is_visible()
            assert page.evaluate("qaFirst.grants(qaFirst.NEW)")==1
            assert page.evaluate("window.mushiverseWithFirstPartner([]).length")==1
            page.evaluate("id=>localStorage.setItem('mushiverse-v77-game:user:'+id,JSON.stringify({coins:777,cards:[{name:window.mushiverseClassicCards[0].name,rarity:'N'}],history:[],marker:'existing'}))",old)
            old_before=local_wallet(old)
            signout();sign("in","old@example.test")
            page.wait_for_function("id=>window.user?.id===id",arg=old)
            page.wait_for_function("qaFirst.actions.some(a=>a[0]==='first_partner_v1'&&a[2]===qaFirst.OLD)")
            assert not welcome.is_visible() and not invite.is_visible()
            assert page.evaluate("window.mushiverseWithFirstPartner([]).length")==0
            assert page.evaluate("qaFirst.grants(qaFirst.OLD)")==0
            assert local_wallet(old)==old_before
            # Legacy same-device onboarding record was already granted by 17441.
            # Resume it without a new authoritative grant, retaining every asset.
            signout();sign("up","skip@example.test")
            page.wait_for_function("!!JSON.parse(sessionStorage.getItem('qa-first-accounts')||'{}')[qaFirst.SKIP]")
            page.evaluate("""id=>{const card={name:window.mushiverseClassicCards[2].name,rarity:'N'};
             localStorage.setItem('mushiverse-v77-game:user:'+id,JSON.stringify({coins:321,tickets:2,cards:[card,card],history:[],firstPartnerTutorial:{version:1,status:'pending',card},marker:'legacy-kept'}))}""",legacy)
            legacy_before=local_wallet(legacy)
            sign("in","skip@example.test")
            page.wait_for_function("id=>window.user?.id===id",arg=legacy)
            expect(welcome).to_be_visible(timeout=15000)
            assert page.evaluate("window.mushiverseFirstPartnerState(qaFirst.SKIP).source")== 'legacy-device'
            assert page.evaluate("window.mushiverseWithFirstPartner([]).length")==0
            assert local_wallet(legacy)==legacy_before
            assert not page.evaluate("qaFirst.actions.some(a=>a[0]==='first_partner_v1'&&a[2]===qaFirst.SKIP)")
            page.reload(wait_until="domcontentloaded")
            expect(welcome).to_be_visible(timeout=15000)
            assert local_wallet(legacy)==legacy_before
            if width==320:
                welcome.locator("[data-first-partner-start]").tap()
                expect(battle).to_be_visible()
                battle.locator(".soloFirstPartnerTip button").tap()
                expect(battle).not_to_be_visible(timeout=10000)
            else:
                welcome.locator("[data-first-partner-skip]").tap()
                expect(welcome).not_to_be_visible()
            import json
            actual=json.loads(local_wallet(legacy));before=json.loads(legacy_before)
            assert actual["firstPartnerTutorial"]["status"]=="skipped"
            before["firstPartnerTutorial"]["status"]="skipped"
            assert actual==before
            assert page.evaluate("qaFirst.grants(qaFirst.SKIP)")==0
            assert not page.evaluate("qaFirst.actions.some(a=>a[0]==='first_partner_v1'&&a[2]===qaFirst.SKIP)")
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("id=>window.user?.id===id&&window.mushiverseFirstPartnerState?.(id)?.stage==='home'",arg=legacy)
            assert not welcome.is_visible() and not invite.is_visible()
            assert json.loads(local_wallet(legacy))==actual
            assert not errors,errors
            page.close()
        browser.close()
print("Stable app two phone sizes: delayed auth, server starter, reload/interruption, three hands, skill/KO, retry, invite, Home, existing assets and legacy local resume/skip with no new grant.")
