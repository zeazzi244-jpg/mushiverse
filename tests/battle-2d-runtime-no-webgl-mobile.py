"""Actual official 2D battle and the retained read-only owned-card training.
All traffic is local; no production credentials or wallet changes.
"""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

SDK="""window.supabase={createClient(){const user={id:'2d-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""
INIT="""localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');
localStorage.setItem('mushiverse-solo-tutorial-v1:user:2d-fixture','done');localStorage.setItem('mushiverse-screen-ambience','false');
if(window===window.top)window.__battleGlCalls=[];
const context=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(type,...args){
 if(/webgl/i.test(String(type)))window.top.__battleGlCalls.push({type,route:location.pathname});
 return context.call(this,type,...args);
};
"""
out=Path('rarity-artifacts');out.mkdir(exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':428,'height':926},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion='reduce')
        requests=[];errors=[]
        page.on('request',lambda r:requests.append(r.url))
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
        page.add_init_script(INIT)
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("window.user?.id==='2d-fixture'&&typeof window.mushiverseOpenBattlePreview==='function'")
        page.evaluate("""()=>{Math.random=()=>.99;const [a,b]=window.mushiverseGachaCatalogue.filter(c=>c[1]==='SSR');localStorage.setItem('mushiverse-v77-game:user:2d-fixture',JSON.stringify({coins:70,cards:[{name:a[0],rarity:a[1]},{name:b[0],rarity:b[1]},{name:a[0],rarity:a[1]}]}));}""")
        page.locator('#mvBattleNav').tap()
        d=page.locator('.mvBattleV1Dialog');expect(d).to_be_visible()
        d.locator('.soloRosterRow').first.tap()
        page.clock.install()
        page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
        d.locator('.rpsPrimary').evaluate('e=>e.click()');page.clock.run_for(3000)
        expect(d.locator('.rpsArena')).to_have_attribute('data-visual-mode','art')
        expect(d.locator('.rpsCard[data-art=true] img')).to_have_count(2)
        expect(d.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10')
        expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
        page.screenshot(path=str(out/'2d-no-webgl-actual-battle.png'))
        d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
        expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
        page.clock.run_for(2280)
        # Preserve the battle result/coin path and return through actual collection entry.
        d.locator('.mvBattleV1Top button').last.evaluate('e=>e.click()');expect(d).not_to_be_visible()
        page.locator('nav [data-tab="collection"]').evaluate('e=>e.click()')
        # The user removed the duplicate catalogue launcher; retain the same
        # no-WebGL/owner-safe training checks through the owned-card detail.
        expect(page.locator('#mvTrainingOpen')).not_to_be_visible()
        page.locator('#mv90Filter').select_option('owned')
        page.locator('#mv90CardList .mv90Tile').first.evaluate('e=>e.click()')
        expect(page.locator('#mv90Dialog')).to_be_visible()
        training=page.locator('#mv90Dialog .mv90TrainingAction');expect(training).to_be_visible()
        before=page.evaluate("localStorage.getItem('mushiverse-v77-game:user:2d-fixture')")
        training.evaluate('e=>e.click()')
        frame=page.frame_locator('#mvBattleV2Overlay iframe')
        expect(frame.locator('#trainingScreen')).to_be_visible()
        expect(frame.locator('#battleScreen')).not_to_be_visible()
        expect(frame.locator('#selectionScreen')).not_to_be_visible()
        expect(frame.locator('#trainingSelect option')).to_have_count(2)
        expect(frame.locator('#trainingDetails')).to_be_visible()
        expect(frame.locator('#trainingArt img')).to_have_count(1)
        # Exactly one visible return route: the fixed parent overlay button.
        expect(page.locator('#mvBattleV2Overlay > button')).to_have_count(1)
        expect(page.locator('#mvBattleV2Overlay > button')).to_be_visible()
        expect(frame.locator('#closeTraining')).not_to_be_visible()
        expect(frame.locator('#returnCards')).not_to_be_visible()
        assert frame.locator('#trainingLevel').inner_text().startswith('Lv.'),frame.locator('#trainingLevel').inner_text()
        page.screenshot(path=str(out/'2d-no-webgl-actual-training.png'))
        assert frame.locator('canvas.rpsInsectModel').count()==0
        assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:2d-fixture')")==before,'training must not mutate owned cards or coins'
        page.locator('#mvBattleV2Overlay > button').evaluate('e=>e.click()');expect(page.locator('#mvBattleV2Overlay')).to_have_count(0)
        forbidden=[x for x in requests if 'battle-webgl-model.mjs' in x or 'battle-insect-mesh.mjs' in x or 'battle-3d-prototype.html' in x]
        assert not forbidden,forbidden
        assert not page.evaluate('__battleGlCalls'),page.evaluate('__battleGlCalls')
        assert any('battle-insect-species.mjs' in x for x in requests),requests[-10:]
        assert not errors,errors
        print('Official 2D battle and read-only training: no archived 3D requests or WebGL calls; owned balance unchanged.')
        browser.close()
