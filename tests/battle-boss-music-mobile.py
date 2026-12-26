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
localStorage.setItem('mushiverse-battle-volume','0.75');
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
 MushiverseCoins:{async openShop(){throw Error('Shop must not open in battle QA')},async closeShop(){},async addListener(){return {remove(){}}}},
 MushiverseHaptics:{async impact(){}},
 MushiverseAuthStorage:{async readSession(){return {state:'missing'}},async storeSession(){},async forgetSession(){}}
}};
"""

def test_boss(page,url):
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
    page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
    page.add_init_script(INIT)
    page.add_init_script(path='tests/fixtures/approved-battle-audio-spy.js')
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
        names=['boss'] if active else ['normal'] if normal else []
        page.wait_for_function("([names,s])=>JSON.stringify(qaApprovedAudio.names())===JSON.stringify(names)&&(s===null||qaApprovedAudio.count('boss')===s)",arg=[names,started])
        if names:page.wait_for_function('name=>qaApprovedAudio.verified(name)&&qaApprovedAudio.level(name)>0',arg=names[0])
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
    assert page.evaluate("qaApprovedAudio.count('boss',qaApprovedAudio.loads)")==0
    close_dialog();audio_state(0,0,0)
    page.evaluate('Math.random=()=>.99')
    open_match(True);audio_state(1,0,1)
    page.wait_for_function("Math.abs(qaApprovedAudio.level('boss')-.24)<.03")
    assert page.evaluate("qaApprovedAudio.decodes.some(b=>b.name==='boss'&&b.expected&&b.channels===2)")
    assert page.evaluate("qaApprovedAudio.count('boss',qaApprovedAudio.loads)")==1
    d.locator('.rpsAudioToggle').tap();audio_state(0,0,1)
    d.locator('.rpsAudioToggle').tap();audio_state(1,0,2)
    page.evaluate('qaApprovedAudio.setHidden(true)');audio_state(0,0,2)
    page.evaluate('qaApprovedAudio.setHidden(false)');audio_state(1,0,3)
    # Drive the real boss to a critical HP state without editing game HP.
    arena=d.locator('.rpsArena')
    clock=d.locator('#mvBattleV1ChoiceTimer')
    hp=d.locator('.mvBattleV1Panel .rpsHp')
    critical=False
    for _ in range(6):
        expect(clock).to_be_visible(timeout=5000)
        before=hp.evaluate_all("els=>els.map(e=>[Number(e.getAttribute('aria-valuenow')),Number(e.getAttribute('aria-valuemax'))])")
        d.locator('[data-hand="rock"]').evaluate("e=>e.click()")
        expect(arena).to_have_attribute('data-impact-stage','contact',timeout=2000)
        after=hp.evaluate_all("els=>els.map(e=>[Number(e.getAttribute('aria-valuenow')),Number(e.getAttribute('aria-valuemax'))])")
        assert after[0][0]<before[0][0],(before,after)
        if any(v<=0 for v,m in after):
            audio_state(0,0,3)
            break
        audio_state(1,0,3)
        if any(0<v/m<=.30 for v,m in after):
            critical=True
            break
    assert critical,'boss fixture did not reach a living critical state'
    assert page.evaluate("qaApprovedAudio.count('crisis',qaApprovedAudio.loads)===0"),'boss must not load ordinary crisis track'
    page.evaluate("qaBattle.switchOwner('qa-arcade-b')")
    expect(d).not_to_be_visible();audio_state(0,0,3)
    page.wait_for_function("window.user?.id==='qa-arcade-b'")
    open_match();audio_state(0,1,3)
    assert page.evaluate("qaApprovedAudio.count('boss',qaApprovedAudio.loads)")==3
    close_dialog();audio_state(0,0,3)
    # Seed an already-unlocked story boss in the local test fixture only.
    page.evaluate("""()=>{const id='qa-arcade-b',key='mushiverse-v77-game:user:'+id;
      const wallet=JSON.parse(localStorage.getItem(key));wallet.storyProgress={cleared:Array.from({length:9},(_,i)=>'forest-'+String(i+1).padStart(2,'0')),settled:[]};
      localStorage.setItem(key,JSON.stringify(wallet));
      localStorage.setItem('mushiverse-solo-growth-v1:user:'+id,JSON.stringify({xp:100000,wins:0,cards:{}}));
      return window.mushiverseOpenStoryBattle('forest-10');
    }""")
    expect(d).to_be_visible()
    expect(d.locator('.soloStoryInfo')).to_contain_text('10/100')
    d.locator('.soloRosterRow').first.tap();d.locator('.rpsPrimary').tap()
    expect(d.locator('.soloIntro')).to_have_text('BOSS READY');audio_state(1,0,4)
    close_dialog();audio_state(0,0,4)
    assert page.evaluate("qaApprovedAudio.count('boss',qaApprovedAudio.stops)")==4
    assert page.evaluate('qaApprovedAudio.loads.every(e=>e.url.startsWith(location.origin+"/"))')
    assert page.evaluate('qaBattle.writes.length')==0
    assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:qa-arcade-a')).coins===70 && JSON.parse(localStorage.getItem('mushiverse-v77-game:user:qa-arcade-b')).coins===70")
    assert page.evaluate('qaApprovedAudio.clean()')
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
