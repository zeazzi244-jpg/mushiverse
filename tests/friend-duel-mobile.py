"""Two independent actual browser contexts, shared offline fixture service only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread, Lock
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright, expect
import json
A='gacha-role-a';B='gacha-role-b';REL='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
MID='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
names={A:'紅玻璃ルーメル',B:'白透紋ヴェーラ'}
guard=Lock();shared={'phase':None,'turn':0,'hands':{},'hp':{A:100,B:100},'round':None,'blocked':False,'enabled':False,'offline':False,'deadline':None}
def now():return datetime.now(timezone.utc)
def stamp():return now().isoformat()
def fighter(uid):
    return {'id':names[uid],'rarity':'N','hp':shared['hp'][uid],'maxHp':100,'gauge':0,'trait':0 if uid==A else 1,'power':130}
def result(uid):
    other=B if uid==A else A
    return {'ok':True,'serverNow':stamp(),'match':{'id':MID,'relationship':REL,'direction':'outgoing' if uid==A else 'incoming','phase':shared['phase'],'turn':shared['turn'],'deadline':shared['deadline'],'own':fighter(uid),'opponent':fighter(other),'selected':uid in shared['hands'],'opponentSelected':other in shared['hands'],'lastRound':shared['round'],'winner':'you' if shared['phase']=='finished' and shared['hp'][uid]>0 else 'opponent' if shared['phase']=='finished' else None}}
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        if self.path!='/duel-fixture':self.send_error(404);return
        req=json.loads(self.rfile.read(int(self.headers['Content-Length'])));uid=req['owner'];body=req['body'];action=body['action']
        with guard:
            if shared['blocked'] and body.get('match')==MID:r={'ok':False,'reason':'ended'}
            elif not shared['enabled'] or shared['blocked'] or shared['offline']:r={'ok':False,'reason':'unavailable'}
            elif action=='list':
                r={'ok':True,'serverNow':stamp(),'items':[{'id':MID,'relationship':REL,'phase':shared['phase'],'direction':'outgoing' if uid==A else 'incoming'}] if shared['phase'] in ('invited','playing') else []}
            elif action=='cards':
                r={'ok':True,'serverNow':stamp(),'cards':[{'card_id':1 if uid==A else 2,'name':names[uid],'rarity':'N','copies':1}]}
            elif action=='invite' and uid==A and body['card']==1 and body['relationship']==REL:
                shared.update(phase='invited',turn=0,hands={},hp={A:100,B:100},round=None,deadline=(now()+timedelta(minutes=5)).isoformat());r=result(uid)
            elif action=='accept' and uid==B and body['card']==2:
                shared.update(phase='playing',deadline=(now()+timedelta(seconds=10)).isoformat());r=result(uid)
            elif action=='status':r=result(uid)
            elif action=='hand' and shared['phase']=='playing' and body['turn']==shared['turn']:
                shared['hands'].setdefault(uid,body['hand'])
                if len(shared['hands'])==2:
                    shared['turn']+=1;shared['hp'][B]=max(0,shared['hp'][B]-60)
                    shared['round']={'turn':shared['turn'],'playerHand':shared['hands'][A],'cpuHand':shared['hands'][B],'damage':60}
                    shared['hands']={};shared['phase']='finished' if shared['hp'][B]==0 else 'playing';shared['deadline']=(now()+timedelta(seconds=10)).isoformat()
                r=result(uid)
            elif action in ('cancel','decline'):
                shared['phase']='cancelled' if action=='cancel' else 'declined';r=result(uid)
            else:r={'ok':False,'reason':'invalid'}
        raw=json.dumps(r).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
SETUP="""(uid)=>{
 qaGacha.setup();if(uid!=='gacha-role-a')qaGacha.switchOwner(uid);
 const raw=window.db.functions.invoke;
 window.db.functions.invoke=async(service,request)=>{
   if(service==='mutual-friends')return {data:{ok:true,joined:true,code:'MF-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',count:1,pending:0,rows:[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',direction:'incoming',state:'accepted'}]}};
   if(service==='friend-duel'){
     if(request.headers?.Authorization!=='Bearer fixture-only')throw Error('missing auth');
     const r=await fetch('/duel-fixture',{method:'POST',body:JSON.stringify({owner:window.user.id,body:request.body})});return {data:await r.json()};
   }
   return raw(service,request);
 };
 window.duelAvailability=false;window.friendsReady=false;
 document.addEventListener('mushiverse:friends-availability',e=>window.friendsReady=e.detail.available);
 document.addEventListener('mushiverse:friend-duel-availability',e=>window.duelAvailability=e.detail.available);
 document.dispatchEvent(new Event('mushiverse:profile-account'));
}"""
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        pages=[]
        for uid in (A,B):
            context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
            page=context.new_page();page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
            page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("document.querySelector('#mvFriendDuelDialog')&&window.mushiverseGachaCatalogue?.length===400")
            page.evaluate(SETUP,uid);page.locator('nav [data-tab="profile"]').tap();pages.append(page)
        pa,pb=pages
        for p in pages:
            p.wait_for_function("window.friendsReady===true")
            p.evaluate("document.dispatchEvent(new Event('mushiverse:friends-open'))")
            expect(p.locator('#mvFriendsDialog')).to_be_visible()
            expect(p.locator('#mvFriendsDuelList')).to_have_count(0)
        with guard:shared['enabled']=True
        for p in pages:
            p.evaluate("window.dispatchEvent(new Event('online'))")
            p.wait_for_function("window.duelAvailability===true")
            expect(p.locator('#mvFriendsDuelList')).to_be_visible()
        pa.locator('#mvFriendsDialog').get_by_role('button',name='対戦を申し込む').tap()
        da=pa.locator('#mvFriendDuelDialog');db=pb.locator('#mvFriendDuelDialog');expect(da).to_be_visible()
        expect(da.locator('[data-card-id]')).to_have_count(1);da.locator('[data-card-id="1"]').tap()
        expect(da.get_by_text('相手の承認を待っています。')).to_be_visible()
        pb.locator('#mvFriendsDuelList').tap();expect(db.get_by_text('届いた対戦申請',exact=False)).to_be_visible()
        db.get_by_role('button',name='届いた対戦申請',exact=False).tap();db.locator('#mvFriendDuelAccept').tap()
        expect(db.locator('[data-card-id]')).to_have_count(1);db.locator('[data-card-id="2"]').tap()
        expect(da.locator('#mvFriendDuelStage')).to_be_visible();expect(db.locator('#mvFriendDuelStage')).to_be_visible()
        assert da.evaluate("e=>e.getBoundingClientRect().width<=innerWidth")
        expect(da.locator('#mvFriendDuelClock')).to_contain_text('残り')
        expect(da.locator('#mvFriendDuelStage progress')).to_have_count(2)
        expect(da.locator('#mvFriendDuelStage [data-battle-power]')).to_have_count(2)
        expect(da.locator('#mvFriendDuelStage [data-battle-preferred-hand]')).to_have_count(2)
        assert da.locator('#mvFriendDuelStage [data-battle-preferred-hand]').evaluate_all("els=>els.map(e=>e.dataset.battlePreferredHand)")==['rock','scissors']
        assert da.locator('#mvFriendDuelStage img').count()>=2
        da.locator('[data-duel-hand="rock"]').tap()
        expect(da.locator('#mvFriendDuelLock')).to_contain_text('確定済み')
        expect(db.locator('#mvFriendDuelOpponent')).to_contain_text('非公開');expect(db.locator('#mvFriendDuelResult')).to_have_count(0)
        db.locator('[data-duel-hand="scissors"]').tap()
        expect(da.locator('#mvFriendDuelResult')).to_contain_text('ダメージ 60')
        expect(db.locator('#mvFriendDuelResult')).to_contain_text('ダメージ 60')
        da.locator('[data-duel-hand="rock"]').tap();db.locator('[data-duel-hand="scissors"]').tap()
        expect(da.locator('#mvFriendDuelKO')).to_contain_text('勝利');expect(db.locator('#mvFriendDuelKO')).to_contain_text('敗北')
        da.locator('#mvFriendDuelClose').tap();db.locator('#mvFriendDuelClose').tap()
        pa.wait_for_function("window.duelAvailability===true")
        pa.locator('#mvFriendsDialog').get_by_role('button',name='対戦を申し込む').tap();da.locator('[data-card-id="1"]').tap()
        expect(da.get_by_text('相手の承認を待っています。')).to_be_visible()
        with guard:shared['offline']=True
        expect(da.locator('#mvFriendDuelRetry')).to_be_visible()
        with guard:shared['offline']=False
        da.locator('#mvFriendDuelRetry').tap();expect(da.get_by_text('相手の承認を待っています。')).to_be_visible()
        with guard:shared['blocked']=True
        expect(da.locator('#mvFriendDuelEnded')).to_contain_text('無効試合')
        da.locator('#mvFriendDuelClose').tap()
        expect(pa.locator('#mvFriendsDuelList')).to_have_count(0)
        browser.close()
print('Two independent authenticated contexts: server-gated entry, verified cards, invitation, 2D card art, HP, both hidden until resolution, KO, block/unavailable. Fixture only.')
