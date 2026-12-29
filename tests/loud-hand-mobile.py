"""Actual three hand buttons in mobile WebKit; native bridge observed by mock.
No real accounts or production services; speaker output requires a real iPhone."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.webkit.launch()
        for hand, muted in [('rock',False),('scissors',False),('paper',False),('rock',True)]:
            page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');
                localStorage.setItem('mushiverse-screen-ambience','false');
                localStorage.setItem('mushiverse-global-bgm-enabled-v1','false');
                localStorage.setItem('mushiverse-global-sfx-enabled-v1','true');
                localStorage.setItem('mushiverse-battle-mute','false');
                localStorage.setItem('mushiverse-solo-tutorial-v1:user:hand-fixture','done');""")
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function' && window.mushiverseGachaCatalogue?.length>100")
            page.evaluate("""muted=>{
                if(muted)localStorage.setItem('mushiverse-global-sfx-enabled-v1','false');
                window.user={id:'hand-fixture'};
                const cards=window.mushiverseGachaCatalogue.filter(c=>c[1]==='SSR').slice(0,3).map(([name,rarity])=>({name,rarity}));
                localStorage.setItem('mushiverse-v77-game:user:hand-fixture',JSON.stringify({coins:70,cards}));
                window.handCues=[];
                window.Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'ios',isPluginAvailable:name=>name==='MushiverseBattleMusic',
                  Plugins:{MushiverseBattleMusic:{play:async()=>({playing:true}),stop:async()=>{},playHand:async p=>{window.handCues.push(p);return {playing:true}},stopHand:async()=>{}}}};
            }""",muted)
            page.locator('#mvBattleNav').tap()
            d=page.locator('.mvBattleV1Dialog')
            expect(d).to_be_visible()
            d.locator('.soloRosterRow').first.tap()
            d.locator('.rpsPrimary').tap()
            key=d.locator(f'.mvBattleV1Hands [data-hand="{hand}"]')
            expect(key).to_be_enabled(timeout=10000)
            key.tap()
            if muted:
                page.wait_for_timeout(300)
                assert page.evaluate('window.handCues.length')==0
            else:
                page.wait_for_function('window.handCues.length===1')
                cue=page.evaluate('window.handCues[0]')
                assert cue['kind']=='rps-'+hand and .9<=cue['volume']<=1,cue
                page.wait_for_timeout(300)
                assert page.evaluate('window.handCues.length')==1
            assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:hand-fixture')).coins") ==70
            page.close()
        browser.close()
print('PASS: actual rock, scissors, paper taps each trigger one loud native bridge cue; global SFX mute suppresses cue; fixture coins unchanged.')
