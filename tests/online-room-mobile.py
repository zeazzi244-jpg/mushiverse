"""Actual app UI, two independent mobile browsers, isolated real PostgreSQL + trusted candidate controller."""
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
     const response=await r.json();
     if(request.body.action==='hand'&&window.qaDelayHandAck){
       window.qaHandSendCount=(window.qaHandSendCount||0)+1;
       await new Promise(resolve=>setTimeout(resolve,6600));
     }
     return response;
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
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server, ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=environ.get('ONLINE_FRIEND_WWW','www'))) as peer:
        Thread(target=peer.serve_forever,daemon=True).start()
        Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
            def peer_url(uid):
                return f'http://127.0.0.1:{peer.server_port}/' if uid==B and environ.get('ONLINE_FRIEND_WWW') else url
            def configure(page,uid):
                page.goto(peer_url(uid),wait_until='domcontentloaded')
                page.wait_for_function("document.querySelector('#mvOnlineRoomDialog')&&window.mushiverseGachaCatalogue?.length===400")
                page.evaluate(SETUP.replace("name!=='battle_private_lobby_v2'&&","").replace("service==='online-private-duel'||","") if environ.get('ONLINE_PILOT_FIXTURE')=='1' else SETUP.replace("&&name!=='online_pilot_lobby_v1'",""),uid)
            def new(uid,width=390,height=844):
                context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
                page=context.new_page();page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(peer_url(uid)) else r.abort())
                page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
                page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
                configure(page,uid);return page
            # Both switches OFF: actual CPU entry remains unchanged, no online chooser.
            p=new(A,320,568)
            expect(p.locator('#mvOnlineRoomDialog')).not_to_be_visible()
            p.locator('#mvBattleNav').tap()
            expect(p.locator('.mvBattleV1Dialog')).to_be_visible()
            expect(p.locator('#mvOnlineRoomDialog')).not_to_be_visible()
            p.context.close()
            pa,pb=new(A,390,844),new(B,428,926)
            assert ctl('enable')['ok']
            off=post('/api',{'owner':A,'kind':'lobby','payload':{'p_action':'create','p_card':1,'p_code':'v3:'+'a'*64}})
            assert off['data']['ok'] is False
            for p in (pa,pb):
                p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.onlineRoomAvailable===true")
            # When enabled, actual CPU navigation still works via chooser, no random.
            p=new(A,320,568);p.wait_for_function("window.onlineRoomAvailable===true")
            p.locator('#mvBattleNav').tap()
            d=p.locator('#mvOnlineRoomDialog');expect(d).to_be_visible()
            expect(d.get_by_role('button',name='ランダムバトル')).to_have_count(0)
            expect(d.get_by_text('ランクバトルは準備中です。')).to_be_visible()
            d.locator('#mvOnlineRoomCPU').tap()
            expect(p.locator('.mvBattleV1Dialog')).to_be_visible();p.context.close()
            def enter(p):
                p.locator('#mvBattleNav').tap()
                d=p.locator('#mvOnlineRoomDialog');expect(d).to_be_visible()
                d.locator('#mvOnlineRoomEnter').tap();return d
            da=enter(pa)
            public=environ.get('ONLINE_PUBLIC_FIXTURE')=='1'
            da.locator('#mvPublicCreate' if public else '#mvOnlineRoomCreate').tap()
            expect(da.locator('[data-online-card]')).to_have_count(1)
            da.locator('[data-online-card="1"]').tap()
            expect(da.locator('#mvOnlineRoomCode')).to_be_visible()
            code=da.locator('#mvOnlineRoomCode').inner_text()
            assert re.fullmatch('[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}',code)
            # Account change clears previously visible private code and dialog.
            pa.evaluate("qaGacha.switchOwner('gacha-role-b')")
            expect(da).not_to_be_visible();expect(da.locator('#mvOnlineRoomCode')).to_have_count(0)
            pa.evaluate("qaGacha.switchOwner('gacha-role-a')")
            pa.wait_for_function("window.onlineRoomAvailable===true")
            da=enter(pa);expect(da.locator('#mvOnlineRoomCode')).to_have_text(code)
            db=enter(pb)
            if public:
                db.locator('#mvPublicBrowse').tap()
                db.get_by_role('button',name=re.compile('参加する ·')).tap()
            else:
                db.locator('#mvOnlineRoomJoin').tap()
                db.locator('#mvOnlineRoomCodeInput').fill(code)
                db.locator('#mvOnlineRoomCodeNext').tap()
            expect(db.locator('[data-online-card]')).to_have_count(1)
            db.locator('[data-online-card="2"]').tap()
            if environ.get('ONLINE_READY_FIXTURE')=='1':
                for d in (da,db):
                    expect(d.locator('#mvOnlineReadyConfirm')).to_be_visible()
                    expect(d.locator('#mvOnlineRoomStage progress')).to_have_count(2)
                    expect(d.locator('[data-online-hand]')).to_have_count(0)
                da.locator('#mvOnlineReadyConfirm').tap()
                expect(da.locator('#mvOnlineReadyConfirm')).to_be_disabled()
                expect(db.locator('#mvOnlineReadyStatus')).to_contain_text('あいて：準備OK')
                pa.wait_for_timeout(3500)
                expect(db.locator('#mvOnlineReadyConfirm')).to_be_visible()
                expect(da.locator('[data-online-hand]')).to_have_count(0)
                expect(da.locator('#mvOnlineReadyCountdown')).to_have_count(0)
                db.locator('#mvOnlineReadyConfirm').tap()
                for d in (da,db):
                    expect(d.locator('#mvOnlineReadyCountdown')).to_be_visible()
                    expect(d.locator('[data-online-hand]')).to_have_count(0)
                for d in (da,db):
                    expect(d.locator('#mvOnlineRoomClock')).to_contain_text('残り',timeout=10000)
                    expect(d.locator('[data-online-hand="rock"]')).to_be_enabled()
            for d in (da,db):
                expect(d.locator('#mvOnlineRoomStage')).to_be_visible()
                expect(d.locator('#mvOnlineRoomStage progress')).to_have_count(2)
                assert d.locator('#mvOnlineRoomStage [data-battle-preferred-hand]').evaluate_all("els=>els.length===2&&els.every(e=>['rock','scissors','paper'].includes(e.dataset.battlePreferredHand))")
                assert d.locator('#mvOnlineRoomStage [data-battle-power]').evaluate_all("els=>els.length===2&&els.every(e=>Number.isFinite(Number(e.dataset.battlePower)))")
                expect(d.locator('#mvOnlineRoomClock')).to_contain_text('残り')
                assert d.evaluate("e=>e.getBoundingClientRect().width<=innerWidth")
                assert d.locator('[data-online-hand]').evaluate_all("bs=>bs.every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)")
                assert d.locator('#mvOnlineRoomStage img').count()>=2
                # The header must own the close button; it may not float into either fighter.
                if d is da or not environ.get('ONLINE_FRIEND_WWW'):
                    assert d.locator('#mvOnlineRoomHeader > #mvOnlineRoomClose').count()==1
                    for width in ([320,390] if d is da else [428]):
                        (pa if d is da else pb).set_viewport_size({'width':width,'height':844 if d is da else 926})
                        d.evaluate('e=>{e.scrollTop=0}')
                        geometry=d.evaluate("""e=>{
                          const box=id=>e.querySelector(id).getBoundingClientRect();
                          const header=box('#mvOnlineRoomHeader'),title=box('#mvOnlineRoomTitle'),close=box('#mvOnlineRoomClose'),stage=box('#mvOnlineRoomStage'),body=box('#mvOnlineRoomBody');
                          const fighters=Array.from(e.querySelectorAll('#mvOnlineRoomStage .mvOnlineRoomFighter')).map(x=>x.getBoundingClientRect());
                          return close.left>=title.right-1 && close.top>=header.top-1 && close.bottom<=header.bottom+1 && close.height>=44 && header.bottom<=stage.top+1 && stage.width>=body.width-2 && fighters.length===2 && Math.abs(fighters[0].width-fighters[1].width)<2 && fighters[1].right<=stage.right+1
                        }""")
                        assert geometry, f'Header/stage geometry failed at {width}px'
                    glyphs=d.locator('#mvOnlineRoomHands .mvOnlineHandGlyph').evaluate_all("els=>els.map(e=>getComputedStyle(e,'::before').content)")
                    assert len(glyphs)==3 and len(set(glyphs))==3 and all(g not in ('none','normal','""') for g in glyphs),glyphs
                    assert d.locator('#mvOnlineRoomStage [data-battle-preferred-hand] .mvOnlineHandGlyph').count()==2
            pa.wait_for_function("Array.from(document.querySelectorAll('#mvOnlineRoomStage img')).every(i=>i.complete&&i.naturalWidth>0)")
            expect(da.locator('#mvOnlineRoomCode')).to_have_count(0)
            # The friend handoff is only a navigation request; verify server membership and exact room.
            active=post('/api',{'owner':B,'kind':'lobby','payload':{'p_action':'state','p_card':None,'p_code':None}})
            assert active['data']['room']['id']
            room_id=active['data']['room']['id']
            db.locator('#mvOnlineRoomClose').tap()
            pb.wait_for_function("window.onlineRoomAvailable===true")
            pb.evaluate("id=>document.dispatchEvent(new CustomEvent('mushiverse:online-room-open-private',{detail:{roomId:id}}))",'00000000-0000-4000-8000-000000000999')
            pb.wait_for_timeout(500);expect(db).not_to_be_visible()
            pb.evaluate("id=>document.dispatchEvent(new CustomEvent('mushiverse:online-room-open-private',{detail:{roomId:id}}))",room_id)
            expect(db.locator('#mvOnlineRoomStage')).to_be_visible()
            assert db.locator('#mvOnlineRoomStage progress').count()==2
            da.locator('[data-online-hand="rock"]').tap()
            expect(da.locator('#mvOnlineRoomLock')).to_contain_text('確定済み')
            expect(db.locator('#mvOnlineRoomOpponent')).to_contain_text('非公開')
            expect(db.locator('#mvOnlineRoomResult')).to_have_count(0)
            # Actual refresh/relaunch while pending: server state recovers fresh attempt.
            assert ctl('offline',owner=B)['ok']
            db.locator('#mvOnlineRoomClose').tap()
            pb.wait_for_timeout(200)
            assert ctl('force-reconnect')['ok']
            expect(da.locator('#mvOnlineRoomReconnect')).to_contain_text('復帰')
            assert ctl('online',owner=B)['ok']
            configure(pb,B);pb.wait_for_function("window.onlineRoomAvailable===true")
            db=enter(pb);expect(db.locator('#mvOnlineRoomStage')).to_be_visible()
            expect(da.locator('[data-online-hand="rock"]')).to_be_enabled()
            expect(db.locator('[data-online-hand="scissors"]')).to_be_enabled()
            if environ.get('ONLINE_ROUND_PAUSE_FIXTURE')=='1':
                recovered=ctl('round-timing');assert recovered['choiceSeconds']==30 and recovered['pendingPicks']==0,recovered
            expect(da.locator('#mvOnlineRoomResult')).to_have_count(0)
            # Connection loss leaves retry UI; no locally fabricated outcome.
            assert ctl('offline',owner=A)['ok']
            expect(da.locator('#mvOnlineRoomRetry')).to_be_visible()
            expect(da.locator('#mvOnlineRoomResult')).to_have_count(0)
            assert ctl('online',owner=A)['ok']
            da.locator('#mvOnlineRoomRetry').tap();expect(da.locator('#mvOnlineRoomStage')).to_be_visible()
            pa.evaluate("window.qaDelayHandAck=true")
            # Real engine rounds, both hands hidden until atomic resolution; compare both screens.
            for turn in range(1,30):
                if da.locator('#mvOnlineRoomEnd').count():break
                expect(da.locator('[data-online-hand="rock"]')).to_be_enabled()
                da.locator('[data-online-hand="rock"]').tap()
                if turn==1:
                    # Server accepted the pick; its delayed reply exceeds the six-second transport deadline.
                    da.locator('[data-online-hand="rock"]').evaluate('b=>b.click()')
                    expect(da.locator('#mvOnlineRoomRetry')).to_be_visible(timeout=10000)
                    expect(da.locator('#mvOnlineRoomLock')).to_contain_text('確定済み',timeout=10000)
                    assert pa.evaluate('window.qaHandSendCount')==1
                    pa.evaluate('window.qaDelayHandAck=false')
                    expect(db.locator('#mvOnlineRoomResult')).to_have_count(0)
                expect(db.locator('[data-online-hand="scissors"]')).to_be_enabled()
                db.locator('[data-online-hand="scissors"]').tap()
                expect(da.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
                expect(db.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
                x=da.locator('#mvOnlineRoomResult').inner_text();y=db.locator('#mvOnlineRoomResult').inner_text()
                assert re.search(r'ダメージ (\d+)',x).group(1)==re.search(r'ダメージ (\d+)',y).group(1)
                for d in (da,db):
                    if d is da or not environ.get('ONLINE_FRIEND_WWW'):
                        assert d.locator('#mvOnlineRoundReveal .mvOnlineHandGlyph').count()==2
                        assert d.locator('#mvOnlineRoomStage .mvOnlinePlayedHand .mvOnlineHandGlyph').count()==2
                        assert d.locator('#mvOnlineRoundReveal .mvOnlineHandGlyph').evaluate_all("els=>els.every(e=>getComputedStyle(e,'::before').content!=='none')")
                if da.locator('#mvOnlineRoomEnd').count():break
            expect(da.locator('#mvOnlineRoomEnd')).to_contain_text('勝利')
            expect(db.locator('#mvOnlineRoomEnd')).to_contain_text('敗北')
            assert da.locator('#mvOnlineRoomStage [data-battle-preferred-hand]').count()==2
            assert da.locator('#mvOnlineRoomStage [data-battle-power]').count()==2
            # Both clients show the KO immediately and finish the 460 ms HP animation.
            for player,index in ((pa,1),(pb,0)):
                player.wait_for_function("i=>document.querySelectorAll('#mvOnlineRoomStage progress')[i]?.value===0",arg=index,timeout=1800)
            for duel,side in ((da,1),(db,0)):
                loss=duel.locator('#mvOnlineRoomStage .mvOnlineHpTrack').nth(side).locator('.mvOnlineHpLoss')
                expect(loss).to_be_visible()
                assert loss.evaluate("e=>parseFloat(e.style.left)===0 && parseFloat(e.style.width)>0 && e.parentElement.offsetHeight>=18")
            assert da.locator('#mvOnlineRoomStage progress').nth(1).evaluate('e=>e.value')==0
            assert db.locator('#mvOnlineRoomStage progress').nth(0).evaluate('e=>e.value')==0
            summary=ctl('summary');assert summary['active']==0 and summary['results']>0
            assert summary['earned']==2 and summary['paid']==1 and summary['follows']==1,summary
            # The legacy code path above remains unchanged. The explicit third gate
            # adds a custom phrase flow with neither plaintext nor token in server responses.
            pa.context.close();pb.context.close()
            assert ctl('passphrase-enable')['ok']
            pa,pb=new(A,390,844),new(B,428,926)
            for p in (pa,pb):
                p.wait_for_function("window.onlineRoomAvailable===true")
            da=enter(pa)
            da.locator('#mvOnlineRoomCreatePassphrase').tap()
            raw='  e\u0301昆虫 🪲  '
            canonical=unicodedata.normalize('NFC',raw).strip()
            token='v3:'+hashlib.sha256(('mushiverse-private-room-v3:'+canonical).encode()).hexdigest()
            da.locator('#mvOnlineRoomPassphraseInput').fill(raw)
            da.locator('#mvOnlineRoomPassphraseNext').tap()
            da.locator('[data-online-card="1"]').tap()
            expect(da.locator('#mvOnlineRoomPassphrase')).to_have_text(canonical)
            pa.context.grant_permissions(['clipboard-read','clipboard-write'],origin=url.rstrip('/'))
            da.locator('#mvOnlineRoomCopy').tap()
            copied=pa.evaluate("navigator.clipboard.readText()")
            assert copied==canonical
            expect(da.locator('#mvOnlineRoomCode')).to_have_count(0)
            state=post('/api',{'owner':A,'kind':'lobby','payload':{'p_action':'state','p_card':None,'p_code':None}})
            assert state['data']['room']['customPassphrase'] is True and state['data']['room']['code'] is None
            assert token not in json.dumps(state,ensure_ascii=False) and canonical not in json.dumps(state,ensure_ascii=False)
            duplicate=post('/api',{'owner':B,'kind':'lobby','payload':{'p_action':'create','p_card':2,'p_code':token}})
            assert duplicate['data']=={'ok':False,'reason':'ROOM_UNAVAILABLE'},duplicate
            if public:
                listing=post('/api',{'owner':B,'kind':'lobby','payload':{'p_action':'public-list','p_card':None,'p_code':None}})
                assert listing['data']=={'ok':True,'rooms':[]},listing
            audit=ctl('passphrase-audit',token=token)
            assert audit=={'keyIsPeppered':True,'hasKey':True,'secretRls':True,'authRead':False,'serviceRead':False,'authRoomRead':False,'legacyBypass':False},audit
            configure(pa,A);pa.wait_for_function("window.onlineRoomAvailable===true")
            da=enter(pa)
            expect(da.locator('#mvOnlineRoomPassphrase')).to_have_count(0)
            expect(da.get_by_text('合言葉は保存していません。',exact=False)).to_be_visible()
            db=enter(pb)
            db.locator('#mvOnlineRoomJoinPassphrase').tap()
            db.locator('#mvOnlineRoomPassphraseInput').fill(copied)
            db.locator('#mvOnlineRoomPassphraseNext').tap()
            db.locator('[data-online-card="2"]').tap()
            for d in (da,db):
                expect(d.locator('#mvOnlineRoomStage')).to_be_visible()
                expect(d.locator('#mvOnlineRoomPassphrase')).to_have_count(0)
            da.locator('#mvOnlineRoomCancel').tap()
            expect(da.locator('#mvOnlineRoomCreate')).to_be_visible()
            # Custom creates cannot be used as an unlimited phrase-existence oracle.
            # Deterministically exercise shared rate limit with direct authenticated requests.
            assert ctl('fill-admission-budget',owner=B)['ok']
            denied=post('/api',{'owner':B,'kind':'lobby','payload':{'p_action':'create','p_card':2,'p_code':'v3:'+'b'*64}})
            assert denied['data']=={'ok':False,'reason':'ROOM_UNAVAILABLE'},denied
            summary2=ctl('summary')
            assert summary2['earned']==summary['earned'] and summary2['paid']==summary['paid'] and summary2['follows']==summary['follows'] and summary2['active']==0,summary2
            assert ctl('disable')['ok']
            for p,d in ((pa,da),(pb,db)):
                d.locator('#mvOnlineRoomClose').tap();expect(d).not_to_be_visible()
                p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.onlineRoomAvailable===false")
            browser.close()
finally:
    bridge.terminate();bridge.wait(timeout=5)
print('Actual two mobile browser sessions with real disposable PG + trusted game engine: gated CPU fallback, private code/card proof, owner isolation, 2D HP, concealed hands, reconnect/reload, failed network recovery, KO, unchanged fixture assets.')
