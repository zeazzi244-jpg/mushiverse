"""Referral UI contract, actual built Home, offline only. No production draw/credit."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
protocol=int(environ.get('REFERRAL_PROTOCOL','1'))
FIXTURE="""()=>{
 qaGacha.setup();const raw=window.db.functions.invoke;
 const q=window.qaReferral={protocol:TEST_PROTOCOL,events:[],claimed:false,fail:false,hold:false,release:null,stage:{'gacha-role-a':'invite','gacha-role-b':'invite'}};
 const priorPartner=window.mushiverseFirstPartnerState;
 window.mushiverseFirstPartnerState=id=>window.user?.id===id&&q.stage[id]?{stage:q.stage[id]}:priorPartner?.(id);
 window.mushiverseFinishInvite=async id=>{if(window.user?.id!==id||q.stage[id]!=='invite')return false;q.stage[id]='home';return true;};
 window.db.functions.invoke=async(service,request)=>{
   if(service!=='referral-rewards')return raw(service,request);
   const {body,headers}=request;
   if(headers?.Authorization!=='Bearer fixture-only')throw Error('fixture token missing');
   if(Object.keys(body).some(k=>k!=='action'&&k!=='code'&&!(q.protocol===2&&k==='protocol')))throw Error('unexpected user payload');
   q.events.push({owner:window.user?.id,body});
   if(q.fail)return{error:'offline'};
   if(q.protocol===2&&body.protocol!==2){if(body.action==='status'&&body.protocol===undefined)return {data:{ok:false,reason:'upgrade_required',protocol:2}};throw Error('expected protocol 2');}
   if(body.action==='status')return {data:{ok:true,eligible:!q.claimed,claimed:q.claimed,code:null,...(q.protocol===2?{protocol:2,offerReward:100}:{})}};
   if(body.action==='get_code')return {data:{ok:true,code:'MV-FFFFFFFFFFFFFFFFFFFF'}};
   if(body.action==='claim'){
     if(q.hold){await new Promise(resolve=>{q.release=resolve;});q.release=null;}
     if(body.code==='MV-11111111111111111111')return{data:{ok:false,reason:'self_referral'}};
     if(body.code==='MV-22222222222222222222')return{data:{ok:false,reason:'invalid_code'}};
     const replay=q.claimed;q.claimed=true;return{data:{ok:true,claimed:true,replayed:replay,reward:q.protocol===2?100:50}};
   }
   throw Error('unknown action');
 };
 document.dispatchEvent(new Event('mushiverse:profile-account'));
}""".replace('TEST_PROTOCOL',str(protocol))
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':320,'height':568},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
        page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
        page.goto(url,wait_until='domcontentloaded')
        try:
            page.wait_for_function("document.querySelector('#mvReferralHomeOpen')&&window.mushiverseGachaCatalogue?.length===400",timeout=10000)
        except Exception:
            print(page.evaluate("()=>({profile:!!document.querySelector('#mv86ProfileBody'),referral:!!document.querySelector('#mvReferralHomeOpen'),catalogue:window.mushiverseGachaCatalogue?.length,ready:document.readyState})"),flush=True)
            raise
        page.evaluate(FIXTURE)
        page.locator('nav [data-tab="profile"]').tap()
        home=page.locator('#mvReferralHomeOpen');expect(home).to_be_visible()
        dialog=page.locator('#mvReferralDialog');status=dialog.locator('#mvReferralStatus')
        entry=dialog.locator('#mvReferralCode');confirm=dialog.locator('#mvReferralClaim')
        prior=page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")
        # Simulate the authenticated tutorial completion event contract; the
        # actual tutorial engine has a separate integration test.
        page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:first-tutorial-complete',{detail:{owner:'gacha-role-a'}}))")
        expect(dialog).to_be_visible();expect(status).to_contain_text('招待コードを入力できます')
        expect(confirm).to_be_disabled()
        expect(dialog.locator('#mvReferralDescription')).to_contain_text('双方へ'+('100' if protocol==2 else '50')+'無料ムシコイン')
        assert dialog.evaluate("e=>e.getBoundingClientRect().width<=innerWidth")
        dialog.locator('#mvReferralSkip').tap();expect(dialog).to_be_hidden()
        assert page.evaluate("qaReferral.events.every(e=>e.body.action==='status')")
        page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:first-tutorial-complete',{detail:{owner:'gacha-role-a'}}))")
        expect(dialog).to_be_hidden()
        home.tap();expect(dialog).to_be_visible();expect(entry).to_be_enabled()
        entry.fill('MV-11111111111111111111');expect(confirm).to_be_enabled();confirm.tap()
        expect(status).to_contain_text('自分の招待コード')
        entry.fill('MV-22222222222222222222');confirm.tap();expect(status).to_contain_text('見つかりません')
        entry.fill('MV-ABCDEF0123456789ABCD');confirm.tap();expect(status).to_contain_text(('100' if protocol==2 else '50')+'無料ムシコインを受け取りました')
        expect(confirm).to_be_disabled()
        assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")==prior
        dialog.locator('#mvReferralSkip').tap()
        home.tap();expect(status).to_contain_text('受け取り済み')
        expect(confirm).to_be_disabled()
        dialog.locator('#mvReferralMake').tap();expect(dialog.locator('#mvReferralOwn')).to_have_text('MV-FFFFFFFFFFFFFFFFFFFF')
        dialog.locator('#mvReferralSkip').tap()
        page.evaluate("qaReferral.claimed=false;qaReferral.fail=true;qaGacha.switchOwner('gacha-role-b')")
        expect(dialog).to_be_hidden();expect(home).to_be_hidden()
        page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:first-tutorial-complete',{detail:{owner:'gacha-role-b'}}))")
        expect(dialog).to_be_visible()
        expect(status).to_contain_text('利用できません')
        expect(confirm).to_be_disabled()
        dialog.locator('#mvReferralSkip').tap();expect(dialog).to_be_hidden()
        page.evaluate("qaReferral.fail=false;window.dispatchEvent(new Event('online'))")
        expect(home).to_be_visible();home.tap();expect(entry).to_be_enabled()
        page.evaluate("qaReferral.fail=true")
        dialog.locator('#mvReferralRetry').tap();expect(status).to_contain_text('利用できません')
        expect(confirm).to_be_disabled()
        page.evaluate("qaReferral.fail=false")
        dialog.locator('#mvReferralRetry').tap();expect(entry).to_be_enabled()
        page.evaluate("qaReferral.hold=true")
        entry.fill('MV-ABCDEF0123456789ABCD');confirm.tap();expect(confirm).to_be_disabled()
        page.wait_for_function("typeof qaReferral.release==='function'")
        page.evaluate("qaGacha.switchOwner('gacha-role-a');qaReferral.release();qaReferral.hold=false")
        expect(dialog).to_be_hidden()
        home.tap();expect(status).to_contain_text('受け取り済み')
        dialog.locator('#mvReferralSkip').tap()
        page.evaluate("document.body.classList.add('mv128Kids')")
        expect(home).to_be_hidden()
        assert page.evaluate("qaGacha.actions.every(a=>!['unified_draw','unified_receipt','starter_claim','claim_earned_bonus'].includes(a.action))")
        assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")==prior
        browser.close()
print('Actual Home + tutorial referral event: skip/later, own code, invalid/self, authoritative receipt, no local credit, account race, offline recovery and kids hidden.')
