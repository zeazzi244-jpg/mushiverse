"""Social V2 and private combat in two actual mobile browsers with isolated real PostgreSQL."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from urllib.request import Request, urlopen
from subprocess import Popen, PIPE
from playwright.sync_api import sync_playwright, expect
import json,re
A='00000000-0000-4000-8000-000000000005';B='00000000-0000-4000-8000-000000000006'
SETUP="""(uid)=>{
 qaGacha.setup();qaGacha.switchOwner(uid);
 const raw=window.db.functions.invoke;
 window.db.rpc=(name,payload)=>({setHeader:async(key,value)=>{
   if(key!=='Authorization'||value!=='Bearer fixture-only')throw Error('missing bound fixture auth');
   const social=['get_social_overview','search_user_by_friend_code','send_friend_request','respond_friend_request','remove_friend','block_user','unblock_user','update_presence_visibility','submit_invite_code','invite_friend_to_battle','respond_battle_invite','request_friend_rematch'];
   if(name!=='battle_private_lobby_v2'&&!social.includes(name))return {error:'fixture offline'};
   const r=await fetch('/online-room-api',{method:'POST',body:JSON.stringify({owner:window.user.id,kind:name==='battle_private_lobby_v2'?'lobby':'social',name,payload})});
   return await r.json();
 }});
 window.db.functions.invoke=async(service,request)=>{
   if(service==='online-private-duel'){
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
                page.wait_for_function("document.querySelector('#mvOnlineRoomDialog')&&document.querySelector('#mvSocialV2Dialog')&&window.mushiverseGachaCatalogue?.length===400")
                page.evaluate(SETUP,uid)
            def new(uid,width=390,height=844):
                context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
                page=context.new_page();page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
                page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
                page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
                configure(page,uid);return page
            assert ctl('enable')['ok'] and ctl('social-enable')['ok']
            pa,pb=new(A,390,844),new(B,428,926)
            for p in (pa,pb):
                p.evaluate("window.dispatchEvent(new Event('online'))")
                p.wait_for_function("window.onlineRoomAvailable===true && window.mushiverseSocialV2.available()")
            def open_social(p):
                p.locator('[data-mv-header-friends]').tap()
                d=p.locator('#mvSocialV2Dialog');expect(d).to_be_visible()
                expect(d.locator('#mvSocialV2FriendCode')).to_be_visible()
                expect(d.locator('#mvSocialV2Refresh')).to_be_enabled()
                return d
            sa,sb=open_social(pa),open_social(pb)
            a_code=sa.locator('#mvSocialV2FriendCode').inner_text().strip()
            b_code=sb.locator('#mvSocialV2FriendCode').inner_text().strip()
            assert re.fullmatch('[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}',a_code) and a_code!=b_code
            sa.locator('#mvSocialV2SearchInput').fill(b_code)
            sa.get_by_role('button',name='検索する',exact=True).tap()
            sa.locator('#mvSocialV2SearchResult').get_by_role('button',name='申請する').tap()
            expect(sa.locator('#mvSocialV2Status')).to_have_text('更新しました。')
            sb.locator('[data-view=requests]').tap();sb.locator('#mvSocialV2Refresh').tap()
            sb.get_by_role('button',name='承認する',exact=True).tap()
            expect(sb.locator('#mvSocialV2Status')).to_have_text('更新しました。')
            sa.locator('#mvSocialV2Refresh').tap()
            expect(sa.get_by_role('button',name='対戦を申し込む')).to_be_visible()
            # Hidden presence never exposes last-active timestamps.
            sb.locator('[data-view=friends]').tap()
            sb.locator('#mvSocialV2Visibility').select_option('hidden')
            sb.get_by_role('button',name='保存する',exact=True).tap()
            expect(sb.locator('#mvSocialV2Status')).to_have_text('更新しました。')
            sa.locator('#mvSocialV2Refresh').tap()
            expect(sa.get_by_text('オフライン',exact=True)).to_be_visible()
            # Direct target-only room, actual two independent clients.
            sa.get_by_role('button',name='対戦を申し込む').tap()
            expect(sa.locator('#mvSocialV2Cards button')).to_have_count(1)
            sa.locator('#mvSocialV2Cards button').tap()
            expect(sa.locator('#mvSocialV2Status')).to_have_text('対戦招待を送信しました。')
            sb.locator('[data-view=requests]').tap();sb.locator('#mvSocialV2Refresh').tap()
            sb.get_by_role('button',name='承認して対戦').tap()
            expect(sb.locator('#mvSocialV2Cards button')).to_have_count(1)
            sb.locator('#mvSocialV2Cards button').tap()
            db=pb.locator('#mvOnlineRoomDialog');expect(db.locator('#mvOnlineRoomStage')).to_be_visible()
            sa.locator('#mvSocialV2Refresh').tap()
            sa.get_by_role('button',name='対戦へ戻る').tap()
            da=pa.locator('#mvOnlineRoomDialog');expect(da.locator('#mvOnlineRoomStage')).to_be_visible()
            for d in (da,db):
                expect(d.locator('#mvOnlineRoomStage progress')).to_have_count(2)
                expect(d.locator('#mvOnlineRoomCode')).to_have_count(0)
                assert d.locator('[data-online-hand]').evaluate_all("bs=>bs.every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)")
            for turn in range(1,30):
                if da.locator('#mvOnlineRoomEnd').count():break
                expect(da.locator('[data-online-hand="rock"]')).to_be_enabled()
                da.locator('[data-online-hand="rock"]').tap()
                expect(da.locator('#mvOnlineRoomLock')).to_contain_text('確定済み')
                if turn==1:expect(db.locator('#mvOnlineRoomResult')).to_have_count(0)
                expect(db.locator('[data-online-hand="scissors"]')).to_be_enabled()
                db.locator('[data-online-hand="scissors"]').tap()
                expect(da.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
                expect(db.locator('#mvOnlineRoomResult')).to_contain_text(f'ターン {turn}')
                if da.locator('#mvOnlineRoomEnd').count():break
            expect(da.locator('#mvOnlineRoomEnd')).to_contain_text('勝利')
            expect(db.locator('#mvOnlineRoomEnd')).to_contain_text('敗北')
            assert da.locator('#mvOnlineRoomStage progress').nth(1).evaluate('e=>e.value')==0
            assert db.locator('#mvOnlineRoomStage progress').nth(0).evaluate('e=>e.value')==0
            before=ctl('summary');assert before['active']==0 and before['earned']==2 and before['paid']==1 and before['follows']==1
            rank=ctl('rank-summary');assert rank['rankedResults']==0 and rank['ratingSum']==0
            da.locator('#mvOnlineFriendRematch').tap()
            expect(da.locator('#mvOnlineFriendRematch')).to_contain_text('再戦を確認')
            db.locator('#mvOnlineFriendRematch').tap()
            expect(db.locator('#mvOnlineRoomStage')).to_be_visible()
            expect(db.locator('#mvOnlineRoomEnd')).to_have_count(0)
            da.locator('#mvOnlineFriendRematch').tap()
            expect(da.locator('#mvOnlineRoomEnd')).to_have_count(0)
            expect(da.locator('#mvOnlineRoomStage progress')).to_have_count(2)
            da.locator('#mvOnlineRoomCancel').tap()
            for p,d in ((pa,da),(pb,db)):
                d.locator('#mvOnlineRoomClose').tap()
            expect(pa.locator('#mvOnlineRoomDialog')).not_to_be_visible()
            # Verify referral UI with pending-only ledger. No actual coin credit.
            sa=open_social(pa);sb=open_social(pb)
            sa.locator('[data-view=referral]').tap();sb.locator('[data-view=referral]').tap()
            invite=sa.locator('#mvSocialV2InviteCode').inner_text().strip()
            sb.locator('#mvSocialV2ReferralInput').fill(invite)
            sb.locator('#mvSocialV2Register').tap()
            expect(sb.locator('#mvSocialV2Status')).to_have_text('更新しました。')
            expect(sb.locator('#mvSocialV2ReferralInput')).to_have_count(0)
            ledger=ctl('social-summary');assert ledger['records']==1 and ledger['pending']==1 and ledger['qualified']==0 and not ledger['payoutEnabled']
            after=ctl('summary');assert all(before[k]==after[k] for k in ('earned','paid','follows'))
            rank=ctl('rank-summary');assert rank['rankedResults']==0 and rank['ratingSum']==0
            browser.close()
finally:
    bridge.terminate();bridge.wait(timeout=5)
print('Social V2 actual two mobile browsers + isolated PG: exact ID, request/accept, hidden status, direct invite, private KO/rematch, referral ledger/no credit, unchanged assets/rating.')
