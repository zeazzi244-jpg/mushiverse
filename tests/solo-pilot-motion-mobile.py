"""Actual official 3D battle with normal-motion pilot screenshots.
Isolated browser fixtures only; no backend network, user accounts or audio.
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

out=Path('test-artifacts/pilot-motion')
out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for label,player,cpu in [('kamui','神威クワガタ','嵐峰角ヴォルネ'),('volne','嵐峰角ヴォルネ','神威クワガタ')]:
            page=browser.new_page(viewport={'width':428,'height':926},device_scale_factor=2,is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
            page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body="""window.supabase={createClient(){const user={id:'motion-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""))
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');
localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');
const origins=new WeakSet();window.__pilotOrigins=[];const gl=WebGLRenderingContext.prototype,getLocation=gl.getUniformLocation,setOrigin=gl.uniform3f;
gl.getUniformLocation=function(program,name){const result=getLocation.call(this,program,name);if(result&&name==='uOrigin')origins.add(result);return result;};
gl.uniform3f=function(loc,x,y,z){if(origins.has(loc)&&this.canvas.classList.contains('solo3dCanvas')){window.__pilotOrigins.push([x,y,z]);if(window.__pilotOrigins.length>80)window.__pilotOrigins.shift();}return setOrigin.call(this,loc,x,y,z);};""")
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'&&window.user?.id==='motion-fixture'")
            page.evaluate("""([a,b])=>{Math.random=()=>.99;const card=name=>({name,rarity:'SSR',stats:[6,6,6],copies:1});window.mushiverseOpenBattlePreview([card(a)],{opponents:[card(b)],locale:()=> 'ja',music:false,difficulty:0,stillOwned:()=>true});}""",[player,cpu])
            d=page.locator('.mvBattleV1Dialog')
            expect(d).to_be_visible()
            d.locator('[data-tutorial-skip="true"]').tap()
            d.locator('.soloRosterRow').first.tap()
            expect(d.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute('aria-pressed','true')
            page.clock.install()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            d.locator('.rpsPrimary').evaluate('e=>e.click()')
            page.clock.run_for(3000)
            a=d.locator('.rpsArena');hands=d.locator('[data-hand="scissors"]')
            expect(a).to_have_attribute('data-renderer','webgl')
            assert a.locator('.solo3dCanvas').evaluate("c=>c.width===640&&c.height===528"),"bounded fixed-resolution stage"
            assert a.evaluate("e=>getComputedStyle(e).backgroundImage.includes('forest-clearing-detail.webp')"),"new terrain is active"
            assert page.evaluate("""()=>{const els=Array.from(document.querySelectorAll('.mvBattleV1Panel .rpsHp,.soloHandSide[data-side="player"] [data-hand]'));return els.length===5&&els.every(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.width>35&&r.height>8})}"""),"both HP bars and three hand buttons visible in the mobile viewport"

            expect(a.locator('.rpsCard img')).to_have_count(0)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
            expect(d.locator('.mvBattleV1Panels')).to_contain_text(player)
            expect(d.locator('.mvBattleV1Panels')).to_contain_text(cpu)
            # A real stage origin is submitted to WebGL per fighter; the final
            # two calls in a frame draw the two meshes, after their shadows.
            idle=page.evaluate('__pilotOrigins.slice(-2)')
            assert len(idle)==2 and idle[0][0]<0<idle[1][0],idle
            page.screenshot(path=str(out/f'{label}-idle.png'))
            hands.evaluate('e=>e.click()')
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_have_count(0)
            expect(d.locator(".rpsRoundReadout")).to_be_visible()
            expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(1)
            expect(a).to_have_attribute('data-pilot-motion',label)
            expect(a.locator('.soloPilotDust')).to_have_count(2)
            assert a.locator('.soloPilotDust').evaluate_all("els=>els.every(x=>x.getAttribute('aria-hidden')==='true'&&Number.isFinite(parseFloat(x.style.left))&&Number.isFinite(parseFloat(x.style.top)))")
            page.clock.run_for(165)
            page.screenshot(path=str(out/f'{label}-windup.png'))
            page.clock.run_for(275)
            origins=page.evaluate('__pilotOrigins.slice(-2)')
            assert origins[0][0]>idle[0][0]+.25,(label,idle,origins)
            assert origins[1][2]>idle[1][2]+.025,(label,idle,origins)
            page.screenshot(path=str(out/f'{label}-contact.png'))
            page.clock.run_for(280)
            page.screenshot(path=str(out/f'{label}-landing.png'))
            page.clock.run_for(140)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            expect(a.locator('.soloPilotDust')).to_have_count(0)
            # Gauge reaches 100 after three manual wins. The fourth hand uses
            # the existing special rule: visible motion and outcome, no new damage logic.
            for _ in range(2):
                hands.evaluate('e=>e.click()');page.clock.run_for(860)
            expect(d.locator('.rpsSkill')).to_have_attribute('data-ready','true')
            d.locator('.rpsSkill').evaluate('e=>e.click()');hands.evaluate('e=>e.click()')
            expect(d.locator('.rpsSpecialBanner')).to_be_visible()
            expect(a).to_have_attribute('data-pilot-motion',label)
            page.clock.run_for(620)
            page.screenshot(path=str(out/f'{label}-special.png'))
            page.clock.run_for(580)
            for _ in range(12):
                if d.locator('.rpsResult').count():break
                hands.evaluate('e=>e.click()')
                if a.get_attribute('data-knockout')=='true':
                    page.clock.run_for(720)
                    page.screenshot(path=str(out/f'{label}-ko-impact.png'))
                    page.clock.run_for(140)
                else:page.clock.run_for(860)
            expect(d.locator('.rpsResult')).to_be_visible()
            expect(a).to_have_attribute('data-renderer','webgl')
            expect(a.locator('.soloPilotDust')).to_have_count(0)
            page.screenshot(path=str(out/f'{label}-ko-final.png'))
            d.locator('.mvBattleV1Top button').last.evaluate('e=>e.click()')
            expect(d).not_to_be_visible()
            page.close()
            print('Actual pilot motion:',label,'contact translation',round(origins[0][0]-idle[0][0],3),'defender origin lift',round(origins[1][2]-idle[1][2],3),'KO complete')
        browser.close()
print('Both official 3D pilot motion routes and screenshot sequences passed.')
