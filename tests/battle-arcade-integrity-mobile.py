"""Real built app card-battle integrity, local authenticated fixture only.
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
localStorage.setItem('mushiverse-battle-mute','true');
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
 MushiverseCoins:{async openShop(){throw Error('Shop must not open in battle QA')},async closeShop(){},async addListener(){return {remove(){}}}},
 MushiverseHaptics:{async impact(){}},
 MushiverseAuthStorage:{async readSession(){return {state:'missing'}},async storeSession(){},async forgetSession(){}}
}};
"""

def test(page,url):
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
    page.route('**/assets/vendor/supabase/supabase.js',lambda r:r.fulfill(content_type='application/javascript',body=SDK))
    page.add_init_script(INIT)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("window.qaBattle?.listeners.length>=2&&typeof window.mushiverseOpenBattlePreview==='function'&&window.mushiverseGachaCatalogue?.length>100")
    # Actual app's owner-keyed save reader and real card catalogue, fixture-only.
    fixtures=page.evaluate("""()=>{const a=window.mushiverseGachaCatalogue.find(c=>c[1]==='SSR'),b=window.mushiverseGachaCatalogue.find(c=>c[1]==='R');
      const rows={'qa-arcade-a':{coins:70,cards:[{name:a[0],rarity:a[1]}],marker:'A-kept'},
                  'qa-arcade-b':{coins:29,cards:[{name:b[0],rarity:b[1]}],marker:'B-kept'}};
      for(const [id,v] of Object.entries(rows)){
       localStorage.setItem('mushiverse-v77-game:user:'+id,JSON.stringify(v));
       localStorage.setItem('mushiverse-solo-tutorial-v1:user:'+id,'done');
      }return rows;
    }""")
    def wallet(id):
        return page.evaluate("id=>JSON.parse(localStorage.getItem('mushiverse-v77-game:user:'+id))",id)
    def wallets(a_coins=70):
        assert wallet(A)=={**fixtures[A],'coins':a_coins},wallet(A)
        assert wallet(B)==fixtures[B],wallet(B)
        assert page.evaluate('qaBattle.writes.length')==0
    def switch(owner):
        page.evaluate('id=>qaBattle.switchOwner(id)',owner)
        page.wait_for_function('id=>window.user?.id===id',arg=owner)
    switch(A)
    page.evaluate('Math.random=()=>.99') # CPU precommits paper, independent of current player hand
    page.clock.install()
    d=page.locator('.mvBattleV1Dialog')
    body=d.locator('.mvBattleV1Body')
    def phase(v): expect(body).to_have_attribute('data-phase',v)
    def hp(side): return int(d.locator('.mvBattleV1Panel[data-side="'+side+'"] .rpsHp').get_attribute('aria-valuenow'))
    def hp_pair(): return (hp('player'),hp('cpu'))
    def waiting():
        phase('play')
        expect(d.locator('.rpsCard[data-art=true]')).to_have_count(2)
        expect(d.locator('.mvBattleV1Panel')).to_have_count(2)
        expect(d.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10')
        expect(body).to_have_attribute('data-clock-pressure','normal')
        expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
        expect(d.locator('.rpsRevealedHand')).to_have_count(0)
        expect(d.locator('.mvBattleV1Hands [data-revealed=true]')).to_have_count(0)
    def open_match(owner):
        page.locator('#mvBattleNav').tap()
        expect(d).to_be_visible()
        if d.locator('[data-tutorial-skip="true"]').count():
            d.locator('[data-tutorial-skip="true"]').tap()
        expect(d.locator('.soloRosterRow')).to_have_count(1)
        expect(d.locator('.soloRosterRow')).to_contain_text(fixtures[owner]['cards'][0]['name'])
        d.locator('.soloRosterRow').tap()
        expect(d.locator('.soloCompare')).to_have_count(2)
        page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
        d.locator('.rpsPrimary').evaluate('e=>e.click()')
        expect(d.locator('.soloIntro')).to_have_text('READY')
        page.clock.run_for(3000);waiting()
    def choose(hand):
        # Actual connected button listener. A duplicate on the detached old
        # DOM node must not re-enter the engine or alter a second HP value.
        before=hp_pair()
        observed=d.locator('[data-hand="'+hand+'"]').evaluate("""el=>{
          const snapshot=()=>({phase:document.querySelector('.mvBattleV1Body').dataset.phase,
           hp:Array.from(document.querySelectorAll('.mvBattleV1Panel .rpsHp')).map(x=>x.getAttribute('aria-valuenow')),
           timer:!!document.querySelector('#mvBattleV1ChoiceTimer')});
          el.click();const first=snapshot();el.click();const second=snapshot();return {first,second};
        }""")
        assert observed['first']==observed['second'],('duplicate settlement',observed)
        assert observed['first']['phase']=='impact' and not observed['first']['timer'],('not immediate',observed)
        phase('impact')
        expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
        expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(1)
        expect(d.locator('.soloCpuHand[data-cpu-option=paper][data-revealed=true]')).to_have_count(1)
        expect(d.locator('.rpsRevealedHand')).to_have_count(2)
        expect(d.locator('.rpsRevealedHand[data-hand-shown=paper]')).to_have_count(2 if hand=='paper' else 1)
        # The engine has settled on tap, but presentation holds both HPs
        # until the single contact beat. Reward writes are already settled.
        assert hp_pair()==before,(before,hp_pair())
        expect(d.locator('.rpsArena')).to_have_attribute('data-impact-stage','reveal')
        expect(d.locator('.rpsDamage')).to_have_count(0)
        expect(d.locator('.soloRevealPair [data-reveal-side]')).to_have_count(2)
        at_reveal=(wallet(A),wallet(B))
        for _ in range(35):
            if d.locator('.rpsArena').get_attribute('data-impact-stage')=='contact':break
            page.clock.run_for(30)
            if d.locator('.rpsArena').get_attribute('data-impact-stage')!='contact':
                assert hp_pair()==before
                expect(d.locator('.rpsDamage')).to_have_count(0)
        expect(d.locator('.rpsArena')).to_have_attribute('data-impact-stage','contact')
        assert (wallet(A),wallet(B))==at_reveal,'contact must not settle assets twice'
        if hand!='paper':expect(d.locator('.rpsDamage')).to_have_count(1)
        else:expect(d.locator('.rpsDamage')).to_have_count(0)
        return before,hp_pair()
    def advance_impact():
        # Allow the actual normal/special animation to finish, but not another
        # ten-second round. Stop on the very first stable result/play phase.
        for _ in range(65):
            if body.get_attribute('data-phase')!='impact':break
            page.clock.run_for(40)
        assert body.get_attribute('data-phase') in ('play','result'),body.get_attribute('data-phase')
    def close_dialog():
        page.clock.resume()
        d.locator('.mvBattleV1Top button').last.tap()
        expect(d).not_to_be_visible()

    open_match(A)
    # First round begins at the exact 3000ms intro boundary. No choice:
    # precommitted CPU remains concealed until the full 10s deadline. The
    # deterministic fixture also auto-selects paper (tie).
    initial_hp=hp_pair()
    page.clock.run_for(7000)
    expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_attribute('data-seconds','3')
    expect(body).to_have_attribute('data-clock-pressure','urgent')
    expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
    assert d.locator('.soloClockNumber').evaluate("e=>getComputedStyle(e).animationName")=='soloClockPressure3'
    page.emulate_media(reduced_motion="reduce")
    assert d.locator('.soloClockNumber').evaluate("e=>getComputedStyle(e).animationName")=='none'
    page.emulate_media(reduced_motion="no-preference")
    page.clock.run_for(2990)
    phase('play');expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
    page.clock.run_for(10)
    phase('impact');expect(body).to_have_attribute('data-clock-pressure','idle');assert hp_pair()==initial_hp
    expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(1);wallets()
    advance_impact();waiting()
    # A voluntary tie cannot deal damage; both hands still reveal together.
    before,after=choose('paper');assert before==after,(before,after);wallets()
    advance_impact();waiting()
    turns=0;specials=0
    while turns<40:
        waiting()
        if d.locator('.rpsSkill').is_enabled():
            d.locator('.rpsSkill').evaluate('e=>e.click()');specials+=1
        before,after=choose('scissors')
        assert after[0]==before[0] and 0<=after[1]<before[1],(before,after)
        turns+=1
        if after[1]==0:
            wallets(73);advance_impact();phase('result')
            expect(d.locator('.rpsResult')).to_have_attribute('data-verdict','win')
            assert hp('cpu')==0
            page.clock.run_for(2000);wallets(73);break
        wallets();advance_impact()
    else: raise AssertionError('real match did not KO within fixture bound')
    assert specials>0
    # The real result retry starts a fresh battle. Switch accounts before
    # selecting a hand, then attempt to dispatch an old disconnected button.
    d.locator('.rpsResult .rpsPrimary').first.evaluate('e=>e.click()')
    page.clock.run_for(3000);waiting()
    stale=d.locator('[data-hand=scissors]').element_handle()
    page.clock.resume();switch(B);expect(d).not_to_be_visible()
    stale.evaluate('e=>e.click()');page.clock.run_for(12000);wallets(73)
    # B sees only B's owned card. Switch in active attack presentation, not
    # merely prep, and confirm no later callback credits either owner.
    open_match(B)
    before,after=choose('scissors');assert after[1]<before[1] and after[1]>0
    page.clock.resume();switch(A);expect(d).not_to_be_visible()
    page.clock.run_for(12000);wallets(73)
    # A can open again normally and close without changing rewards.
    open_match(A);close_dialog();page.clock.run_for(12000);wallets(73)
    assert not errors,errors
    print('Actual card battle integrity: tie, 10s timeout, immediate dual reveal, duplicate tap blocked, special and HP0 KO, +3 exactly once; A/B changes during ready/impact and stale callback preserve both asset records.')

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        try:
            page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='no-preference')
            page.set_default_timeout(10000)
            test(page,url)
        finally:browser.close()
