"""Capture actual official 3D dialog for the four card references from owner.
Read-only app bundle; local fixture cards and no production network or coins.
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

out=Path('test-artifacts/solo3d');out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for i,(player,cpu) in enumerate([('神威クワガタ','嵐峰角ヴォルネ'),('葉刻カディル','黒皇クワガタ')],1):
            page=browser.new_page(viewport={'width':428,'height':926},device_scale_factor=2,is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
            page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body="""window.supabase={createClient(){const user={id:'art-review-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""))
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');")
            page.goto(url,wait_until='domcontentloaded');page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'&&window.user?.id==='art-review-fixture'")
            page.evaluate("""([a,b])=>{const card=name=>({name,rarity:'SSR',stats:[6,6,6],copies:1});window.mushiverseOpenBattlePreview([card(a)],{opponents:[card(b)],locale:()=> 'ja',music:false,stillOwned:()=>true});}""",[player,cpu]);
            d=page.locator('.mvBattleV1Dialog');expect(d).to_be_visible();d.locator('[data-tutorial-skip="true"]').tap();d.locator('.soloRosterRow').first.tap();expect(d.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute('aria-pressed','true')
            page.clock.install();page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc));d.locator('.rpsPrimary').evaluate('e=>e.click()');page.clock.run_for(3000)
            a=d.locator('.rpsArena');expect(a).to_have_attribute('data-renderer','webgl');expect(a.locator('.rpsCard img')).to_have_count(0);expect(d.locator('.mvBattleV1Panel')).to_have_count(2)
            expect(d.locator('.mvBattleV1Panels')).to_contain_text(player);expect(d.locator('.mvBattleV1Panels')).to_contain_text(cpu)
            page.screenshot(path=str(out/f'art-review-pair-{i}.png'))
            a.screenshot(path=str(out/f'art-review-arena-{i}.png'))
            if i==1:
                # Literal crops of the official WebGL canvas/arena; not a
                # mockup, replay or art-card image. Both keep original pixels.
                box=a.bounding_box()
                for label,x in [('kamui',0.00),('volne',0.46)]:
                    page.screenshot(path=str(out/f'anatomy-{label}-closeup.png'),clip={'x':box['x']+box['width']*x,'y':box['y']+box['height']*.22,'width':box['width']*.54,'height':box['height']*.49})
            page.close()
        browser.close()
print('Two actual official 3D screen captures for the four art-referenced insects passed.')
