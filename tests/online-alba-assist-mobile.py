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
            # Fixture-only authentic serials for A and B. A opts in, B remains legacy positive.
            pa,pb=new(A,390,844),new(B,428,926)
            assert ctl('rank-enable')['ok']
            for p in (pa,pb):
                p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.rankModeAvailable===true")
            def enter_rank(p):
                p.locator('#mvBattleNav').tap()
                d=p.locator('#mvOnlineRoomDialog');expect(d).to_be_visible()
                d.locator('#mvOnlineRoomRanked').tap()
                d.locator('#mvOnlineRankQueue').tap()
                expect(d.locator('#mvOnlineAlbaAssist')).to_be_visible()
                expect(d.locator('#mvOnlineAlbaAssist')).to_have_attribute('aria-pressed','false')
                expect(d.locator('[data-online-card]')).to_have_count(1)
                return d
            da,db=enter_rank(pa),enter_rank(pb)
            da.locator('#mvOnlineAlbaAssist').tap()
            expect(da.locator('#mvOnlineAlbaAssist')).to_have_attribute('aria-pressed','true')
            da.locator('[data-online-card="1"]').tap()
            db.locator('[data-online-card="2"]').tap()
            for d in (da,db):
                expect(d.locator('#mvOnlineRoomStage')).to_be_visible()
                expect(d.locator('#mvOnlineRoomStage progress')).to_have_count(2)
                expect(d.locator('.mvOnlineAlbaBadge')).to_have_count(1)
                expect(d.locator('.mvOnlineAlbaBadge')).to_contain_text('アルバセラフ')
            for turn in range(1,30):
                if da.locator('#mvOnlineRoomEnd').count():break
                da.locator('[data-online-hand="rock"]').tap()
                db.locator('[data-online-hand="scissors"]').tap()
                expect(da.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
                expect(db.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
            expect(da.locator('#mvOnlineRoomEnd')).to_contain_text('勝利')
            expect(db.locator('#mvOnlineRoomEnd')).to_contain_text('敗北')
            after=ctl('rank-summary')
            assert after['rankedResults']==1 and after['ratingSum']==2000 and after['reservations']==0,after
            da.locator('#mvOnlineRoomRematch').tap()
            expect(da.locator('#mvOnlineRankQueueStatus')).to_be_visible()
            da.locator('#mvOnlineRankCancel').tap()
            browser.close()
            print('Actual two-mobile ranked UI selection, assist marker, KO, rating and rematch pass')
finally:
    bridge.terminate();bridge.wait(timeout=10)
