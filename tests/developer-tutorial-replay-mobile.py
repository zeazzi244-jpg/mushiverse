"""Real app replay via advanced settings, isolated authenticated server mock only."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
fixture_path=Path("tests/fixtures/first-partner-auth.js")
if not fixture_path.exists():fixture_path=Path("tests/fixtures/first-partner-server-auth.js")
fixture=fixture_path.read_text()
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((428,926),(320,568)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.fulfill(body=fixture,content_type="application/javascript") if r.request.url.endswith("/assets/vendor/supabase/supabase.js") else r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('developer','true')")
            page.add_init_script("""(()=>{
              window.qaHandTones=[];window.qaHandPeaks=[];
              const createGain=AudioContext.prototype.createGain;
              AudioContext.prototype.createGain=function(){const node=createGain.call(this),exp=node.gain.exponentialRampToValueAtTime.bind(node.gain);node.qaPeak=0;node.gain.exponentialRampToValueAtTime=(v,t)=>{node.qaPeak=Math.max(node.qaPeak,v);return exp(v,t);};return node;};
              const create=AudioContext.prototype.createOscillator;
              AudioContext.prototype.createOscillator=function(){
                const osc=create.call(this),set=osc.frequency.setValueAtTime.bind(osc.frequency);
                let hz=0;osc.frequency.setValueAtTime=(f,t)=>{hz=f;qaHandTones.push([osc.type,f]);return set(f,t);};
                const connect=osc.connect.bind(osc);osc.connect=(gain,...args)=>{if([430,980,650].includes(hz))qaHandPeaks.push([hz,gain.qaPeak]);return connect(gain,...args);};
                return osc;
              };
            })()""")
            errors=[];page.on("pageerror",lambda e:errors.append(e.stack))
            page.goto(url+"?creator=1",wait_until="domcontentloaded")
            entry=page.locator("#mvDeveloperTutorialReplayOpen")
            pilot=page.locator("#mvDeveloperOnboardingPilotOpen")
            intro=page.locator("#mvDeveloperTutorialReplayDialog")
            battle=page.locator(".mvBattleV1Dialog")
            page.wait_for_function("!!window.qaFirst&&typeof window.mushiverseOpenBattlePreview==='function'&&!!document.querySelector('#mvDeveloperTutorialReplayDialog')")
            assert not entry.is_visible()
            def open_settings():
                page.locator('nav [data-tab="profile"]').tap()
                if not page.locator("#profile").evaluate("e=>e.classList.contains('mv86Expanded')"):
                    page.locator("#mv86AdvancedToggle").tap()
            open_settings()
            page.locator("#authEmail").fill("old@example.test")
            page.locator("#authPassword").fill("fixture-pass-123")
            page.locator("#signIn").tap()
            page.wait_for_function("window.user?.id===qaFirst.OLD")
            # Only this mock auth.getUser network response has the protected role.
            page.evaluate("""() => {
               const get=window.db.auth.getUser.bind(window.db.auth);
               window.qaRole=false;window.qaAuthCalls=0;
               window.db.auth.getUser=async()=>{
                 window.qaAuthCalls++;
                 const res=await get(),u=res.data?.user;
                 return u?{data:{user:{...u,email_confirmed_at:'2026-01-01T00:00:00Z',
                   app_metadata:{mushiverse_developer_tutorial_replay:window.qaRole===true&&u.id===qaFirst.OLD}}},error:null}:res;
               };
               window.user.app_metadata={mushiverse_developer_tutorial_replay:true};
               window.user.user_metadata={mushiverse_developer_tutorial_replay:true};
               document.dispatchEvent(new Event('mushiverse:home-opened'));
            }""")
            page.wait_for_function("qaAuthCalls>0")
            assert not entry.is_visible() and not pilot.is_visible(), "untrusted local flags/email/query must not expose developer tools"
            page.evaluate("qaRole=true;document.dispatchEvent(new Event('mushiverse:home-opened'))")
            if not page.locator("#profile").evaluate("e=>e.classList.contains('mv86Expanded')"):
                page.locator("#mv86AdvancedToggle").tap()
            expect(entry).to_be_visible(timeout=12000)
            assert entry.bounding_box()["height"]>=44
            # Snapshot protected data and baseline server calls before replay.
            page.wait_for_timeout(400)
            assets="""() => Object.fromEntries(Object.keys(localStorage).filter(k=>/mushiverse-(v77-game|solo-growth|solo-tutorial|first-partner|story|referral)/.test(k)).sort().map(k=>[k,localStorage.getItem(k)]))"""
            before=page.evaluate(assets)
            initial_claims=page.evaluate("qaFirst.grants(qaFirst.OLD)")
            before_receipt=page.evaluate("qaFirst.partner(qaFirst.OLD)")
            rpc_before=page.evaluate("qaFirst.actions.length")
            for cycle in range(2):
                page.evaluate("Math.random=()=>0")
                entry.tap()
                expect(intro).to_be_visible(timeout=12000)
                assert intro.locator("[data-preferred-hand]").count()==1
                assert intro.locator("[data-tutorial-stat]").count()==4
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                if cycle==0:page.clock.install()
                page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
                intro.locator("[data-developer-replay-start]").tap()
                expect(battle).to_be_visible(timeout=12000)
                page.clock.run_for(3000)
                expect(battle.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
                expect(battle.locator(".soloFirstPartnerTip")).to_be_visible()
                # Public card traits and actual combat power are always present, never selected hands.
                def identities():
                    return battle.locator(".mvBattleV1Panel").evaluate_all("""panels=>panels.map(p=>{const name=p.querySelector(".mvBattleV1CardName").textContent, ratings=window.mushiverseBattle.ratings(name), move=window.mushiverseSoloMove({name,stats:ratings});return [p.querySelector("[data-battle-preferred-hand]")?.dataset.battlePreferredHand,p.querySelector("[data-battle-power]")?.dataset.battlePower,["rock","scissors","paper"][move.key]];})""")
                identity_before=identities();assert all(hand==expected and power.isdecimal() for hand,power,expected in identity_before),identity_before
                # Verify mistakes, repeated timeout, all hands, special arming and exact victory.
                hp=battle.locator('[data-side=player] .rpsValue').inner_text()
                seen_special=False
                for round in range(4):
                    expect(battle.locator(".mvBattleV1TopStatus")).to_contain_text(str(round+1))
                    assert identities()==identity_before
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
                    page.evaluate("qaHandTones=[];qaHandPeaks=[]")
                    guide.tap(timeout=5000)
                    page.clock.run_for(100)
                    assert page.evaluate("v=>qaHandTones.some(([t,f])=>f===v)",arg=dict(rock=430,scissors=980,paper=650)[target])
                    # At the default 75% setting: ~2.1x the former peak, with the existing .25 cap.
                    assert page.evaluate("v=>qaHandPeaks.some(([hz,peak])=>hz===v&&peak>=.39&&peak<=.40)",arg=dict(rock=430,scissors=980,paper=650)[target]),page.evaluate("qaHandPeaks")
                    expect(battle.locator(".soloCpuHand[data-revealed=true]")).to_have_count(1)
                    page.clock.run_for(2400)
                expect(battle.locator(".rpsResult")).to_be_visible()
                expect(battle.locator(".rpsResult")).to_contain_text("VICTORY")
                assert identities()==identity_before
                expect(battle.locator('[data-side=player] .rpsValue')).to_have_text(hp)
                expect(battle.locator('[data-side=cpu] .rpsValue')).to_contain_text('HP 0 /')
                assert seen_special
                expect(battle.locator(".rpsResult")).to_contain_text("初回記録には変更ありません")
                assert not battle.locator("[data-first-partner-done]").count()
                battle.locator("[data-developer-replay-done]").evaluate("e=>e.click()")
                page.clock.run_for(200)
                page.clock.resume()
                expect(battle).not_to_be_visible(timeout=12000)
                assert not intro.is_visible()
                assert not page.locator("#mvReferralDialog").is_visible()
                assert page.evaluate(assets)==before
                assert page.evaluate("qaFirst.grants(qaFirst.OLD)")==initial_claims
                assert page.evaluate("qaFirst.partner(qaFirst.OLD)")==before_receipt
            # Full owner-only first-run walkthrough: separate real guided battle
            # followed by a UI-only referral simulation, twice (claim and skip).
            for claim_path in (True,False):
                expect(pilot).to_be_visible(timeout=12000)
                pilot.tap()
                expect(intro).to_contain_text("テスト用Nカード1枚")
                assert intro.locator("[data-preferred-hand]").count()==1
                page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
                intro.locator("[data-developer-replay-start]").tap()
                expect(battle).to_be_visible(timeout=12000)
                page.clock.run_for(3000)
                for round in range(4):
                    if round==3:battle.locator(".rpsSkill").evaluate("e=>e.click()")
                    battle.locator('[data-hand][data-guided-target=true]').tap()
                    page.clock.run_for(2500)
                expect(battle.locator(".rpsResult")).to_contain_text("VICTORY")
                done=battle.locator("[data-developer-replay-done]")
                expect(done).to_have_text("招待コードのテストへ")
                done.evaluate("e=>e.click()")
                page.clock.run_for(300)
                page.clock.resume()
                expect(intro).to_contain_text("招待コード（テスト専用）",timeout=12000)
                expect(battle).not_to_be_visible()
                status=intro.locator("[data-developer-pilot-status]")
                expect(status).to_contain_text("0コイン")
                if claim_path:
                    intro.locator("#mvDeveloperPilotCode").fill("INVALID")
                    intro.locator("[data-developer-pilot-claim]").tap()
                    expect(status).to_contain_text("テストコードが違います")
                    intro.get_by_role("button",name="テストコードを入れる").tap()
                    intro.locator("[data-developer-pilot-claim]").tap()
                    expect(status).to_contain_text("自分 +50 / 招待者 +50")
                    intro.locator("[data-developer-pilot-claim]").tap()
                    expect(status).to_contain_text("追加付与は0")
                intro.locator("[data-developer-pilot-finish]").tap()
                expect(intro).not_to_be_visible()
                assert not page.locator("#mvReferralDialog").is_visible()
                assert page.evaluate(assets)==before
                assert page.evaluate("qaFirst.grants(qaFirst.OLD)")==initial_claims
                assert page.evaluate("qaFirst.partner(qaFirst.OLD)")==before_receipt
            assert page.evaluate("(n)=>!qaFirst.actions.slice(n).some(a=>a[1]==='finish_battle'||a[1]==='finish_invite'||a[1]==='claim'||a[1]==='draw'||a[0]==='first_partner_proof_begin_v1'||a[0]==='first_partner_proof_step_v1')",arg=rpc_before)
            assert not errors,errors
            page.evaluate("qaRole=false;document.dispatchEvent(new Event('mushiverse:home-opened'))")
            expect(entry).not_to_be_visible(timeout=12000)
            expect(pilot).not_to_be_visible(timeout=12000)
            page.close()
        browser.close()
print("Two iPhone sizes: untrusted flags denied; server-owner-only setting; two full rewardless real KO replays; protected data and proof unchanged; revocation removes replay.")
