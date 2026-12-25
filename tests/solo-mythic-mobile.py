"""Owner-local fixture: actual official 1v1 battle entry, LR-only VFX.
No real users, purchases, inventory, odds, production network or assets changed.
Run after the existing offline web bundle build.
"""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

out=Path('test-artifacts/solo3d');out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for width,height,backend,assist in [(428,926,'webgl',False),(428,926,'webgl',True),(320,568,'software',True)]:
            page=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
            page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body="""window.supabase={createClient(){const user={id:'mythic-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""))
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');window.__stageDraws=0;
const draw=WebGLRenderingContext.prototype.drawArrays,index=WebGLRenderingContext.prototype.drawElements;
WebGLRenderingContext.prototype.drawArrays=function(...args){window.__stageDraws++;return draw.apply(this,args)};
WebGLRenderingContext.prototype.drawElements=function(...args){window.__stageDraws++;return index.apply(this,args)};""")
            if backend=='software':page.add_init_script("""const real=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='webgl')return null;return real.call(this,type,...args)}""")
            page.goto(url,wait_until='domcontentloaded');page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'&&window.user?.id==='mythic-fixture'")
            page.evaluate("""()=>{Math.random=()=>.99;const cards=window.mushiverseGachaCatalogue.slice(0,2).map(([name,rarity])=>({name,rarity}));localStorage.setItem('mushiverse-v77-game:user:mythic-fixture',JSON.stringify({coins:70,cards}));}""")
            if assist:page.evaluate('window.mushiverseHasDuelSeraph=()=>true')
            page.clock.install()
            page.locator('#mvBattleNav').evaluate('e=>e.click()')
            d=page.locator('.mvBattleV1Dialog');expect(d).to_be_visible()
            d.locator('[data-tutorial-skip="true"]').evaluate('e=>e.click()');d.locator('.soloRosterRow').first.evaluate('e=>e.click()')
            if assist:d.locator('.soloAssist input').check()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            d.locator('.rpsPrimary').evaluate('e=>e.click()')
            a=d.locator('.rpsArena');fx=a.locator('.soloMythicFx');expected=1 if assist else 0
            expect(a).to_have_attribute('data-renderer',backend);expect(a.locator('.solo3dCanvas')).to_have_count(1);expect(fx).to_have_count(expected)
            if assist:
                expect(fx).to_have_attribute('data-cue','arrival');expect(fx).to_have_attribute('data-reduced','true')
                expect(fx.locator('svg')).to_have_count(1);expect(fx.locator('.mythicSpark path')).to_have_count(12)
                assert fx.evaluate("e=>e.querySelectorAll('*').length<42")
                assert fx.evaluate("e=>e.getAnimations({subtree:true}).length===0")
                page.screenshot(path=str(out/f'mythic-arrival-{width}-{backend}.png'))
            page.clock.run_for(3000)
            expect(d.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10')
            if assist:
                expect(fx).to_have_attribute('data-cue','aura')
                assert fx.evaluate("e=>e.getAnimations({subtree:true}).length===0")
            else:expect(fx).to_have_count(0)
            before=page.evaluate('window.__stageDraws');page.clock.run_for(1000)
            assert page.evaluate('window.__stageDraws')==before,'reduced-motion waiting should not redraw the 3D scene'
            page.screenshot(path=str(out/f'mythic-idle-{width}-{backend}-{assist}.png'))
            # Two wins + two ties + one loss fill the actual special gauge
            # without reaching KO (no reward path involved).
            for hand in ['scissors','scissors','paper','paper','rock']:
                d.locator(f'[data-hand="{hand}"]').evaluate('e=>e.click()')
                expect(d.locator('.rpsRoundReadout')).to_be_visible()
                expect(fx).to_have_count(expected)
                if assist:expect(fx).to_have_attribute('data-cue','aura')
                page.clock.run_for(550)
            skill=d.locator('.soloHandSide[data-side="player"] .rpsSkill');expect(skill).to_be_enabled()
            skill.evaluate('e=>e.click()');d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
            expect(a).to_have_attribute('data-kind','special')
            expect(fx).to_have_count(expected)
            if assist:
                expect(fx).to_have_attribute('data-cue','blessing')
                expect(fx.locator('text')).to_contain_text('白金の加護')
                assert fx.evaluate("e=>getComputedStyle(e).pointerEvents==='none'")
                assert fx.evaluate("e=>e.getAnimations({subtree:true}).length===0")
                page.screenshot(path=str(out/f'mythic-special-{width}-{backend}.png'))
                if backend=='webgl':
                    page.emulate_media(reduced_motion='no-preference')
                    page.evaluate("document.body.classList.remove('forceReduce','mvGachaEco');document.dispatchEvent(new Event('mushiverse:language-changed'))")
                    expect(fx).to_have_attribute('data-reduced','false')
                    animation=fx.evaluate("e=>e.getAnimations({subtree:true}).map(a=>({ms:a.effect.getTiming().duration,n:a.effect.getTiming().iterations}))")
                    assert 1<=len(animation)<=3 and all(v['n']==1 and 0<v['ms']<=1000 for v in animation),animation
                    page.emulate_media(reduced_motion='reduce')
                    page.evaluate("document.dispatchEvent(new Event('mushiverse:language-changed'))")
            else:
                expect(a).not_to_have_attribute('data-mythic-fx','true')
                page.screenshot(path=str(out/f'normal-special-{width}-{backend}.png'))
            assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:mythic-fixture')).coins===70")
            d.locator('.mvBattleV1Top button').last.evaluate('e=>e.click()');expect(d).not_to_be_visible();page.clock.run_for(50);expect(page.locator('.soloMythicFx')).to_have_count(0)
            print('actual entry',width,backend,'assist',assist,'arrival/idle/real special/close passed',flush=True)
            page.close()
        browser.close()
print('LR-exclusive graphics, normal absence, reduced-motion WebGL/software, no idle GPU draw and unmodified fixture wallet verified.')
