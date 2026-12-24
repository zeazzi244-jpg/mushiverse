"""Browser fixture for the new reciprocal friend list and compact home news."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in [(320,568),(428,926)]:
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True)
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem(\'mushiverse-language-v1\',\'ja\')")
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_selector("#mvFriendStat",state="attached")
            page.evaluate("""()=>{window.user={id:'owner-a'};window.friendWrites=[];window.friendReads=[];const edges=[['owner-a','mutual'],['mutual','owner-a'],['incoming','owner-a'],['owner-a','outgoing']];const names={mutual:'Moss Beetle',incoming:'Forest Moth',outgoing:'Golden Horn',candidate:'New Beetle'};
window.db={auth:{async getUser(){return {data:{user:{id:'owner-a'}}}}},async rpc(name,args){if(name!=='my_follow_list_v1')return {data:[],error:null};window.friendReads.push(args.direction);return {data:edges.filter(([a,b])=>args.direction==='followers'?b==='owner-a':a==='owner-a').map(([a,b])=>{const id=a==='owner-a'?b:a;return {peer_id:id,display_name:names[id]}})}},from(table){if(table==='user_follows')return {insert:async row=>{window.friendWrites.push(row);edges.push([row.follower_id,row.followed_id]);return {error:null}}};return {select:()=>({ilike:()=>({limit:async()=>({data:[{user_id:'candidate',display_name:names.candidate},...Array.from({length:19},(_,i)=>({user_id:'candidate-'+i,display_name:'New Insect '+i}))],error:null})})})}}};document.dispatchEvent(new Event('mushiverse:profile-account'));}""")
            news=page.locator("#mvHomeNews");expect(news).to_be_visible();news.locator("summary").tap();expect(news).to_contain_text("フレンドについて")
            friend=page.locator("#mvFriendStat");expect(friend).to_contain_text("1")
            expect(page.locator("#mv109Followers,#mv86Following")).to_have_count(0)
            friend.tap();d=page.locator("#mvFriendDialog");expect(d).to_be_visible();expect(d.get_by_text("Moss Beetle",exact=True)).to_be_visible();expect(d.get_by_text("Forest Moth",exact=True)).to_be_visible()
            assert not d.get_by_text("mutual",exact=True).count()
            d.locator("li").filter(has_text="Forest Moth").get_by_role("button",name="承認する").tap()
            expect(d.locator("h3").first).to_have_text("フレンド 2")
            assert page.evaluate("friendWrites.length===1 && friendWrites[0].follower_id==='owner-a' && friendWrites[0].followed_id==='incoming'")
            reads_before=page.evaluate("friendReads.length")
            d.locator("input[type=search]").fill("New")
            d.get_by_role("button",name="検索",exact=True).tap()
            expect(d.get_by_text("New Beetle",exact=True)).to_be_visible()
            expect(d.get_by_role("button",name="フレンド申請",exact=True)).to_have_count(20)
            assert page.evaluate("friendReads.length")-reads_before==2
            for lang,request in [("en","Add friend"),("ko","친구 요청"),("zh-Hans","添加好友"),("zh-Hant","新增好友"),("es","Añadir amigo"),("fr","Ajouter"),("de","Freund hinzufügen"),("ja","フレンド申請")]:
                page.evaluate("(lang)=>{localStorage.setItem('mushiverse-language-v1',lang);document.dispatchEvent(new Event('mushiverse:language-changed'));}",lang)
                expect(d.get_by_role("button",name=request,exact=True)).to_have_count(20)
                assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            assert page.evaluate("friendReads.length")-reads_before==2
            assert d.get_by_role("button",name="フレンド申請",exact=True).first.bounding_box()["height"]>=44
            d.locator("li").filter(has_text="New Beetle").get_by_role("button",name="フレンド申請").tap()
            expect(d.locator("h3").last).to_have_text("申請中 2")
            assert page.evaluate("friendWrites.length===2")
            page.evaluate("document.body.classList.add('mv128Kids')")
            expect(d).not_to_be_visible();expect(friend).not_to_be_visible();expect(news).to_be_visible()
            page.evaluate("document.body.classList.remove('mv128Kids')")
            expect(friend).to_be_visible()
            friend.tap();expect(d).to_be_visible()
            page.evaluate("window.user={id:'owner-b'};document.dispatchEvent(new Event('mushiverse:profile-account'))")
            expect(d).not_to_be_visible();expect(d.locator("li")).to_have_count(0)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.close()
        browser.close()
print("Friend requests/accept, compact home notices, iPhone sizes, child and account isolation passed.")
