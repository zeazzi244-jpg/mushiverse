"""Capture actual official 3D dialog for the four card references from owner.
Read-only app bundle; local fixture cards and no production network or coins.
Capture the pilot surface at hardware and recovery sizes; ordinary render remains unchanged.
"""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

out=Path('test-artifacts/solo3d')/environ.get('CUTICLE_CAPTURE','after');out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for i,(player,cpu,backend,width,height) in enumerate([('神威クワガタ','嵐峰角ヴォルネ','webgl',428,926),('神威クワガタ','嵐峰角ヴォルネ','software',320,568),('葉刻カディル','黒皇クワガタ','webgl',428,926)],1):
            page=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=2,is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
            page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body="""window.supabase={createClient(){const user={id:'art-review-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""))
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');")
            if backend=='software':page.add_init_script("""const real=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='webgl')return null;return real.call(this,type,...args)}""")
            page.goto(url,wait_until='domcontentloaded');page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'&&window.user?.id==='art-review-fixture'")
            page.evaluate("""([a,b])=>{const card=name=>({name,rarity:'SSR',stats:[6,6,6],copies:1});window.mushiverseOpenBattlePreview([card(a)],{opponents:[card(b)],locale:()=> 'ja',music:false,stillOwned:()=>true});}""",[player,cpu]);
            d=page.locator('.mvBattleV1Dialog');expect(d).to_be_visible();d.locator('[data-tutorial-skip="true"]').tap();d.locator('.soloRosterRow').first.tap();expect(d.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute('aria-pressed','true')
            page.clock.install();page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc));d.locator('.rpsPrimary').evaluate('e=>e.click()');page.clock.run_for(3000)
            a=d.locator('.rpsArena');expect(a).to_have_attribute('data-renderer',backend);expect(a.locator('.rpsCard img')).to_have_count(0);expect(d.locator('.mvBattleV1Panel')).to_have_count(2)
            expect(d.locator('.mvBattleV1Panels')).to_contain_text(player);expect(d.locator('.mvBattleV1Panels')).to_contain_text(cpu)
            expect(a.locator('.soloMythicFx')).to_have_count(0)
            expect(a.locator('.solo3dCanvas')).to_have_count(1)
            page.screenshot(path=str(out/f'satin-pair-{i}-{backend}.png'))
            a.screenshot(path=str(out/f'satin-arena-{i}-{backend}.png'))
            if i==1:
                # Actual backing-store capture, no image-generation or retouching.
                a.locator('.solo3dCanvas').screenshot(path=str(out/'pilot-close-canvas.png'))
            page.close()
        browser.close()
print('Three actual official 3D captures passed: two pilot render paths and ordinary hardware.')
