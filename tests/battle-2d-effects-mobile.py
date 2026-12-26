"""Offline actual 2D battle drawing/animation QA, no services or purchase."""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

OUT=Path('rarity-artifacts');OUT.mkdir(exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');
              localStorage.setItem('mushiverse-screen-ambience','false');
              localStorage.setItem('mushiverse-battle-mute','true');
              localStorage.setItem('mushiverse-solo-tutorial-v1:user:art-motion-fixture','done');""")
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function' && window.mushiverseGachaCatalogue?.length>100")
            page.evaluate("""()=>{window.user={id:'art-motion-fixture'};
              const [name,rarity]=window.mushiverseGachaCatalogue.find(c=>c[1]==='SSR');
              localStorage.setItem('mushiverse-v77-game:user:art-motion-fixture',JSON.stringify({coins:70,cards:[{name,rarity}]}));
              Math.random=()=>.99;
            }""")
            page.clock.install()
            page.locator('#mvBattleNav').tap()
            d=page.locator('.mvBattleV1Dialog')
            d.locator('.soloRosterRow[data-rarity=SSR]').first.tap()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            d.locator('.rpsPrimary').evaluate('e=>e.click()')
            page.clock.run_for(3000)
            arena=d.locator('.rpsArena');body=d.locator('.mvBattleV1Body')
            expect(body).to_have_attribute('data-phase','play')
            expect(d.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10')
            expect(d.locator('.rpsCard[data-art=true]')).to_have_count(2)
            expect(d.locator('canvas.rpsInsectModel')).to_have_count(0)
            art=d.locator('.rpsCard[data-side=player] .mvSharedCardArt')
            assert art.evaluate("e=>getComputedStyle(e).animationName")=='soloArtBreath'
            assert art.evaluate("e=>getComputedStyle(e).animationIterationCount")=='3'
            samples=art.evaluate("""e=>{const a=e.getAnimations().find(x=>x.animationName==='soloArtBreath');
              a.pause();a.currentTime=0;const start=getComputedStyle(e).transform;
              a.currentTime=1600;const middle=getComputedStyle(e).transform;
              a.play();return [start,middle];}""")
            assert samples[0]!=samples[1],samples
            assert d.locator('.rpsCard[data-side=player]').evaluate("e=>getComputedStyle(e).animationName")=='none'
            for mode in ['forceReduce','mvGachaEco']:
                page.evaluate('x=>document.body.classList.add(x)',mode)
                assert art.evaluate("e=>getComputedStyle(e).animationName")=='none'
                page.evaluate('x=>document.body.classList.remove(x)',mode)
            page.emulate_media(reduced_motion='reduce')
            assert art.evaluate("e=>getComputedStyle(e).animationName")=='none'
            page.emulate_media(reduced_motion='no-preference')
            if width==428:page.screenshot(path=str(OUT/'2D-idle.png'),animations='allow')
            specials=0
            for turn in range(40):
                if d.locator('.rpsSkill').is_enabled():
                    d.locator('.rpsSkill').evaluate('e=>e.click()');special=True;specials+=1
                else:special=False
                d.locator('[data-hand=scissors]').evaluate('e=>e.click()')
                expect(body).to_have_attribute('data-phase','impact')
                expect(arena).to_have_attribute('data-impact-stage','reveal')
                expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
                assert art.evaluate("e=>getComputedStyle(e).animationName")=='none'
                for _ in range(40):
                    if arena.get_attribute('data-impact-stage')=='lunge':break
                    page.clock.run_for(30)
                expect(arena).to_have_attribute('data-impact-stage','lunge')
                if special:
                    banner=d.locator('.rpsSpecialBanner')
                    expect(banner).to_be_visible()
                    # Fully contained both with animation and with static preference.
                    def contained():
                        a=arena.bounding_box();b=banner.bounding_box()
                        assert b['x']>=a['x']-1 and b['x']+b['width']<=a['x']+a['width']+1,(a,b)
                        assert b['y']>=a['y']-1 and b['y']+b['height']<=a['y']+a['height']+1,(a,b)
                    contained()
                    page.emulate_media(reduced_motion='reduce');contained()
                    assert banner.evaluate("e=>getComputedStyle(e).animationName")=='none'
                    page.emulate_media(reduced_motion='no-preference')
                    if width==428 and specials==1:page.screenshot(path=str(OUT/'2D-special.png'),animations='disabled')
                for _ in range(40):
                    if arena.get_attribute('data-impact-stage')=='contact':break
                    page.clock.run_for(30)
                expect(arena).to_have_attribute('data-impact-stage','contact')
                expect(d.locator('.rpsDamage')).to_have_count(1)
                damage=d.locator('.rpsDamage')
                assert float(damage.evaluate("e=>parseFloat(getComputedStyle(e).fontSize)"))>=21
                ring=d.locator('.rpsImpact')
                assert ring.evaluate("e=>getComputedStyle(e).animationName")=='soloContactRing'
                page.emulate_media(reduced_motion='reduce')
                assert ring.evaluate("e=>getComputedStyle(e).animationName")=='none'
                assert float(ring.evaluate("e=>getComputedStyle(e).opacity"))>.5
                if width==428 and turn==0:page.screenshot(path=str(OUT/'2D-contact.png'),animations='disabled')
                page.emulate_media(reduced_motion='no-preference')
                # Damage stays static outside the moving card even after hit motion finishes.
                value=damage.inner_text()
                assert damage.evaluate("e=>e.parentElement.classList.contains('rpsArena')")
                page.clock.run_for(1500)
                expect(arena).to_have_attribute('data-impact-stage','contact')
                expect(damage).to_have_text(value)
                expect(damage).to_be_visible()
                assert float(damage.evaluate("e=>getComputedStyle(e).opacity"))==1
                assert damage.evaluate("e=>getComputedStyle(e).animationName")=='none'
                expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
                for _ in range(65):
                    if body.get_attribute('data-phase')!='impact':break
                    page.clock.run_for(40)
                if body.get_attribute('data-phase')=='result':
                    expect(d.locator('.rpsCard.soloDefeated')).to_have_count(1)
                    assert d.locator('.rpsCard.soloDefeated').evaluate("e=>getComputedStyle(e,'::before').content")=='"KO"'
                    expect(d.locator('.mvBattleV1Panel[data-side=cpu] .rpsHp')).to_have_attribute('aria-valuenow','0')
                    if width==428:page.screenshot(path=str(OUT/'2D-KO.png'),animations='disabled')
                    break
                expect(body).to_have_attribute('data-phase','play')
            else: raise AssertionError('No KO reached')
            assert specials>=1
            page.close()
            print(f'{width}x{height}: actual idle motion, no-motion/eco, centered special cut-in, contact damage and static ring, HP0 KO passed.')
        browser.close()
