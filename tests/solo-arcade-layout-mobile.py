"""Real official 3D battle layout on three portrait phone viewports.
Only local fixture data; no production, purchase, or audio.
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

out=Path('test-artifacts/solo-arcade')
out.mkdir(parents=True,exist_ok=True)
SDK="""window.supabase={createClient(){const user={id:'arcade-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""
MEASURE="""()=>{
 const d=document.querySelector('.mvBattleV1Dialog'),a=d.querySelector('.rpsArena'),c=a.querySelector('.solo3dCanvas'),r=a.getBoundingClientRect(),b=c.getBoundingClientRect();
 const fit=Math.min(b.width/c.width,b.height/c.height);
 const inspect=e=>{const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,hit=document.elementFromPoint(x,y);return {x:b.x,y:b.y,w:b.width,h:b.height,bottom:b.bottom,hit:!!hit&&(hit===e||e.contains(hit))}};
 const targets=[...d.querySelectorAll('.soloHandSide[data-side="player"] [data-hand]')].map(inspect);
 const hp=[...d.querySelectorAll('.mvBattleV1Panel .rpsHp')].map(inspect);
 const timer=d.querySelector('#mvBattleV1ChoiceTimer');
 const prompt=inspect(d.querySelector('.soloHandPrompt')),charge=[...d.querySelectorAll('.soloSideSkill')].map(e=>Number(e.style.getPropertyValue('--solo-charge-ratio')));
 const info={prompt,charge,width:innerWidth,height:innerHeight,arena:{x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom},fitW:c.width*fit,fitH:c.height*fit,targets,hp,timer:timer?inspect(timer):null,readout:d.querySelector('.rpsRoundReadout')?.parentElement===a,scrollHeight:d.scrollHeight,clientHeight:d.clientHeight,phase:d.querySelector('.mvBattleV1Body').dataset.phase};
 return info;
}"""
def geometry(page,label,expect_timer=True):
    g=page.evaluate(MEASURE)
    print(label,g,flush=True)
    assert len(g['targets'])==3 and len(g['hp'])==2,g
    assert len(g['charge'])==2 and all(0<=x<=1 for x in g['charge']),g
    if g['height']>=721:
        assert g['prompt']['bottom']<min(x['y'] for x in g['targets']),g
    # Real canvas uses nearly all field width; no giant empty ground strip.
    assert g['fitW']/g['arena']['w']>=.985,g
    assert g['fitH']/g['arena']['h']>=.985,g
    for control in g['targets']:
        assert control['w']>=43.9 and control['h']>=43.9 and (control['hit'] or not expect_timer),g
        assert control['y']>=0 and control['bottom']<=g['height']+1,g
    for hp in g['hp']:
        assert hp['w']>60 and hp['h']>=8 and hp['y']>=0 and hp['bottom']<=g['height']+1,g
    if expect_timer:
        assert g['timer'] and g['timer']['h']>=30 and g['timer']['y']>=g['arena']['y'] and g['timer']['bottom']<=g['arena']['bottom'],g
    else:
        assert g['timer'] is None and g['readout'],g
    return g

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for width,height,player,cpu in [(428,926,'神威クワガタ','嵐峰角ヴォルネ'),(390,844,'神威クワガタ','嵐峰角ヴォルネ'),(320,568,'嵐峰角ヴォルネ','神威クワガタ')]:
            label=f'{width}x{height}'
            page=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=2,is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
            page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');""")
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'&&window.user?.id==='arcade-fixture'")
            page.evaluate("""([a,b])=>{Math.random=()=>.99;const card=name=>({name,rarity:'SSR',stats:[6,6,6],copies:1});window.mushiverseOpenBattlePreview([card(a)],{opponents:[card(b)],locale:()=> 'ja',music:false,difficulty:0,stillOwned:()=>true});}""",[player,cpu])
            d=page.locator('.mvBattleV1Dialog');expect(d).to_be_visible()
            d.locator('[data-tutorial-skip="true"]').tap()
            d.locator('.soloRosterRow').first.tap()
            expect(d.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute('aria-pressed','true')
            page.clock.install()
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
            d.locator('.rpsPrimary').evaluate('e=>e.click()')
            page.clock.run_for(3000)
            a=d.locator('.rpsArena');hands=d.locator('[data-hand="scissors"]')
            expect(a).to_have_attribute('data-renderer','webgl')
            expect(d.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10')
            expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
            page.screenshot(path=str(out/f'{label}-idle.png'))
            before=geometry(page,label+' idle')
            hands.evaluate('e=>e.click()')
            expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
            expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(1)
            page.clock.run_for(395)
            page.screenshot(path=str(out/f'{label}-contact.png'))
            after=geometry(page,label+' contact',False)
            # Stable arena size: changing turn phase cannot reflow the forest.
            assert abs(before['arena']['h']-after['arena']['h'])<1 and abs(before['arena']['w']-after['arena']['w'])<1,(before,after)
            page.clock.run_for(465)
            for _ in range(2):
                hands.evaluate('e=>e.click()');page.clock.run_for(860)
            expect(d.locator('.rpsSkill')).to_have_attribute('data-ready','true')
            d.locator('.rpsSkill').evaluate('e=>e.click()');hands.evaluate('e=>e.click()')
            page.clock.run_for(580)
            page.screenshot(path=str(out/f'{label}-special.png'))
            geometry(page,label+' special',False)
            page.clock.run_for(620)
            for _ in range(10):
                if d.locator('.rpsResult').count():break
                hands.evaluate('e=>e.click()')
                page.clock.run_for(860)
            expect(d.locator('.rpsResult')).to_be_visible()
            expect(a).to_have_attribute('data-renderer','webgl')
            page.screenshot(path=str(out/f'{label}-ko.png'))
            page.close()
        browser.close()
print('All three official portrait arcade layouts completed; real iPhone unavailable.')
