"""Read-only browser smoke for the real profile's follower and following buttons."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=environ.get("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 320, "height": 568}, is_mobile=True, has_touch=True)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url + "/") else r.abort())
        page.set_default_timeout(5000)
        page.goto(url, wait_until="domcontentloaded")
        page.evaluate("""()=>{
          window.user = {id:'owner-a'};
          window.followQueries=[];
          window.db={auth:{async getUser(){return {data:{user:{id:'owner-a'}}};}},async rpc(name,args){
            if(name!=='my_follow_list_v1')throw Error('Unexpected RPC');
            window.followQueries.push([name,args.direction,args.expected_owner]);
            return {data:[args.direction==='followers'?{peer_id:'fan-id',display_name:'Moss Beetle'}:{peer_id:'following-id',display_name:'Forest Moth'}]};
          }};
          document.dispatchEvent(new Event('mushiverse:profile-account'));
        }""")
        page.locator('nav [data-tab="profile"]').tap()
        page.evaluate("""()=>{
            const bio=document.querySelector('#mv86Bio');bio.hidden=false;
            bio.textContent='全サーバー担当者';
            document.querySelector('#mv86Posts').textContent='3,889';
            document.querySelector('#mv86Species').textContent='375';
            document.querySelector('#mv86CardRate').textContent='93%';
        }""")
        for width in (320,375,430):
            page.set_viewport_size({"width":width,"height":640})
            stats=page.evaluate("""()=>{
              const body=document.querySelector('#mv86ProfileBody');
              const grid=document.querySelector('#mv86Stats');
              return {body:getComputedStyle(body).backgroundImage,
                bio:getComputedStyle(document.querySelector('#mv86Bio')).color,
                fields:[...grid.children].map(n=>({
                  tag:n.tagName,y:n.getBoundingClientRect().top,right:n.getBoundingClientRect().right,
                  height:n.getBoundingClientRect().height,bg:getComputedStyle(n).backgroundColor,
                  label:getComputedStyle(n.querySelector('small')).color
                }))};
            }""")
            assert 'rgb(23, 56, 44)' in stats['body']
            assert stats['bio']=='rgb(240, 251, 239)'
            items=stats['fields']
            assert [x['tag'] for x in items]==['DIV']*3+['BUTTON']*2
            assert len({x['y'] for x in items[:3]})==1 and items[3]['y']==items[4]['y']>items[0]['y']
            assert all(x['right']<=width and x['height']>=44 and x['label']=='rgb(215, 238, 226)' for x in items)
            assert all(x['bg']=='rgb(20, 45, 36)' for x in items[3:])
        page.set_viewport_size({"width":320,"height":568})
        followers = page.locator("button:has(#mv109Followers)")
        following = page.locator("button:has(#mv86Following)")
        dialog = page.locator("#mvFollowDialog")
        followers.tap()
        try:
            dialog.get_by_text("Moss Beetle", exact=True).wait_for()
        except Exception:
            print(page.evaluate("""()=>({screen:document.body.dataset.screen,owner:window.user?.id,open:document.getElementById('mvFollowDialog').open,
                text:document.getElementById('mvFollowDialog').textContent,queries:window.followQueries})"""))
            raise
        assert not dialog.get_by_text("fan-id", exact=True).count()
        dialog.locator("button").first.tap()
        following.tap()
        dialog.get_by_text("Forest Moth", exact=True).wait_for()
        for locale in ["ja","en","ko","zh-Hans","zh-Hant","es","fr","de"]:
            page.evaluate("""locale=>{localStorage.setItem('mushiverse-language-v1',locale);
                document.dispatchEvent(new Event('mushiverse:language-changed'));}""", locale)
        assert dialog.locator("h2").inner_text()=="Gefolgt"
        assert page.evaluate("followQueries.length>=2 && followQueries.every(([,,owner])=>owner==='owner-a')")
        page.evaluate("""()=>{window.user={id:'owner-b'};document.dispatchEvent(new Event('mushiverse:profile-account'));}""")
        assert not dialog.is_visible()
        assert dialog.locator("li").count()==0
        page.evaluate("document.body.classList.add('mv128Kids')")
        assert followers.is_disabled()
        browser.close()
    server.shutdown()
print("Two real profile buttons, eight locales, private names, account switch and child mode passed")
