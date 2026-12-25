"""Real built app boss-only MP3 decode and audio lifecycle, local authenticated fixture.
No production services or assets are accessed. Emulates touch browser, not iOS.
"""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

A='qa-arcade-a'
B='qa-arcade-b'
SDK = """
(() => {
 const ids=['qa-arcade-a','qa-arcade-b'];
 const users=Object.fromEntries(ids.map(id=>[id,{id,email:id+'@example.invalid',user_metadata:{display_name:id}}]));
 const qa={owner:null,listeners:[],writes:[]};
 const session=()=>qa.owner?{user:users[qa.owner],access_token:'fixture-only-'+qa.owner}:null;
 qa.switchOwner=id=>{qa.owner=id;for(const cb of [...qa.listeners])cb(id?'SIGNED_IN':'SIGNED_OUT',session());};
 window.qaBattle=qa;
 const client={
  auth:{onAuthStateChange(cb){qa.listeners.push(cb);return {data:{subscription:{unsubscribe(){}}}};},
   async getSession(){return {data:{session:session()},error:null};},
   async getUser(){return {data:{user:users[qa.owner]??null},error:null};}},
  functions:{async invoke(service,{body}={}){
   if(service!=='paid-gacha-wallet')return {error:'fixture offline'};
   if(body?.action==='unified_status')return {data:{ok:true,balance:0,paid_balance:0,free_balance:0,draws:[],draws_enabled:true,paid_draws_enabled:false}};
   if(body?.action==='legendary_status')return {data:{ok:true,legendary:{cap:3,issued:0,remaining:3,enabled:true}}};
   qa.writes.push({owner:qa.owner,action:body?.action});throw Error('wallet mutation forbidden in battle QA');
  }},
  async rpc(){return {data:[],error:null}}
 };
 window.supabase={createClient(){return client;}};
})();
"""
INIT = """
localStorage.setItem('mushiverse-language-v1','ja');
localStorage.setItem('mushiverse-screen-ambience','false');
localStorage.setItem('mushiverse-battle-mute','false');
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
 MushiverseCoins:{async openShop(){throw Error('Shop must not open in battle QA')},async closeShop(){},async addListener(){return {remove(){}}}},
 MushiverseHaptics:{async impact(){}},
 MushiverseAuthStorage:{async readSession(){return {state:'missing'}},async storeSession(){},async forgetSession(){}}
}};
"""

AUDIO_SPY = """
(() => {
 const qa={loads:[],decodes:[],started:0,stopped:0,active:new Set(),normal:new Set(),hidden:false};
 window.qaBossAudio=qa;
 const originalFetch=window.fetch.bind(window);
 window.fetch=(url,...args)=>{if(String(url).endsWith('/assets/audio/mushiverse-dread-arena.mp3'))qa.loads.push(String(url));return originalFetch(url,...args);};
 const decode=AudioContext.prototype.decodeAudioData;
 AudioContext.prototype.decodeAudioData=function(...args){const result=decode.apply(this,args);result?.then?.(b=>qa.decodes.push({duration:b.duration,channels:b.numberOfChannels})).catch(()=>{});return result;};
 const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
 AudioBufferSourceNode.prototype.start=function(...args){const result=start.apply(this,args);if(this.loop&&this.buffer?.duration>35&&this.buffer.duration<36){qa.started++;qa.active.add(this);}return result;};
 AudioBufferSourceNode.prototype.stop=function(...args){const result=stop.apply(this,args);if(qa.active.delete(this))qa.stopped++;return result;};
 const timer=window.setInterval.bind(window),clear=window.clearInterval.bind(window);
 window.setInterval=(fn,ms,...args)=>{const id=timer(fn,ms,...args);if(ms===270)qa.normal.add(id);return id;};
 window.clearInterval=id=>{qa.normal.delete(id);return clear(id);};
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>qa.hidden});
 qa.setHidden=value=>{qa.hidden=value;document.dispatchEvent(new Event('visibilitychange'));};
})();
"""

