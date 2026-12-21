"""Exercise the actual offline battle tab on touch viewports, without any account or production API."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from os import environ
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for lang in ["ja","en","ko","zh-Hans","zh-Hant","es","fr","de"]:
            page=browser.new_page(viewport={"width":320,"height":568},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','"+lang+"')")
            if lang=="ja": page.clock.install()
            page.set_default_timeout(7000)
            page.set_default_navigation_timeout(30000)
            page.goto(origin,wait_until="domcontentloaded")
            if lang=="ja":
                assert page.evaluate("""()=>{
                  const cards=window.mushiverseGachaCatalogue;
                  return new Set(cards.map(([name])=>name)).size===400 && cards.every(([name,tier])=>{
                    const stats=window.mushiverseBattle.ratings(name);
                    const detail=window.mushiverseBattle.scoutingPanel(name,tier,'ja');
                    return detail.querySelector('summary').textContent.includes('強さ（最大能力） '+Math.max(...stats))
                      && stats.every(Number.isFinite);
                  });
                }""")
            page.locator("#mvBattleNav").tap()
            expect(page.locator('#mvDuel .duelChip')).to_have_count(3)
            if lang=="ja": page.locator("#mvDuel .duelGo").tap()
            else: page.locator("#mvBattleV1Preview").tap()
            d=page.locator(".mvBattleV1Dialog")
            expect(d).to_have_attribute('lang',lang)
            if lang!='ja':
                expect(d.locator('.rpsLineup li')).to_have_count(3)
                d.locator('.rpsPrimary').tap()
            expect(d.get_by_role('meter')).to_have_count(2)
            expect(d.locator('.rpsGauge')).to_have_count(2)
            expect(d.locator('.rpsCard img')).to_have_count(2)
            page.wait_for_function("Array.from(document.querySelectorAll('.rpsCard img')).every(i=>i.complete && i.naturalWidth>0)")
            for side in ['player','cpu']:
                expect(d.locator('.mvBattleV1Panel[data-side='+side+'] h3')).to_contain_text('3/3')
                expect(d.locator('.mvBattleV1Panel[data-side='+side+'] .rpsBench [data-state=ready]')).to_have_count(2)
            models=d.locator('canvas.rpsInsectModel')
            expect(models).to_have_count(2)
            assert models.evaluate_all("items=>items.every(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v===255))")
            hands=d.locator('[data-hand]')
            assert hands.count()==3
            assert hands.evaluate_all("""els=>els.every(el=>{const r=el.getBoundingClientRect();
               return r.width>=44&&r.height>=44&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})""")
            assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            if lang=="ja":
                page.evaluate('Math.random=()=>0.99')
                meter=d.locator('[data-side=cpu] [role=meter]')
                start=int(meter.get_attribute('aria-valuenow'))
                d.locator('[data-hand=scissors]').tap()
                end=int(meter.get_attribute('aria-valuenow'))
                expect(d.locator('.rpsCard[data-side=cpu] .rpsRevealedHand')).to_have_attribute('data-hand-shown','paper')
                expect(d.locator('.mvBattleV1Last')).to_contain_text('−'+str(start-end))
                expect(d.locator('.rpsRoundReadout')).to_contain_text('あなた · 勝ち')
                expect(d.locator('.rpsRoundReadout b')).to_contain_text('HP '+str(end)+'/')
                assert d.locator('.rpsRoundReadout, [role=meter], [data-hand]').evaluate_all(
                    "els=>els.every(el=>{const r=el.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight+1})")

                expect(d.locator('.rpsHitSummary strong')).to_have_text('−'+str(start-end))
                d.locator('.rpsLog summary').tap()
                expect(d.locator('.rpsLog li')).to_have_count(1)
                # An entire rematch and its reward summary come from the same transitions as HP.
                for _ in range(90):
                    if d.locator('.rpsResult').count(): break
                    d.locator('[data-hand=scissors]').evaluate('el=>el.click()')
                verdict=d.locator('.rpsResult')
                expect(verdict).to_have_attribute('data-verdict','win')
                expect(verdict).to_contain_text('相手の最後のカードを倒した')
                expect(d.locator('.mvBattleV1Panel[data-side=cpu] .rpsBench i[data-state=out]')).to_have_count(3)
                expect(verdict).to_contain_text('獲得経験値 +0 XP')
                verdict.locator('.rpsPrimary').tap()
                expect(d.locator('.rpsLog')).to_have_count(0)
                expect(d.locator('.rpsBench i[data-state=out]')).to_have_count(0)
                # Timers pause while the app is hidden; one timeout resolves exactly one turn.
                d.locator('[data-hand=paper]').tap()
                page.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
                page.clock.fast_forward(31000)
                page.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
                expect(d.locator('.rpsLog li')).to_have_count(1)
                page.clock.fast_forward(31000)
                expect(d.locator('.rpsLog li')).to_have_count(2)
                expect(d.locator('.mvBattleV1Last')).to_contain_text('自動選択')
                # Switch profiles during a live game. Match, timers and guest XP cannot cross accounts.
                page.evaluate("""() => {
                    window.user={id:'rps-fixture'};
                    const cards=window.mushiverseClassicCards.slice(0,3).map(({name,rarity})=>({name,rarity}));
                    localStorage.setItem('mushiverse-v77-game:user:rps-fixture',JSON.stringify({coins:70,cards}));
                    document.dispatchEvent(new Event('mushiverse:profile-account'));
                }""")
                expect(d).not_to_be_visible()
                page.locator('#mvBattleNav').tap()
                page.locator('#mvBattleV1Preview').tap()
                d.locator('.rpsPrimary').tap()
                page.evaluate('Math.random=()=>0.99')
                d.locator('[data-hand=rock]').tap()
                expect(d.locator('.rpsRoundReadout strong')).to_have_text('CPU · 勝ち')
                expect(d.locator('.rpsCard[data-side=player] .rpsDamage')).to_be_visible()
                d.locator('[data-hand=paper]').tap()
                expect(d.locator('.rpsRoundReadout strong')).to_have_text('あいこ')
                expect(d.locator('.rpsRoundReadout b')).to_have_count(0)
                # Charge by tying; a fully charged special still needs a winning hand.
                for _ in range(10): d.locator('[data-hand=paper]').evaluate('el=>el.click()')
                expect(d.locator('.rpsSkill')).to_be_enabled()
                d.locator('.rpsSkill').tap()
                d.locator('[data-hand=scissors]').tap()
                expect(d.locator('.mvBattleV1Last')).to_contain_text('必殺技')
                expect(d.locator('.rpsSkill')).to_be_disabled()
                for _ in range(90):
                    if d.locator('.rpsResult').count(): break
                    d.locator('[data-hand=scissors]').evaluate('el=>el.click()')
                expect(d.locator('.rpsResult')).to_have_attribute('data-verdict','win')
                xp_key='mv-duel-v2:user:rps-fixture:practice-xp-v1'
                awarded=page.evaluate("key=>JSON.parse(localStorage.getItem(key))",xp_key)
                assert len(awarded)==1 and all(n>0 for n in awarded.values()),awarded
                expect(d.locator('.rpsResult')).to_contain_text('+'+str(sum(awarded.values()))+' XP')
                d.locator('.rpsResult .rpsPrimary').tap()
                d.locator('.mvBattleV1Top button').tap()
                assert page.evaluate("key=>JSON.parse(localStorage.getItem(key))",xp_key)==awarded
                assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:rps-fixture')).coins")==70
                assert page.evaluate("localStorage.getItem('mv-duel-v2:guest:practice-xp-v1')") is None
            if lang=="en":
                # Motion-on impact shows the actual attacker and damage before any reserve replaces the card.
                page.emulate_media(reduced_motion="no-preference")
                page.evaluate('Math.random=()=>0.99')
                hit=d.locator('[data-hand=scissors]').evaluate("""el=>{
                    el.click();const stage=document.querySelector('.rpsArena');
                    return [stage.dataset.target,stage.querySelector('[data-side=cpu] .rpsDamage')?.textContent,
                            document.querySelector('[data-hand=scissors]').disabled];
                }""")
                assert hit[0]=='cpu' and int(hit[1][1:])>0 and hit[2],hit
            page.close()
        browser.close()
print('Three-card RPS, two reserves per side, HP, actual art, controls and eight locales passed at 320px; knockouts, rematch, pause and timeout passed.')
