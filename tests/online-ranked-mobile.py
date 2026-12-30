"""Actual ranked app UI, two independent mobile browsers, real isolated PG + trusted ranked engine."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from urllib.request import Request, urlopen
from subprocess import Popen, PIPE
from playwright.sync_api import sync_playwright, expect
import json,re
A='gacha-role-a';B='gacha-role-b'
SETUP="""(uid)=>{
 qaGacha.setup();if(uid!=='gacha-role-a')qaGacha.switchOwner(uid);
 const raw=window.db.functions.invoke;
 window.db.rpc=(name,payload)=>({setHeader:async(key,value)=>{
   if(key!=='Authorization'||value!=='Bearer fixture-only')throw Error('missing bound fixture auth');
   const kinds={battle_private_lobby_v2:'lobby',ranked_lobby_v2:'rankLobby',ranked_read_v2:'rankRead',ranked_visibility_v2:'rankVisibility',ranked_rematch_v2:'rankRematch'};
   if(!kinds[name])return {error:'fixture offline'};
   const r=await fetch('/online-room-api',{method:'POST',body:JSON.stringify({owner:window.user.id,kind:kinds[name],payload})});
   return await r.json();
 }});
 window.db.functions.invoke=async(service,request)=>{
   if(service==='online-private-duel'||service==='online-ranked-duel'){
     if(request.headers?.Authorization!=='Bearer fixture-only')throw Error('missing fixture auth');
     const r=await fetch('/online-room-api',{method:'POST',body:JSON.stringify({owner:window.user.id,kind:service==='online-ranked-duel'?'rankCombat':'combat',payload:request.body})});
     return await r.json();
   }
   return raw(service,request);
 };
 window.onlineRoomAvailable=false;window.privateModeAvailable=false;window.rankModeAvailable=false;
 document.addEventListener('mushiverse:online-room-availability',e=>{window.onlineRoomAvailable=e.detail.available;window.privateModeAvailable=e.detail.privateAvailable;window.rankModeAvailable=e.detail.rankAvailable});
 document.dispatchEvent(new Event('mushiverse:profile-account'));
}"""
bridge=Popen(['node','tests/online-room-mobile-server.mjs'],stdout=PIPE,text=True)
try:
    ready=bridge.stdout.readline().strip();assert ready.startswith('READY '),ready
    backend='http://127.0.0.1:'+ready.split()[1]
    def post(path,body):
        req=Request(backend+path,data=json.dumps(body).encode(),method='POST',headers={'Content-Type':'application/json'})
        with urlopen(req,timeout=10) as r:return json.loads(r.read())
    def ctl(action,**k):return post('/control',dict(action=action,**k))
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
        def do_POST(self):
            if self.path!='/online-room-api':self.send_error(404);return
            r=post('/api',json.loads(self.rfile.read(int(self.headers['Content-Length']))))
            raw=json.dumps(r).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
        Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
            def configure(page,uid):
                page.goto(url,wait_until='domcontentloaded')
                page.wait_for_function("document.querySelector('#mvOnlineRoomDialog')&&window.mushiverseGachaCatalogue?.length===400")
                page.evaluate(SETUP,uid)
            def new(uid,width=390,height=844):
                context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
                page=context.new_page();page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
                page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
                page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
                configure(page,uid);return page
            # Actual rank/private switches independently gated; no default public participation.
            pa,pb=new(A,390,844),new(B,428,926)
            assert ctl('rank-country-a')['ok']
            assert ctl('rank-enable')['ok']
            for p in (pa,pb):
                p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.rankModeAvailable===true && window.privateModeAvailable===false")
            pa.locator('#mvBattleNav').tap()
            da=pa.locator('#mvOnlineRoomDialog');expect(da.locator('#mvOnlineRoomCPU')).to_be_visible()
            expect(da.locator('#mvOnlineRoomRanked')).to_be_visible()
            expect(da.locator('#mvOnlineRoomEnter')).to_have_count(0)
            da.locator('#mvOnlineRoomClose').tap()
            assert ctl('enable')['ok']
            for p in (pa,pb):
                p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.rankModeAvailable===true && window.privateModeAvailable===true")
            def enter_rank(p):
                p.locator('#mvBattleNav').tap()
                d=p.locator('#mvOnlineRoomDialog');expect(d).to_be_visible()
                expect(d.locator('#mvOnlineRoomEnter')).to_be_visible()
                expect(d.get_by_role('button',name='ランダムバトル')).to_have_count(0)
                d.locator('#mvOnlineRoomRanked').tap();expect(d.locator('#mvOnlineRankQueue')).to_be_visible();return d
            def back(d):d.get_by_role('button',name='もどる',exact=True).tap()
            da,db=enter_rank(pa),enter_rank(pb)
            for d in (da,db):
                d.locator('#mvOnlineRankPrivacy').tap()
                expect(d.locator('#mvOnlineRankShareWorld')).not_to_be_checked()
                expect(d.locator('#mvOnlineRankShareDomestic')).not_to_be_checked()
            expect(da.locator('#mvOnlineRankShareDomestic')).to_be_enabled()
            expect(db.locator('#mvOnlineRankShareDomestic')).to_be_disabled()
            back(da);back(db)
            before=ctl('rank-summary')
            assert before['visibilityRows']==0 and before['reservations']==0 and before['rankedResults']==0,before
            da.locator('#mvOnlineRankQueue').tap()
            expect(da.locator('[data-online-card]')).to_have_count(1)
            da.locator('[data-online-card="1"]').tap()
            expect(da.locator('#mvOnlineRankQueueStatus')).to_contain_text('実力の近い')
            expect(da.locator('#mvOnlineRankQueueRating')).to_contain_text('1000')
            db.locator('#mvOnlineRankQueue').tap()
            expect(db.locator('[data-online-card]')).to_have_count(1)
            db.locator('[data-online-card="2"]').tap()
            for d in (da,db):
                expect(d.locator('#mvOnlineRoomStage')).to_be_visible()
                expect(d.locator('#mvOnlineRoomStage progress')).to_have_count(2)
                assert d.locator('#mvOnlineRoomStage img').count()>=2
                expect(d.locator('#mvOnlineRoomCancel')).to_have_count(0)
            expect(da.locator('#mvOnlineRoomClock')).to_contain_text(re.compile(r'(?:2[0-9]|30)'))
            # Actual ranked server adjudication, no pending opponent hand disclosure.
            da.locator('[data-online-hand="rock"]').tap()
            expect(db.locator('#mvOnlineRoomOpponent')).to_contain_text('非公開')
            expect(db.locator('#mvOnlineRoomResult')).to_have_count(0)
            db.locator('[data-online-hand="scissors"]').tap()
            expect(da.locator('#mvOnlineRoomResult')).to_contain_text('ターン 1')
            expect(db.locator('#mvOnlineRoomResult')).to_contain_text('ターン 1')
            expect(db.locator('#mvOnlineRoomClock')).to_have_attribute('data-result-pause','true')
            for turn in range(2,30):
                if da.locator('#mvOnlineRoomEnd').count():break
                da.locator('[data-online-hand="rock"]').tap();db.locator('[data-online-hand="scissors"]').tap()
                expect(da.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
                expect(db.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
            expect(da.locator('#mvOnlineRoomEnd')).to_contain_text('勝利');expect(db.locator('#mvOnlineRoomEnd')).to_contain_text('敗北')
            pa.wait_for_function("document.querySelectorAll('#mvOnlineRoomStage progress')[1]?.value===0",timeout=1800)
            assert da.locator('#mvOnlineRoomStage progress').nth(1).evaluate('e=>e.value')==0
            after=ctl('rank-summary')
            assert after['rankedResults']==1 and after['ratingSum']==2000 and after['reservations']==0 and after['visibilityRows']==0,after
            # Rematch re-enters normal queue only; cancellation releases reservation.
            da.locator('#mvOnlineRoomRematch').tap()
            expect(da.locator('#mvOnlineRankQueueStatus')).to_be_visible()
            expect(da.locator('#mvOnlineRankQueueRating')).to_contain_text('1016')
            da.locator('#mvOnlineRankCancel').tap();expect(da.locator('#mvOnlineRankQueue')).to_be_visible()
            back(db)
            da.locator('#mvOnlineRankHistory').tap()
            expect(da.locator('#mvOnlineRankHistoryRows')).to_contain_text('レート +16')
            expect(da.locator('#mvOnlineRankHistoryRows')).to_contain_text('匿名の相手')
            back(da)
            db.locator('#mvOnlineRankHistory').tap()
            expect(db.locator('#mvOnlineRankHistoryRows')).to_contain_text('レート -16')
            back(db)
            for d in (da,db):
                d.locator('#mvOnlineRankWorld').tap()
                expect(d.locator('#mvOnlineRankOwn')).to_contain_text('非公開')
                expect(d.locator('#mvOnlineRankRows li')).to_have_count(0)
                back(d)
            # A explicitly publishes world only; domestic stays hidden until separately enabled.
            da.locator('#mvOnlineRankPrivacy').tap()
            da.locator('#mvOnlineRankShareWorld').check()
            da.locator('#mvOnlineRankSaveVisibility').tap()
            expect(da.locator('#mvOnlineRoomStatus')).to_contain_text('保存')
            expect(da.locator('#mvOnlineRankShareDomestic')).not_to_be_checked()
            back(da)
            da.locator('#mvOnlineRankWorld').tap();expect(da.locator('#mvOnlineRankRows li')).to_have_count(1)
            expect(da.locator('#mvOnlineRankOwn')).to_contain_text('順位')
            old_alias=da.locator('#mvOnlineRankRows li').inner_text()
            assert '00000000-0000-4000-8000' not in old_alias
            back(da)
            da.locator('#mvOnlineRankDomestic').tap();expect(da.locator('#mvOnlineRankRows li')).to_have_count(0);back(da)
            da.locator('#mvOnlineRankPrivacy').tap()
            expect(da.locator('#mvOnlineRankShareWorld')).to_be_checked()
            da.locator('#mvOnlineRankShareDomestic').check()
            da.locator('#mvOnlineRankSaveVisibility').tap();expect(da.locator('#mvOnlineRoomStatus')).to_contain_text('保存');back(da)
            da.locator('#mvOnlineRankDomestic').tap();expect(da.locator('#mvOnlineRankRows li')).to_have_count(1)
            expect(da.locator('#mvOnlineRankOwn')).to_contain_text('順位');back(da)
            # Withdrawal only affects public alias, not rating/history; domestic independently remains.
            da.locator('#mvOnlineRankPrivacy').tap();da.locator('#mvOnlineRankShareWorld').uncheck()
            da.locator('#mvOnlineRankSaveVisibility').tap();expect(da.locator('#mvOnlineRoomStatus')).to_contain_text('保存')
            expect(da.locator('#mvOnlineRankShareDomestic')).to_be_checked();back(da)
            db.locator('#mvOnlineRankWorld').tap();expect(db.locator('#mvOnlineRankRows li')).to_have_count(0);back(db)
            da.locator('#mvOnlineRankDomestic').tap();expect(da.locator('#mvOnlineRankRows li')).to_have_count(1)
            assert da.locator('#mvOnlineRankRows li').inner_text()!=old_alias
            back(da)
            da.locator('#mvOnlineRankHistory').tap();expect(da.locator('#mvOnlineRankHistoryRows')).to_contain_text('レート +16');back(da)
            db.locator('#mvOnlineRankDomestic').tap();expect(db.locator('#mvOnlineRankReadError')).to_contain_text('確認済み');back(db)
            da.locator('#mvOnlineRankRewards').tap();expect(da.get_by_text('保留中の報酬はありません。')).to_be_visible()
            expect(da.get_by_role('button',name='受け取る')).to_have_count(0);back(da)
            assets=ctl('summary');assert assets['earned']==2 and assets['paid']==1 and assets['follows']==1,assets
            summary=ctl('rank-summary');assert summary['rankedResults']==1 and summary['ratingSum']==2000 and summary['reservations']==0 and summary['rewardRows']==0,summary
            assert ctl('rank-disable')['ok'];assert ctl('disable')['ok']
            for p,d in ((pa,da),(pb,db)):
                d.locator('#mvOnlineRoomClose').tap();p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.onlineRoomAvailable===false")
            browser.close()
finally:
    bridge.terminate();bridge.wait(timeout=5)
print('Actual two ranked mobile browsers: independent OFF gates, three-mode navigation, near-rated queue, real KO/delta, rematch/cancel, monthly history, default opt-out, independent explicit world/domestic visibility + withdrawal, anonymous leaderboard, unavailable domestic, read-only pending rewards, unchanged assets.')