def test_boss(page,url):
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
    page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
    page.add_init_script(INIT+AUDIO_SPY)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("window.qaBattle?.listeners.length>=2&&typeof window.mushiverseOpenBattlePreview==='function'&&window.mushiverseGachaCatalogue?.length>100")
    page.evaluate("""()=>{const [a,r]=window.mushiverseGachaCatalogue.find(c=>c[1]==='SSR');
      for(const id of ['qa-arcade-a','qa-arcade-b']){
       localStorage.setItem('mushiverse-v77-game:user:'+id,JSON.stringify({coins:70,cards:[{name:a,rarity:r}]}));
       localStorage.setItem('mushiverse-solo-tutorial-v1:user:'+id,'done');
      }qaBattle.switchOwner('qa-arcade-a');
    }""")
    page.wait_for_function("window.user?.id==='qa-arcade-a'")
    d=page.locator('.mvBattleV1Dialog')
    def audio_state(active,normal,started=None):
        page.wait_for_function("([a,n,s])=>qaBossAudio.active.size===a&&qaBossAudio.normal.size===n&&(s===null||qaBossAudio.started===s)",arg=[active,normal,started])
    def open_match(boss=False):
        page.locator('#mvBattleNav').tap()
        expect(d).to_be_visible()
        if boss:d.get_by_role('button',name='ボス戦',exact=True).tap()
        d.locator('.soloRosterRow').first.tap()
        d.locator('.rpsPrimary').tap()
        expect(d.locator('.soloIntro')).to_have_text('BOSS READY' if boss else 'READY')
    def close_dialog():
        d.locator('.mvBattleV1Top button').last.tap()
        expect(d).not_to_be_visible()
    open_match();audio_state(0,1,0)
    assert page.evaluate('qaBossAudio.loads.length')==0
    close_dialog();audio_state(0,0,0)
    open_match(True);audio_state(1,0,1)
    assert page.evaluate('qaBossAudio.decodes.some(b=>b.duration>35&&b.duration<36&&b.channels===2)')
    assert page.evaluate('qaBossAudio.loads.length')==1
    d.locator('.rpsAudioToggle').tap();audio_state(0,0,1)
    d.locator('.rpsAudioToggle').tap();audio_state(1,0,2)
    page.evaluate('qaBossAudio.setHidden(true)');audio_state(0,0,2)
    page.evaluate('qaBossAudio.setHidden(false)');audio_state(1,0,3)
    page.evaluate("qaBattle.switchOwner('qa-arcade-b')")
    expect(d).not_to_be_visible();audio_state(0,0,3)
    page.wait_for_function("window.user?.id==='qa-arcade-b'")
    open_match();audio_state(0,1,3)
    assert page.evaluate('qaBossAudio.loads.length')==3
    close_dialog();audio_state(0,0,3)
    # Seed an already-unlocked story boss in the local test fixture only.
    page.evaluate("""()=>{const id='qa-arcade-b',key='mushiverse-v77-game:user:'+id;
      const wallet=JSON.parse(localStorage.getItem(key));wallet.storyProgress={cleared:Array.from({length:9},(_,i)=>'forest-'+String(i+1).padStart(2,'0')),settled:[]};
      localStorage.setItem(key,JSON.stringify(wallet));
      localStorage.setItem('mushiverse-solo-growth-v1:user:'+id,JSON.stringify({xp:100000,wins:0,cards:{}}));
      const deck=window.mushiverseGachaCatalogue.map(([name,rarity])=>({name,rarity}));
      window.mushiverseOpenBattlePreview(wallet.cards,{opponents:deck,storyStageId:'forest-10',locale:()=> 'ja'});
    }""")
    expect(d).to_be_visible()
    expect(d.locator('.soloStoryInfo')).to_contain_text('10/100')
    d.locator('.soloRosterRow').first.tap();d.locator('.rpsPrimary').tap()
    expect(d.locator('.soloIntro')).to_have_text('BOSS READY');audio_state(1,0,4)
    close_dialog();audio_state(0,0,4)
    assert page.evaluate('qaBossAudio.stopped')==4
    assert page.evaluate('qaBossAudio.loads.every(url=>url.startsWith(location.origin+"/"))')
    assert page.evaluate('qaBattle.writes.length')==0
    assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:qa-arcade-a')).coins===70 && JSON.parse(localStorage.getItem('mushiverse-v77-game:user:qa-arcade-b')).coins===70")
    assert not errors,errors
    print('Real Web Audio decoded approved stereo boss MP3; normal→boss→mute→background→owner switch→normal→story boss all pass without music overlap or asset writes.')

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        try:
            page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.set_default_timeout(10000)
            test_boss(page,url)
        finally:browser.close()
