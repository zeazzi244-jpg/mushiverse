"""Exercise the shipped referral dialog at both compact iPhone viewport sizes."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import tempfile

html = """<!doctype html><html lang="ja"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/referral-rewards.css">
<body data-screen="profile"><nav><button data-tab="profile">ホーム</button></nav>
<section id="mv86ProfileBody"><div id="mv86Stats"></div></section>
<dialog id="blocking"><button onclick="this.parentElement.close()">close</button></dialog>
<script>
window.user={id:'a'};
window.fixture={stage:'invite',slow:false,offline:false,finish:false,pending:[],calls:[],refresh:0,claimMode:'invalid_code',finishCalls:[]};
window.mushiverseFirstPartnerState=id=>window.user.id===id?{stage:fixture.stage}:null;
window.mushiverseFinishInvite=async id=>{fixture.finishCalls.push(id);if(!fixture.finish)return false;fixture.stage='home';return true;};
window.db={auth:{getSession:async()=>({data:{session:{user:{id:user.id},access_token:'fixture'}}})},
functions:{invoke:async(name,{body,headers})=>{
 fixture.calls.push({name,body,owner:user.id,header:headers.Authorization});
 if(fixture.offline)return {error:'offline'};
 if(body.action==='status'){
  if(fixture.slow)return new Promise(resolve=>fixture.pending.push(()=>resolve({data:{ok:true,eligible:true,claimed:false,code:null}})));
  return {data:{ok:true,eligible:true,claimed:false,code:null}};
 }
 if(body.action==='claim'){
  if(fixture.claimMode==='slow')return new Promise(resolve=>fixture.pending.push(()=>resolve({data:{ok:true,claimed:true,replayed:false,reward:50}})));
  return {data:fixture.claimMode==='success'?{ok:true,claimed:true,replayed:false,reward:50}:{ok:false,reason:fixture.claimMode}};
 }
 if(body.action==='get_code')return {data:{ok:true,code:'MV-0123456789ABCDEF0123'}};
 throw Error('unexpected action');
}}};
document.addEventListener('mushiverse:shop-closed',()=>fixture.refresh++);
document.querySelector('nav button').addEventListener('click',()=>document.dispatchEvent(new Event('mushiverse:home-opened')));
</script><script defer src="/js/referral-rewards.js"></script></body></html>"""

class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  if self.path=='/referral-fixture':
   data=html.encode()
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
  else: super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory='www'))
Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for size in [(320,568),(428,926)]:
  page=b.new_page(viewport={'width':size[0],'height':size[1]},is_mobile=True,has_touch=True)
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
  failures=[]
  page.on('pageerror',lambda e:failures.append(str(e)))
  page.goto(url+'/referral-fixture',wait_until='domcontentloaded')
  page.wait_for_function("typeof window.mushiverseOfferFirstReferral==='function'&&!!document.getElementById('mvReferralDialog')")
  page.wait_for_selector('#mvReferralHomeOpen')
  dialog=page.locator('#mvReferralDialog')
  # Another actual modal is open; offer must not be consumed.
  page.evaluate("document.getElementById('blocking').showModal()")
  assert page.evaluate("mushiverseOfferFirstReferral('a')") is False
  assert not dialog.is_visible()
  page.locator('#blocking button').tap()
  page.evaluate("fixture.slow=true")
  assert page.evaluate("mushiverseOfferFirstReferral('a')") is True
  assert dialog.is_visible()
  assert page.evaluate("mushiverseOfferFirstReferral('a')") is True
  page.wait_for_function('fixture.pending.length===1')
  rect=dialog.bounding_box()
  assert rect and rect['x']>=0 and rect['x']+rect['width']<=size[0] and rect['y']>=0 and rect['y']+rect['height']<=size[1],rect
  # Skip while status is still slow; failed completion keeps dialog retryable.
  assert page.locator('#mvReferralSkip').is_enabled()
  page.locator('#mvReferralSkip').tap()
  page.wait_for_function('fixture.finishCalls.length===1')
  assert dialog.is_visible() and page.locator('#mvReferralSkip').is_enabled()
  page.evaluate('fixture.finish=true')
  page.locator('#mvReferralSkip').tap()
  page.wait_for_selector('#mvReferralDialog',state='hidden')
  assert page.evaluate("fixture.stage==='home' && fixture.finishCalls.length===2")
  # Late status cannot reopen the dialogue; completed stage cannot offer again.
  page.evaluate("fixture.slow=false; fixture.pending.splice(0).forEach(fn=>fn())")
  assert page.evaluate("mushiverseOfferFirstReferral('a')") is False
  page.wait_for_selector('#mvReferralHomeOpen')
  page.evaluate("fixture.offline=true;document.dispatchEvent(new Event('mushiverse:home-opened'))")
  page.locator('#mvReferralHomeOpen').tap()
  page.wait_for_selector('#mvReferralDialog')
  page.wait_for_function("document.getElementById('mvReferralStatus').textContent.includes('現在利用できません')")
  assert page.locator('#mvReferralSkip').is_enabled()
  page.evaluate("fixture.offline=false;window.dispatchEvent(new Event('online'))")
  page.wait_for_function("!document.getElementById('mvReferralCode').disabled")
  page.locator('#mvReferralCode').fill('not-valid')
  assert not page.locator('#mvReferralClaim').is_enabled()
  code='MV-0123456789ABCDEF0123'
  page.locator('#mvReferralCode').fill(code)
  page.locator('#mvReferralClaim').tap()
  page.wait_for_function("document.getElementById('mvReferralStatus').textContent.includes('見つかりません')")
  page.evaluate("fixture.claimMode='self_referral'")
  page.locator('#mvReferralClaim').tap()
  page.wait_for_function("document.getElementById('mvReferralStatus').textContent.includes('自分の')")
  page.evaluate("fixture.claimMode='success'")
  page.locator('#mvReferralClaim').tap()
  page.wait_for_function("document.getElementById('mvReferralStatus').textContent.includes('受け取りました')")
  assert page.evaluate('fixture.refresh===1')
  assert not page.locator('#mvReferralClaim').is_enabled()
  assert page.evaluate("fixture.calls.filter(c=>c.body.action==='claim').every(c=>Object.keys(c.body).sort().join(',')==='action,code'&&c.header==='Bearer fixture')")
  page.locator('#mvReferralSkip').tap()
  page.wait_for_selector('#mvReferralDialog',state='hidden')
  # Simulate new owner and delayed prior claim; no UI or refresh leaks across accounts.
  page.evaluate("fixture.stage='invite';fixture.claimMode='slow'")
  assert page.evaluate("mushiverseOfferFirstReferral('a')") is True
  page.wait_for_function("!document.getElementById('mvReferralCode').disabled")
  page.locator('#mvReferralCode').fill(code)
  page.locator('#mvReferralClaim').tap()
  page.wait_for_function('fixture.pending.length===1')
  page.evaluate("window.user={id:'b'};document.dispatchEvent(new Event('mushiverse:profile-account'));fixture.pending.splice(0).forEach(fn=>fn())")
  page.wait_for_selector('#mvReferralDialog',state='hidden')
  assert page.evaluate('fixture.refresh===1')
  assert page.evaluate("mushiverseOfferFirstReferral('a')") is False
  # Offline first offer remains skippable and reconnect refreshes the same dialog.
  page.evaluate("fixture.offline=true")
  assert page.evaluate("mushiverseOfferFirstReferral('b')") is True
  page.wait_for_function("document.getElementById('mvReferralStatus').textContent.includes('現在利用できません')")
  assert page.locator('#mvReferralSkip').is_enabled()
  page.evaluate("fixture.offline=false;window.dispatchEvent(new Event('online'))")
  page.wait_for_function("!document.getElementById('mvReferralCode').disabled")
  page.locator('#mvReferralSkip').tap()
  page.wait_for_selector('#mvReferralDialog',state='hidden')
  assert page.evaluate("fixture.finishCalls.at(-1)==='b'")
  assert not failures,failures
  page.close()
 b.close()
server.shutdown()
print('Referral UI: two mobile viewports, blocked modal retry, slow/offline skip, invalid/self/confirmed claim, owner switch and reconnect passed.')