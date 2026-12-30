"""Actual navigator preview and confirmed-capsule voice timing. Isolated fixture only."""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='no-preference')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-global-sfx-enabled-v1','true');localStorage.setItem('mushiverse-global-bgm-enabled-v1','false');")
        page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("window.mushiverseKuromuVoice&&document.querySelector('#mvKuromuGuide[data-bound=true]')&&typeof mushiversePresentSettledGacha==='function'")
        page.evaluate("""()=>{qaGacha.setup();window.voiceQa=[];window.Capacitor.Plugins.MushiverseKuromuVoice={play:async p=>{voiceQa.push({action:'play',...p});return{playing:true,duration:2}},stop:async p=>{voiceQa.push({action:'stop',...p});return{}}};}""")
        plays=lambda:page.evaluate("voiceQa.filter(e=>e.action==='play').map(e=>e.cue)")
        page.locator('nav [data-tab=profile]').tap();page.locator('#mvKuromuGuide summary').tap()
        toggle=page.locator('#mvKuromuVoiceToggle');preview=page.locator('#mvKuromuVoicePreview')
        expect(toggle).to_have_attribute('aria-pressed','true')
        preview.tap();assert plays()==['battle_start']
        toggle.tap();expect(toggle).to_have_attribute('aria-pressed','false');expect(preview).to_be_disabled()
        assert page.evaluate("voiceQa.some(e=>e.action==='stop')")
        toggle.tap();expect(preview).to_be_enabled()
        page.locator('#mvKuromuGuide [data-kuromu-go=gacha]').tap()
        page.clock.install();page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
        page.evaluate("""()=>{const cards=Array.from({length:10},(_,i)=>({name:i===1?'アルバセラフ':mushiverseClassicCards[0].name,rarity:i===0?'SSR':i===1?'LR':'N',isNew:i===1}));if(!mushiversePresentSettledGacha(cards))throw Error('presentation refused')}""")
        assert plays()==['battle_start','gacha']
        o=page.locator('#mv88Reveal');cells=o.locator('.mv88CapsuleCell')
        page.clock.run_for(2500);expect(cells.first).to_be_enabled()
        cells.first.tap();duration=int(o.get_attribute('data-opening-duration'))
        page.clock.run_for(duration-1);assert plays()==['battle_start','gacha']
        page.clock.run_for(1);assert plays()==['battle_start','gacha','ssr']
        expect(cells.nth(1)).to_be_enabled()
        cells.nth(1).tap();duration=int(o.get_attribute('data-opening-duration'))
        page.clock.run_for(duration-1);assert plays()==['battle_start','gacha','ssr']
        page.clock.run_for(1);assert plays()==['battle_start','gacha','ssr','lr']
        o.locator('.mv88Close').tap()
        assert plays()==['battle_start','gacha','ssr','lr']
        page.evaluate("window.mushiverseKuromuVoice.setEnabled(false)")
        assert page.evaluate("voiceQa.some(e=>e.action==='stop')")
        print('KUROMU_VOICE_ACTUAL_HOME_AND_CONFIRMED_GACHA_PASS')
        browser.close()
