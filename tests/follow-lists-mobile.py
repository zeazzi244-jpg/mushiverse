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
          window.db={auth:{async getUser(){return {data:{user:{id:'owner-a'}}};}},from(table){
            const q={column:'',select(c){this.column=c;return this;},eq(c,v){window.followQueries.push([table,c,v]);return this;},order(){return this;},
              async range(){return {data:[{[this.column]:this.column==='follower_id'?'fan-id':'following-id'}]};},
              async in(c,ids){return {data:ids.map(id=>({user_id:id,display_name:id==='fan-id'?'Moss Beetle':'Forest Moth'}))};}};
            return q;
          }};
          document.dispatchEvent(new Event('mushiverse:profile-account'));
        }""")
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
        assert page.evaluate("followQueries.filter(([table])=>table==='user_follows').every(([,,owner])=>owner==='owner-a')")
        page.evaluate("""()=>{window.user={id:'owner-b'};document.dispatchEvent(new Event('mushiverse:profile-account'));}""")
        assert not dialog.is_visible()
        assert dialog.locator("li").count()==0
        page.evaluate("document.body.classList.add('mv128Kids')")
        assert followers.is_disabled()
        browser.close()
    server.shutdown()
print("Two real profile buttons, eight locales, private names, account switch and child mode passed")
