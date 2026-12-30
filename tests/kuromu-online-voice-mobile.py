"""Special move regression: actual app UI, two mobile browsers, isolated PG + trusted controller."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from urllib.request import Request, urlopen
from subprocess import Popen, PIPE
from playwright.sync_api import sync_playwright, expect
import json,re,hashlib,unicodedata
A='gacha-role-a';B='gacha-role-b'
SETUP="""(uid)=>{
 qaGacha.setup();if(uid!=='gacha-role-a')qaGacha.switchOwner(uid);
 localStorage.setItem('mushiverse-battle-mute','false');localStorage.setItem('mushiverse-global-sfx-enabled-v1','true');
 window.__voiceQa=[];window.Capacitor.Plugins.MushiverseKuromuVoice={play:async p=>{__voiceQa.push(p.cue);return {playing:true,duration:2}},stop:async()=>({})};
 const raw=window.db.functions.invoke;
 window.db.rpc=(name,payload)=>({setHeader:async(key,value)=>{
   if(key!=='Authorization'||value!=='Bearer fixture-only')throw Error('missing bound fixture auth');
   if(name!=='battle_private_lobby_v2'&&name!=='online_pilot_lobby_v1')return {error:'fixture offline'};
   const r=await fetch('/online-room-api',{method:'POST',body:JSON.stringify({owner:window.user.id,kind:'lobby',payload})});
   return await r.json();
 }});
 window.db.functions.invoke=async(service,request)=>{
   if(service==='online-private-duel'||service==='online-private-pilot'){
     if(request.headers?.Authorization!=='Bearer fixture-only')throw Error('missing fixture auth');
     const r=await fetch('/online-room-api',{method:'POST',body:JSON.stringify({owner:window.user.id,kind:'combat',payload:request.body})});
     return await r.json();
   }
   return raw(service,request);
 };
 window.onlineRoomAvailable=false;
 document.addEventListener('mushiverse:online-room-availability',e=>window.onlineRoomAvailable=e.detail.available);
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
                page.evaluate(SETUP.replace("name!=='battle_private_lobby_v2'&&","").replace("service==='online-private-duel'||","") if environ.get('ONLINE_PILOT_FIXTURE')=='1' else SETUP.replace("&&name!=='online_pilot_lobby_v1'",""),uid)
            def new(uid,width=390,height=844):
                context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
                page=context.new_page();page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
                page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
                page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
                configure(page,uid);return page
            pa,pb=new(A,390,844),new(B,428,926)
            assert ctl('enable')['ok']
            for p in (pa,pb):
                p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.onlineRoomAvailable===true")
            def enter(p):
                p.locator('#mvBattleNav').tap()
                d=p.locator('#mvOnlineRoomDialog');expect(d).to_be_visible()
                d.locator('#mvOnlineRoomEnter').tap();return d
            da,db=enter(pa),enter(pb)
            da.locator('#mvOnlineRoomCreate').tap()
            da.locator('[data-online-card="1"]').tap()
            expect(da.locator('#mvOnlineRoomCode')).to_be_visible()
            code=da.locator('#mvOnlineRoomCode').inner_text()
            db.locator('#mvOnlineRoomJoin').tap()
            db.locator('#mvOnlineRoomCodeInput').fill(code)
            db.locator('#mvOnlineRoomCodeNext').tap()
            db.locator('[data-online-card="2"]').tap()
            if environ.get('ONLINE_READY_FIXTURE')=='1':
                for d in (da,db):
                    expect(d.locator('#mvOnlineReadyConfirm')).to_be_visible()
                    expect(d.locator('[data-online-hand]')).to_have_count(0)
                da.locator('#mvOnlineReadyConfirm').tap()
                expect(da.locator('#mvOnlineReadyConfirm')).to_be_disabled()
                db.locator('#mvOnlineReadyConfirm').tap()
                for d in (da,db):
                    expect(d.locator('#mvOnlineReadyCountdown')).to_be_visible()
                    expect(d.locator('[data-online-hand]')).to_have_count(0)
                for d in (da,db):
                    expect(d.locator('#mvOnlineRoomClock')).to_contain_text('残り',timeout=10000)
            for p in (pa,pb):p.wait_for_function("__voiceQa.filter(c=>c==='battle_start').length===1")
            def sp(d):return d.locator('#mvOnlineRoomSpecial')
            def gauge(d,n):expect(d.locator('#mvOnlineRoomStage [data-online-special-gauge]').nth(0)).to_have_attribute('data-online-special-gauge',str(n))
            def move(d,hand):
                h=d.locator(f'[data-online-hand="{hand}"]')
                expect(h).to_be_enabled();h.tap()
            def result(turn):
                for d in (da,db):expect(d.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
            def no_special():
                for d in (da,db):expect(d.locator('#mvOnlineRoomSpecialResult')).to_have_count(0)
            for d in (da,db):
                expect(d.locator('#mvOnlineRoomStage progress')).to_have_count(2)
                expect(sp(d)).to_be_visible()
                expect(sp(d)).to_be_disabled()
                expect(sp(d)).to_contain_text('チャージ中 0%')
                expect(d.locator('#mvOnlineRoomSpecialHint')).to_contain_text('じゃんけんに勝つと発動')
                assert sp(d).evaluate('b=>b.getBoundingClientRect().height>=44')
                gauge(d,0)
            if environ.get('ONLINE_ROUND_PAUSE_FIXTURE')=='1':
                first=ctl('round-timing');assert first['choiceSeconds']==30 and first['pendingPicks']==0,first
            # Ten real tied rounds reach full gauge on both devices, without altering HP.
            initial=[d.locator('#mvOnlineRoomStage progress').evaluate_all('es=>es.map(e=>e.value)') for d in (da,db)]
            for turn in range(1,11):
                move(da,'rock')
                if turn==1:
                    for d in (da,db):expect(d.locator('#mvOnlineRoundReveal')).to_have_count(0)
                move(db,'rock');result(turn);no_special()
                if turn==1 and environ.get('ONLINE_ROUND_PAUSE_FIXTURE')=='1':
                    for d in (da,db):
                        expect(d.locator('#mvOnlineRoundReveal [data-seat="self"]')).to_have_attribute('data-hand','rock')
                        expect(d.locator('#mvOnlineRoundReveal [data-seat="opponent"]')).to_have_attribute('data-hand','rock')
                        expect(d.locator('#mvOnlineRoomClock')).to_contain_text('次のターンまで')
                        expect(d.locator('[data-online-hand="rock"]')).to_be_disabled()
                    timing=ctl('round-timing')
                    assert timing['choiceSeconds']==30 and timing['resultSecondsLeft']>0 and timing['pendingPicks']==0,timing
                    state=post('/api',{'owner':A,'kind':'lobby','payload':{'p_action':'state','p_card':None,'p_code':None}})
                    mid=state['data']['room']['id']
                    early=post('/api',{'owner':A,'kind':'combat','payload':{'action':'hand','match':mid,'turn':1,'hand':'paper','special':False}})
                    assert early['data']['ok'] and not early['data']['match']['selected'],early
                    assert ctl('round-timing')['pendingPicks']==0
                    for d in (da,db):
                        expect(d.locator('[data-online-hand="rock"]')).to_be_enabled(timeout=8000)
                        expect(d.locator('#mvOnlineRoomClock')).to_contain_text('残り')
                for d in (da,db):gauge(d,turn*10)
                if turn==1:
                    for duel in (da,db):
                        for hand,color in {'rock':'rgb(236, 119, 110)','scissors':'rgb(245, 207, 82)','paper':'rgb(121, 185, 255)'}.items():
                            assert duel.locator('[data-online-hand="'+hand+'"]').evaluate("e=>getComputedStyle(e).borderBottomColor")==color,hand
            for idx,d in enumerate((da,db)):
                expect(sp(d)).to_be_enabled()
                expect(sp(d)).to_contain_text('必殺技 OK')
                expect(sp(d)).to_have_attribute('aria-pressed','false')
                assert d.locator('#mvOnlineRoomStage progress').evaluate_all('es=>es.map(e=>e.value)')==initial[idx]
            # Arm/unarm is visible; neither choice is sent until a hand is locked.
            sp(da).tap();expect(sp(da)).to_have_attribute('aria-pressed','true')
            expect(sp(da)).to_contain_text('選択中')
            sp(da).tap();expect(sp(da)).to_have_attribute('aria-pressed','false')
            sp(da).tap();sp(db).tap()
            move(da,'rock')
            expect(da.locator('#mvOnlineRoomLock')).to_contain_text('確定済み')
            expect(sp(da)).to_be_disabled()
            expect(db.locator('#mvOnlineRoomOpponent')).to_contain_text('非公開')
            expect(db.locator('#mvOnlineRoomSpecialResult')).to_have_count(0)
            move(db,'rock');result(11);no_special()
            # A tie consumes no charge; local selection clears at the next attempt.
            for d in (da,db):
                gauge(d,100);expect(sp(d)).to_have_attribute('aria-pressed','false')
                sp(d).tap()
            # B wins: only B's full gauge is consumed, and both see the trusted result.
            move(da,'rock');move(db,'paper');result(12)
            expect(da.locator('#mvOnlineRoomSpecialResult')).to_have_text('あいての必殺技 発動！')
            expect(db.locator('#mvOnlineRoomSpecialResult')).to_have_text('あなたの必殺技 発動！')
            expect(da.locator('#mvOnlineRoundReveal [data-seat="opponent"]')).to_have_attribute('data-hand','paper')
            expect(db.locator('#mvOnlineRoundReveal [data-seat="opponent"]')).to_have_attribute('data-hand','rock')
            for duel,hands in ((da,['rock','paper']),(db,['paper','rock'])):
                badges=duel.locator('#mvOnlineRoomStage .mvOnlinePlayedHand')
                expect(badges).to_have_count(2)
                for index,hand in enumerate(hands):
                    expect(badges.nth(index)).to_be_visible()
                    expect(badges.nth(index)).to_have_attribute('data-hand',hand)
                    assert badges.nth(index).evaluate("e=>getComputedStyle(e).borderBottomColor")=={'rock':'rgb(236, 119, 110)','scissors':'rgb(245, 207, 82)','paper':'rgb(121, 185, 255)'}[hand]
            pb.wait_for_function("__voiceQa.filter(c=>c==='special').length===1")
            assert pa.evaluate("__voiceQa.filter(c=>c==='special').length")==0
            gauge(da,100);gauge(db,0)
            expect(sp(da)).to_be_enabled();expect(sp(db)).to_be_disabled()
            # A wins: its retained full charge can now fire, without a hand/seat reversal.
            sp(da).tap();move(da,'rock');move(db,'scissors');result(13)
            expect(da.locator('#mvOnlineRoomSpecialResult')).to_have_text('あなたの必殺技 発動！')
            expect(db.locator('#mvOnlineRoomSpecialResult')).to_have_text('あいての必殺技 発動！')
            expect(db.locator('#mvOnlineRoomStage .mvOnlinePlayedHand').first).to_have_attribute('data-hand','scissors')
            assert db.locator('#mvOnlineRoomStage .mvOnlinePlayedHand').first.evaluate("e=>getComputedStyle(e).borderBottomColor")=='rgb(245, 207, 82)'
            pa.wait_for_function("__voiceQa.filter(c=>c==='special').length===1")
            assert pb.evaluate("__voiceQa.filter(c=>c==='special').length")==1
            print('KUROMU_SERVER_CONFIRMED_SPECIAL_ON_BOTH_SEATS',flush=True)
            gauge(da,0);gauge(db,15)
            expect(sp(da)).to_be_disabled();expect(sp(db)).to_be_disabled()
            da.locator('#mvOnlineRoomCancel').tap()
            expect(da.locator('#mvOnlineRoomCreate')).to_be_visible()
            assert ctl('summary')['active']==0
            browser.close()
finally:
    bridge.terminate();bridge.wait(timeout=5)
print('PASS: two mobile browsers, server-owned gauge, visible charging, arm/deselect, lock secrecy, tied and lost charge preserved, both seat special activation and reset.')
