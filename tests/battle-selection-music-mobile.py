"""Real built app selection audio and exclusive transitions, local authenticated fixture.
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

def test_selection(page,url):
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
    def state(selection,normal=0,boss=0):
        names=(['selection'] if selection else [])+(['normal'] if normal else [])+(['boss'] if boss else [])
        page.wait_for_function('names=>JSON.stringify(qaApprovedAudio.names())===JSON.stringify(names)',arg=sorted(names))
        if names:
            page.wait_for_function('name=>qaApprovedAudio.verified(name)&&qaApprovedAudio.level(name)>0',arg=names[0])
    def open_prep():
        page.locator('#mvBattleNav').tap()
        expect(d).to_be_visible()
        expect(d.locator('.soloRosterRow')).to_have_count(1)
        state(1)
    def card_on():
        page.wait_for_function("document.body.dataset.screen==='collection'&&qaApprovedAudio.lucky.size===0&&qaApprovedAudio.names().join(',')==='shadow'&&Math.abs(qaApprovedAudio.level('shadow')-.28)<.03")
        page.wait_for_function("qaApprovedAudio.verified('shadow')")
    def close(card_music=False):
        d.locator('.mvBattleV1Top button').last.tap()
        expect(d).not_to_be_visible()
        if card_music:card_on()
        else:state(0)
    def start_ready(boss=False):
        if boss:d.get_by_role('button',name='ボス戦',exact=True).tap()
        d.locator('.soloRosterRow').first.tap()
        d.locator('.rpsPrimary').tap()
        expect(d.locator('.soloIntro')).to_have_text('BOSS READY' if boss else 'READY')
        state(1)
    open_prep()
    page.wait_for_function("Math.abs(qaApprovedAudio.level('selection')-.345)<.03")
    assert page.evaluate("qaApprovedAudio.count('selection')")==1
    d.locator('.soloRosterRow').first.tap()
    state(1);d.locator('.soloBack').tap();state(1)
    assert page.evaluate("qaApprovedAudio.count('selection')")==1,'selection and comparison must not duplicate audio'
    d.locator('.rpsAudioToggle').tap();state(0)
    d.locator('.rpsAudioToggle').tap();state(1)
    page.evaluate('qaApprovedAudio.setHidden(true)');state(0)
    page.evaluate('qaApprovedAudio.setHidden(false)');state(1)
    start_ready();state(0,1,0)
    close()
    open_prep();start_ready(True);state(0,0,1)
    close()
    # Real route transitions stop preparation before other screens' audio.
    open_prep()
    page.locator('nav [data-tab=profile]').evaluate('e=>e.click()')
    expect(d).not_to_be_visible();state(0)
    open_prep()
    page.evaluate("qaBattle.switchOwner('qa-arcade-b')")
    expect(d).not_to_be_visible();state(0)
    page.wait_for_function("window.user?.id==='qa-arcade-b'")
    open_prep()
    page.locator('nav [data-tab=gacha]').evaluate('e=>e.click()')
    expect(d).not_to_be_visible();state(0)
    # Existing gacha-only approved GUITAR × EDM FUSION V4 must remain isolated.
    page.evaluate("""()=>{localStorage.setItem('mushiverse-screen-ambience','true');
      localStorage.setItem('mushiverse-gacha-mute','false');
      localStorage.setItem('mushiverse-gacha-volume','0.35');
      window.dispatchEvent(new StorageEvent('storage',{key:'mushiverse-screen-ambience'}));
    }""")
    page.locator('nav [data-tab=gacha]').tap()
    page.wait_for_function("qaApprovedAudio.names().join(',')==='fusion'&&qaApprovedAudio.level('fusion')>.1")
    page.wait_for_function("qaApprovedAudio.verified('fusion')")
    open_prep()
    # Battle nav routes through collection; GUITAR × EDM FUSION V4 must stop and SHADOW
    # ARCHIVE must start only after the battle overlay closes.
    page.wait_for_function("!qaApprovedAudio.names().includes('fusion')&&document.body.dataset.screen==='collection'")
    close(card_music=True)
    assert page.evaluate("document.body.dataset.screen==='collection'&&!qaApprovedAudio.names().includes('fusion')")
    page.locator('nav [data-tab=gacha]').tap()
    page.wait_for_function("qaApprovedAudio.names().join(',')==='fusion'&&qaApprovedAudio.level('fusion')>.1")
    # The actual Kids-mode routes keep Lucky Turn at home and the approved
    # SHADOW ARCHIVE source exclusively on the card collection tab.
    page.locator('nav [data-tab=profile]').tap()
    page.locator('#mv86AdvancedToggle').tap()
    page.locator('#mv128Settings select[aria-label="表示モード"]').select_option('kids')
    page.wait_for_function("document.body.classList.contains('mv128Kids')&&document.body.dataset.screen==='profile'")
    def lucky_on():
        page.wait_for_function("qaApprovedAudio.lucky.size===1&&qaApprovedAudio.luckyVerified()&&Math.abs(qaApprovedAudio.luckyLevel()-.28)<.03&&qaApprovedAudio.names().length===0")
    lucky_on()
    initial_lucky=page.evaluate('qaApprovedAudio.luckyStarts.length')
    initial_shadow=page.evaluate("qaApprovedAudio.count('shadow')")
    page.locator('nav [data-tab=collection]').tap();card_on()
    assert page.evaluate("qaApprovedAudio.count('shadow')")==initial_shadow+1
    page.locator('nav [data-tab=collection]').tap();card_on()
    assert page.evaluate("qaApprovedAudio.count('shadow')")==initial_shadow+1,'same card tab must not start a duplicate loop'
    page.evaluate('qaApprovedAudio.setHidden(true)')
    page.wait_for_function("qaApprovedAudio.names().length===0")
    page.evaluate('qaApprovedAudio.setHidden(false)');card_on()
    assert page.evaluate("qaApprovedAudio.count('shadow')")==initial_shadow+2
    assert page.evaluate("qaApprovedAudio.loads.filter(x=>x.name==='shadow').length===1")
    page.locator('nav [data-tab=profile]').tap();lucky_on()
    assert page.evaluate('qaApprovedAudio.luckyStarts.length')==initial_lucky+1,'home must resume original Lucky Turn'
    page.evaluate('qaApprovedAudio.setHidden(true)')
    page.wait_for_function('qaApprovedAudio.lucky.size===0')
    page.evaluate('qaApprovedAudio.setHidden(false)');lucky_on()
    assert page.evaluate('qaApprovedAudio.luckyStarts.length')==initial_lucky+2
    assert page.evaluate('qaApprovedAudio.luckyBuffers.size')==1,'resume reuses original home buffer'
    page.locator('nav [data-tab=gacha]').tap()
    page.wait_for_function("qaApprovedAudio.lucky.size===0&&qaApprovedAudio.names().join(',')==='fusion'&&qaApprovedAudio.level('fusion')>.1")
    # The real master toggle is in the cabinet audio controls.
    if not page.locator('#gacha .mvScreenAmbience').is_visible():
        if page.locator('#mvGachaOptionsToggle').is_visible() and not page.locator('#gacha .mvWoodAudio').is_visible():
            page.locator('#mvGachaOptionsToggle').tap()
        if not page.locator('#gacha .mvScreenAmbience').is_visible():
            page.locator('#gacha .mvWoodAudio > summary').tap()
    master=page.locator('#gacha .mvScreenAmbience')
    expect(master).to_be_visible();expect(master).to_have_attribute('aria-pressed','true')
    master.tap();expect(master).to_have_attribute('aria-pressed','false')
    page.wait_for_function("qaApprovedAudio.names().length===0&&qaApprovedAudio.lucky.size===0")
    page.locator('nav [data-tab=profile]').tap()
    assert page.evaluate("qaApprovedAudio.lucky.size===0&&localStorage.getItem('mushiverse-screen-ambience')==='false'")
    page.locator('nav [data-tab=collection]').tap()
    assert page.evaluate("qaApprovedAudio.names().length===0"),'master mute must suppress card music'
    page.locator('nav [data-tab=gacha]').tap()
    if not master.is_visible():
        if page.locator('#mvGachaOptionsToggle').is_visible() and not page.locator('#gacha .mvWoodAudio').is_visible():
            page.locator('#mvGachaOptionsToggle').tap()
        if not master.is_visible():page.locator('#gacha .mvWoodAudio > summary').tap()
    master.tap();expect(master).to_have_attribute('aria-pressed','true')
    page.wait_for_function("qaApprovedAudio.names().join(',')==='fusion'&&qaApprovedAudio.level('fusion')>.1")
    page.locator('nav [data-tab=profile]').tap();lucky_on()
    open_prep()
    page.wait_for_function("qaApprovedAudio.luckyLevel()<.005&&qaApprovedAudio.names().join(',')==='selection'")
    close(card_music=True)
    page.locator('nav [data-tab=profile]').tap();lucky_on()
    assert page.evaluate('qaApprovedAudio.luckyBuffers.size')==1
    assert page.evaluate("qaApprovedAudio.luckyStarts.length-qaApprovedAudio.luckyStops===1")
    print("Kids home/cards: original Lucky Turn 17.777s home, approved SHADOW ARCHIVE 57.6s card-only, separate cached loops, master mute/resume, background and exclusive gacha/battle routes passed.")
    assert page.evaluate("qaApprovedAudio.count('selection')===qaApprovedAudio.count('selection',qaApprovedAudio.stops)")
    assert page.evaluate("qaBattle.writes.length===0 && JSON.parse(localStorage.getItem('mushiverse-v77-game:user:qa-arcade-a')).coins===70 && JSON.parse(localStorage.getItem('mushiverse-v77-game:user:qa-arcade-b')).coins===70")
    assert page.evaluate("qaApprovedAudio.clean()"),page.evaluate("({overlaps:qaApprovedAudio.overlaps,hashes:qaApprovedAudio.hashes,decodes:qaApprovedAudio.decodes,unknown:qaApprovedAudio.unknownLoops})")
    assert page.evaluate("['selection','normal','boss','fusion','shadow'].every(n=>qaApprovedAudio.verified(n))")
    assert not errors,errors
    print('Actual battle-nav preparation soundtrack starts before card selection, retains one loop through comparison/back/READY, switches to normal or boss at BATTLE, respects mute/background/account/home/gacha; GUITAR × EDM FUSION V4 isolated.')

def test_card_first_tap(page,url):
    """First real card-tab gesture, without previously visiting gacha/battle."""
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
    page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
    page.add_init_script(INIT.replace("localStorage.setItem('mushiverse-screen-ambience','false')","localStorage.setItem('mushiverse-screen-ambience','true')"))
    page.add_init_script(path='tests/fixtures/approved-battle-audio-spy.js')
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'")
    assert page.evaluate("qaApprovedAudio.loads.filter(x=>x.name==='shadow').length===0"),'card source loaded before its route'
    page.locator('nav [data-tab=collection]').tap()
    page.wait_for_function("document.body.dataset.screen==='collection'&&qaApprovedAudio.names().join(',')==='shadow'&&qaApprovedAudio.verified('shadow')&&Math.abs(qaApprovedAudio.level('shadow')-.28)<.03")
    assert page.evaluate("qaApprovedAudio.count('shadow')===1&&qaApprovedAudio.lucky.size===0")
    page.locator('nav [data-tab=profile]').tap()
    page.wait_for_function("qaApprovedAudio.names().length===0&&qaApprovedAudio.lucky.size===1&&qaApprovedAudio.luckyVerified()")
    assert page.evaluate("qaApprovedAudio.clean()")
    assert page.evaluate("qaBattle.writes.length===0")
    print('Actual first trusted card-tab tap fetches, verifies, decodes and starts SHADOW ARCHIVE; home restores Lucky Turn and no account writes.')

# A strict iOS-like harness: WebAudio is unavailable, but the Capacitor
# bridge records native player calls. The normal browser fixture above
# still verifies exact decoded PCM, playback and effects; this is not proof
# of native speaker output.
NATIVE_INIT = """
(()=>{
 const native={active:null,commands:[],starts:[],last:0,hidden:false,attempts:0};
 window.qaNativeMusic=native;
 Object.defineProperty(window,'AudioContext',{configurable:true,value:undefined});
 Object.defineProperty(window,'webkitAudioContext',{configurable:true,value:undefined});
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>native.hidden});
 native.setHidden=value=>{native.hidden=value;document.dispatchEvent(new Event('visibilitychange'));};
 window.Capacitor.isPluginAvailable=name=>name==='MushiverseBattleMusic'||name in window.Capacitor.Plugins;
 window.Capacitor.Plugins.MushiverseBattleMusic={
  async play(request){
   native.commands.push(['play',request]);
   if(request.command<=native.last)return {playing:false};
   native.last=request.command;
   if(native.active!==request.mode)native.starts.push(request.mode);
   native.active=request.mode;
   return {playing:true,mode:request.mode};
  },
  async stop(request){
   native.commands.push(['stop',request]);
   if(request.command>native.last){native.last=request.command;native.active=null;}
  },
  async duck(request){native.commands.push(['duck',request]);},
  async restore(request){native.commands.push(['restore',request]);}
 };
})();
"""

def test_native_route(page,url):
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
    page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
    page.add_init_script(INIT+NATIVE_INIT)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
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
    def state(mode):
        page.wait_for_function("mode=>qaNativeMusic.active===mode",arg=mode)
    def prep():
        page.locator('#mvBattleNav').tap()
        expect(d).to_be_visible()
        expect(d.locator('.soloRosterRow')).to_have_count(1)
        state('selection')
    def close():
        d.locator('.mvBattleV1Top button').last.tap()
        expect(d).not_to_be_visible()
        state(None)
    prep()
    assert page.evaluate("qaNativeMusic.starts.join(',')")== 'selection'
    d.locator('.soloRosterRow').first.tap();state('selection')
    d.locator('.soloBack').tap();state('selection')
    assert page.evaluate("qaNativeMusic.starts.join(',')")== 'selection'
    d.locator('.rpsAudioToggle').tap();state(None)
    d.locator('.rpsAudioToggle').tap();state('selection')
    page.evaluate('qaNativeMusic.setHidden(true)');state(None)
    page.evaluate('qaNativeMusic.setHidden(false)');state('selection')
    d.locator('.soloRosterRow').first.tap();d.locator('.rpsPrimary').tap()
    expect(d.locator('.soloIntro')).to_have_text('READY');state('selection')
    state('normal');close()
    prep()
    d.get_by_role('button',name='ボス戦',exact=True).tap()
    d.locator('.soloRosterRow').first.tap();d.locator('.rpsPrimary').tap()
    expect(d.locator('.soloIntro')).to_have_text('BOSS READY');state('selection')
    state('boss')
    d.locator('.rpsAudioToggle').tap();state(None)
    d.locator('.rpsAudioToggle').tap();state('boss')
    close()
    prep();page.locator('nav [data-tab=profile]').evaluate('e=>e.click()')
    expect(d).not_to_be_visible();state(None)
    prep();page.evaluate("qaBattle.switchOwner('qa-arcade-b')")
    expect(d).not_to_be_visible();state(None)
    page.wait_for_function("window.user?.id==='qa-arcade-b'")
    prep();page.locator('nav [data-tab=gacha]').evaluate('e=>e.click()')
    expect(d).not_to_be_visible();state(None)
    assert page.evaluate("qaNativeMusic.commands.filter(([name])=>name==='play').every(([,p])=>p.volume===.75&&['selection','normal','boss','crisis'].includes(p.mode))")
    assert page.evaluate("qaBattle.writes.length===0")
    assert not errors,errors
    print('iOS bridge route: actual Battle tab invokes native preparation, normal and boss even when WebAudio is unavailable; mute, close, background, owner switch and gacha exclusive.')

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        try:
            page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.set_default_timeout(10000)
            test_selection(page,url)
            page.close()
            page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.set_default_timeout(10000)
            test_card_first_tap(page,url)
            page.close()
            page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.set_default_timeout(10000)
            test_native_route(page,url)
        finally:browser.close()
