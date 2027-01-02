import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu'])
 page=b.new_page(viewport={'width':320,'height':568})
 page.route('http://fixture.test/**',lambda r:r.fulfill(body='<body><main id="profile"><div id="mv86ProfileBody"><div id="mv86Stats"><div>所持カード</div><div>種類</div><div>収集率</div></div></div></main></body>',content_type='text/html'))
 page.goto('http://fixture.test/')
 page.add_style_tag(path=ROOT/'css/social-v2.css')
 page.evaluate("""() => {window.user={id:'00000000-0000-4000-8000-000000000001'}; window.db={auth:{getSession:async()=>({data:{session:{user,access_token:'fixture'}}})},rpc:()=>({setHeader(){return Promise.resolve({data:{ok:true,available:true,profile:{friend_code:'ABCDEFGH',invite_code:'ABCDEFGH',presence_visibility:'friends'},friends:[{user_id:'00000000-0000-4000-8000-000000000002',display_name:'川ちゃん',friend_code:'BCDEFGHJ',presence:'online'}],incoming:[],outgoing:[],blocked:[],battle_invites:[],referral:{monthly_limit:10,monthly_count:0,applied:false}}})}})}}""")
 page.add_script_tag(path=ROOT/'js/social-v2.js')
 entry=page.locator('#mvProfileFriendsEntry')
 entry.wait_for()
 for width in (320,375,428):
  page.set_viewport_size({'width':width,'height':700})
  left=page.locator('#mv86Stats>div').first.bounding_box()
  right=entry.bounding_box()
  assert right['x']>=left['x']+left['width']-1
  assert right['x']+right['width']<=width and right['height']>=44
 page.set_viewport_size({'width':320,'height':568})
 entry.click()
 page.get_by_text('プロフィールを見る').click()
 assert page.locator('details[open]').inner_text().find('BCDEFGHJ')>=0
 assert 'オンライン' in page.locator('details[open]').inner_text()
 page.get_by_text('閉じる',exact=True).click()
 assert not page.locator('dialog').is_visible()
 entry.click()
 page.evaluate("window.user=null; document.dispatchEvent(new Event('mushiverse:profile-account'))")
 assert not page.locator('dialog').is_visible()
 assert page.locator('#mvProfileFriendsEntry').count()==0
 assert '川ちゃん' not in page.locator('#mvSocialV2Body').inner_text()
 print('PASS right column, friends open, profile identity and presence, return (320px)')
