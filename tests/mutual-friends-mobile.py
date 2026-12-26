"""Real built app with offline server fixture; exercise public header event contract."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
FIXTURE="""()=>{
 qaGacha.setup();const raw=window.db.functions.invoke;
 const q=window.qaFriends={fail:true,joined:false,status:null,events:[],rows:[]};
 document.addEventListener('mushiverse:friends-availability',e=>q.status=e.detail);
 window.db.functions.invoke=async(service,request)=>{
   if(service!=='mutual-friends')return raw(service,request);
   if(request.headers?.Authorization!=='Bearer fixture-only')throw Error('token');
   const {action,code,pair}=request.body;q.events.push(request.body);
   if(q.fail)return{error:'offline'};
   if(action==='search')return {data:{ok:true,found:true}};
   if(action==='join')q.joined=true;
   if(action==='request')q.rows=[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',state:'pending',direction:'outgoing'}];
   if(action==='cancel'||action==='reject'||action==='remove')q.rows=[];
   if(action==='accept')q.rows[0].state='accepted';
   if(action==='block')q.rows[0].state='blocked';
   if(action==='unblock')q.rows=[];
   return {data:{ok:true,joined:q.joined,code:q.joined?'MF-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA':null,count:q.rows.filter(r=>r.state==='accepted').length,pending:q.rows.filter(r=>r.state==='pending'&&r.direction==='incoming').length,rows:q.rows}};
 };
 document.dispatchEvent(new Event('mushiverse:profile-account'));
}"""
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':320,'height':568},is_mobile=True,has_touch=True)
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
        page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("document.querySelector('#mvFriendsDialog')&&window.mushiverseGachaCatalogue?.length===400")
        page.evaluate(FIXTURE)
        page.locator('nav [data-tab="profile"]').tap()
        page.wait_for_function("qaFriends.status?.available===false")
        dialog=page.locator('#mvFriendsDialog')
        header=page.locator('#mv116Hud')
        friend=header.locator('[data-mv-header-friends]')
        bell=header.locator('[data-mv-header-action=notification]')
        expect(friend).to_be_hidden();expect(bell).to_be_hidden()
        click="()=>document.dispatchEvent(new Event('mushiverse:friends-open'))"
        page.evaluate(click);expect(dialog).to_be_hidden()
        page.evaluate("qaFriends.fail=false;window.dispatchEvent(new Event('online'))")
        page.wait_for_function("qaFriends.status?.available===true")
        expect(friend).to_be_visible();friend.tap();expect(dialog).to_be_visible()
        expect(dialog.locator('#mvFriendsJoin')).to_be_enabled();dialog.locator('#mvFriendsJoin').tap()
        expect(dialog.locator('#mvFriendsCode')).to_have_text('MF-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
        assert dialog.evaluate("e=>e.getBoundingClientRect().width<=innerWidth")
        dialog.locator('#mvFriendsInput').fill('MF-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')
        expect(dialog.locator('#mvFriendsApply')).to_be_disabled();dialog.locator('#mvFriendsSearch').tap();expect(dialog.locator('#mvFriendsApply')).to_be_enabled();
        dialog.locator('#mvFriendsApply').tap();expect(dialog.get_by_text('送った申請',exact=False)).to_be_visible()
        dialog.get_by_role('button',name='取り消す').tap();expect(dialog.get_by_text('送った申請',exact=False)).to_be_hidden()
        page.evaluate("qaFriends.rows=[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',state:'pending',direction:'incoming'}]")
        dialog.locator('#mvFriendsRefresh').tap();expect(dialog.get_by_role('button',name='承認する')).to_be_visible()
        dialog.locator('#mvFriendsClose').tap();expect(dialog).to_be_hidden()
        expect(bell).to_be_visible();expect(bell).to_have_attribute('aria-label','フレンド申請通知 1')
        bell.tap();expect(dialog).to_be_visible();expect(dialog.get_by_role('button',name='承認する')).to_be_visible()
        dialog.get_by_role('button',name='承認する').tap()
        expect(dialog.locator('#mvFriendsCounts')).to_contain_text('フレンド 1人')
        dialog.get_by_role('button',name='ブロック',exact=True).tap()
        expect(dialog.get_by_role('button',name='ブロック解除')).to_be_visible()
        dialog.get_by_role('button',name='ブロック解除').tap()
        expect(dialog.locator('#mvFriendsCounts')).to_contain_text('フレンド 0人')
        page.evaluate("qaFriends.fail=true;qaGacha.switchOwner('gacha-role-b')")
        expect(dialog).to_be_hidden();page.wait_for_function("qaFriends.status?.available===false")
        page.evaluate("qaFriends.fail=false;window.dispatchEvent(new Event('online'))")
        page.wait_for_function("qaFriends.status?.available===true");expect(friend).to_be_visible();friend.tap();expect(dialog).to_be_visible()
        page.evaluate("document.body.classList.add('mv128Kids')");expect(dialog).to_be_hidden()
        page.wait_for_function("qaFriends.status?.available===false")
        assert page.evaluate("qaFriends.events.every(r=>Object.keys(r).every(k=>['action','pair','code'].includes(k)))")
        browser.close()
print('Actual compact header Friends and notification tap opens real mutual-friends dialog; unavailable hide, consent, outgoing, incoming, acceptance, block, account switch, kids; all offline.')
