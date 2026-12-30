"""Actual offline 2D entry: voice bridge calls, approved normal/BOSS KO WAV media playback.
Chromium touch viewport, not iPhone hardware. No production traffic.
"""
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from threading import Thread
from time import sleep
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

SDK="""window.supabase={createClient(){const user={id:'ko-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""
INIT="""localStorage.setItem('mushiverse-language-v1','ja');
localStorage.setItem('mushiverse-battle-mute','false');
localStorage.setItem('mushiverse-screen-ambience','false');
localStorage.setItem('mushiverse-solo-tutorial-v1:user:ko-fixture','done');
window.__koMedia=[];window.__kuromuMedia=[];
const play=HTMLMediaElement.prototype.play,pause=HTMLMediaElement.prototype.pause;
HTMLMediaElement.prototype.play=function(...args){
 if(this.src.includes('/assets/audio/kuromu/')){const item={src:this.src,element:this,resolved:false,error:null};window.__kuromuMedia.push(item);const p=play.apply(this,args);p?.then(()=>item.resolved=true).catch(e=>item.error=e.name);return p;}
 if(!this.src.includes('_ko_narrator_high_rise_v2.wav'))return play.apply(this,args);
 const item={src:this.src,element:this,plays:1,pauses:0,resolved:false,error:null};window.__koMedia.push(item);
 const result=play.apply(this,args);result?.then(()=>item.resolved=true).catch(e=>item.error=e.name);return result;
};
HTMLMediaElement.prototype.pause=function(...args){
 const item=window.__koMedia.find(x=>x.element===this);if(item)item.pauses++;
 return pause.apply(this,args);
};
window.__koState=()=>__koMedia.map(x=>({src:x.src,plays:x.plays,pauses:x.pauses,resolved:x.resolved,error:x.error,duration:Number.isFinite(x.element.duration)?x.element.duration:null,paused:x.element.paused}));
"""

def wait_for_voice(page,count):
    # Media uses the actual browser decoder, not the virtual combat clock.
    for _ in range(50):
        state=page.evaluate('__koState()')
        if len(state)==count and state[-1]['resolved'] and state[-1]['duration']:
            return state[-1]
        sleep(.1)
    raise AssertionError(state)

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
        page.add_init_script(INIT)
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("window.user?.id==='ko-fixture'&&typeof window.mushiverseOpenBattlePreview==='function'")
        page.evaluate("""()=>{const c=window.Capacitor||{};window.Capacitor={...c,isNativePlatform:()=>true,getPlatform:()=>'ios',isPluginAvailable:n=>n==='MushiverseKuromuVoice',Plugins:{...(c.Plugins||{}),MushiverseKuromuVoice:{play:async p=>{window.__kuromuMedia.push({src:'/assets/audio/kuromu/kuromu-'+p.cue+'.mp3',scope:p.scope,volume:p.volume,resolved:true});return {playing:true,duration:2}},stop:async()=>({})}}};}""")
        page.evaluate("""()=>{Math.random=()=>.99;const [name,rarity]=window.mushiverseGachaCatalogue.find(c=>c[1]==='SSR');localStorage.setItem('mushiverse-v77-game:user:ko-fixture',JSON.stringify({coins:70,cards:[{name,rarity}]}));}""")
        page.locator('#mvBattleNav').tap()
        d=page.locator('.mvBattleV1Dialog');expect(d).to_be_visible()
        page.clock.install()
        page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
        def match(boss=False,muted=False):
            count_before=page.evaluate('__kuromuMedia.length')
            if boss:d.get_by_role('button',name='ボス戦',exact=True).evaluate('e=>e.click()')
            d.locator('.soloRosterRow').first.evaluate('e=>e.click()')
            d.locator('.rpsPrimary').evaluate('e=>e.click()')
            page.clock.run_for(3000)
            assert page.evaluate('__kuromuMedia.slice('+str(count_before)+').some(e=>e.src.endsWith("kuromu-battle_start.mp3"))'), 'start voice missing'
            assert page.evaluate('__kuromuMedia.slice('+str(count_before)+').some(e=>e.scope==="battle"&&e.volume>0.75)'), 'native battle scope/volume missing'
            expect(d.locator('.rpsArena')).to_have_attribute('data-visual-mode','art')
            expect(d.locator('.rpsCard[data-art=true]')).to_have_count(2)
            expect(d.locator('canvas.rpsInsectModel')).to_have_count(0)
            expect(d.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10')
            prev=len(page.evaluate('__koState()'))
            if muted:d.locator('.rpsAudioToggle').evaluate('e=>e.click()')
            muted_voice_count=page.evaluate('__kuromuMedia.length')
            for _ in range(40):
                if d.locator('.rpsResult').count():break
                d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
                expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
                assert len(page.evaluate('__koState()'))==prev,'narration started before contact'
                page.clock.run_for(280)
                if d.locator('.rpsDamage').count():
                    expect(d.locator('.rpsDamage')).to_be_visible()
                    page.clock.run_for(1500)
                    expect(d.locator('.rpsDamage')).to_be_visible()
                    assert not d.locator('.rpsResult').count(), 'KO damage was skipped'
                    page.clock.run_for(500)
                else:page.clock.run_for(270)
                if not d.locator('.rpsResult').count():assert len(page.evaluate('__koState()'))==prev,'ordinary hit narrated'
            expect(d.locator('.rpsResult')).to_be_visible()
            if muted:
                assert len(page.evaluate('__koState()'))==prev,'muted battle narrated'
                assert page.evaluate('__kuromuMedia.length')==muted_voice_count,'muted battle spoke'
                return
            state=wait_for_voice(page,prev+1)
            assert state['plays']==1 and not state['error'],state
            expected=('mushiverse_boss_ko_narrator_high_rise_v2.wav' if boss else 'mushiverse_ko_narrator_high_rise_v2.wav')
            assert state['src'].endswith(expected),state
            print(('BOSS' if boss else 'Normal')+' approved WAV: decoded '+str(state['duration'])+' s; one play',flush=True)
            sleep(state['duration']+.35)
            page.clock.run_for(2500)
            if '勝利' in d.locator('.rpsResult').inner_text():
                assert page.evaluate('__kuromuMedia.slice('+str(count_before)+').some(e=>e.src.endsWith("kuromu-victory.mp3"))'), 'victory voice missing'
            print('KUROMU_CPU_START_AND_KO_PRESERVED',flush=True)
        match()
        d.locator('.rpsAudioToggle').evaluate('e=>e.click()')
        assert page.evaluate('__koState()[0].paused')
        d.locator('.rpsAudioToggle').evaluate('e=>e.click()')
        assert len(page.evaluate('__koState()'))==1
        d.locator('.mvBattleV1Top button').last.evaluate('e=>e.click()');expect(d).not_to_be_visible()
        page.locator('#mvBattleNav').evaluate('e=>e.click()');expect(d).to_be_visible()
        match(boss=True)
        d.locator('.mvBattleV1Top button').last.evaluate('e=>e.click()');expect(d).not_to_be_visible()
        assert page.evaluate('__koState()[1].paused')
        page.locator('#mvBattleNav').evaluate('e=>e.click()');expect(d).to_be_visible()
        match(muted=True)
        browser.close()
print('Actual 2D normal/BOSS KO narration, mute, close and silent match passed.')
