"""Offline actual header, not an iPhone/device or production-account test."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
OUT=Path('rarity-artifacts');OUT.mkdir(exist_ok=True)
FIXTURE="""()=>{
 qaGacha.setup();
 const q=window.qaHeader={events:[],shops:[],follows:[],referrals:[],rankReads:0,rankWrites:0};
 document.addEventListener('mushiverse:friends-open',e=>q.events.push(e.detail?.view));
 window.Capacitor.Plugins.MushiverseCoins.openShop=async request=>{q.shops.push({id:request.userID,kidMode:request.kidMode,token:request.accessToken==='fixture-only'});};
 const prior=window.db.functions.invoke;
 window.db.functions.invoke=async(service,request)=>{
   if(service!=='referral-rewards')return prior(service,request);
   q.referrals.push(request.body.action);
   if(request.body.action!=='status')throw Error('Referral mutation forbidden');
   return window.user?.id==='gacha-role-a'?{data:{ok:true,eligible:true,claimed:false}}:{error:'fixture unavailable'};
 };
 window.db.from=table=>{
   if(table==='user_follows')q.follows.push(table);
   const filters={};
   const chain={
    select(){return this},eq(k,v){filters[k]=v;return this},order(){return this},in(){return this},is(){return this},
    limit(){if(table==='gacha_collection_leaderboard'){q.rankReads++;return Promise.resolve({data:[{user_id:'public-fixture',display_name:'公開テスト',catalogue_unique_species:200,catalogue_total_species:400}]});}return Promise.resolve({data:[]});},
    maybeSingle(){return Promise.resolve({data:null})},
    upsert(){q.rankWrites++;throw Error('No ranking writes')},
    delete(){q.rankWrites++;throw Error('No ranking writes')},
    insert(){q.rankWrites++;throw Error('No ranking writes')},
    then(resolve){return Promise.resolve({data:[]}).then(resolve)}
   };return chain;
 };
 document.dispatchEvent(new Event('mushiverse:profile-account'));
}"""
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false');")
            page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("document.querySelector('.mvCompactBrand')&&document.querySelector('#mvReferralHomeOpen')&&document.querySelector('#mv104Ranking')&&(!(typeof authRestorePending!=='undefined'&&authRestorePending))")
            page.evaluate(FIXTURE)
            page.locator('nav [data-tab=profile]').tap()
            head=page.locator('#mv116Hud');expect(head.locator('.mvHeaderMark strong')).to_have_text('MUSHIVERSE')
            page.wait_for_function("document.querySelector('.mvHeaderMark img').complete&&document.querySelector('.mvHeaderMark img').naturalWidth>0")
            friend=head.locator('[data-mv-header-friends]');bell=head.locator('[data-mv-header-action=notification]')
            expect(friend).to_be_hidden();expect(bell).to_be_hidden()
            # Player progression is the existing battle ledger, independent of collection.
            expect(head.locator('#mv116Rank')).to_have_text('プレイヤーLv. 1')
            expect(head.locator('#mv116Exp')).to_have_text('0 / 100 XP')
            page.evaluate("localStorage.setItem('mushiverse-solo-growth-v1:user:gacha-role-a',JSON.stringify({xp:90,wins:1,matches:1}));document.dispatchEvent(new Event('mushiverse:story-progress'))")
            expect(head.locator('#mv116Exp')).to_have_text('90 / 100 XP')
            expect(head.locator('#mv116ExpBar')).to_have_attribute('style','width: 90%;')
            page.evaluate("""async()=>{const mod=await import('/js/solo-progress.mjs'),key='mushiverse-solo-growth-v1:user:gacha-role-a',award=mod.awardSoloProgress(mod.readSoloProgress(localStorage,key),{winner:'player',cardName:'test-card',eligible:true});localStorage.setItem(key,JSON.stringify(award.next));document.dispatchEvent(new Event('mushiverse:story-progress'));}""")
            expect(head.locator('#mv116Rank')).to_have_text('プレイヤーLv. 2')
            expect(head.locator('#mv116Exp')).to_have_text('120 / 200 XP')
            expect(head.locator('#mv116ExpBar')).to_have_attribute('style','width: 20%;')
            page.evaluate("document.dispatchEvent(new Event('mushiverse:gacha-drawn'))")
            expect(head.locator('#mv116Exp')).to_have_text('120 / 200 XP')
            expect(page.locator('#mvReferralHomeOpen')).to_be_visible()
            expect(head.locator('#mvReferralHomeOpen')).to_have_count(1)
            expect(page.locator('#mv109Followers')).to_be_hidden();expect(page.locator('#mv86Following')).to_be_hidden();expect(page.locator('#mvFollowDialog')).to_have_count(0)
            page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:friends-availability',{detail:{available:true,count:3,pendingCount:2}}))")
            expect(friend).to_be_visible();expect(bell).to_be_visible();expect(friend).to_contain_text('3');expect(bell).to_have_attribute('aria-label','フレンド申請通知 2')
            assert head.locator('button:visible').evaluate_all("els=>els.every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&e.getAttribute('aria-label')})")
            plus=head.locator('#mv116CoinsPlus');expect(plus).to_be_visible()
            assert plus.evaluate("e=>{const r=e.getBoundingClientRect(),p=getComputedStyle(e,'::before');return r.width>=44&&r.height>=44&&parseFloat(p.left)===6&&parseFloat(p.right)===6}")
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.evaluate('window.scrollTo(0,0)');page.screenshot(path=str(OUT/f'compact-header-{width}.png'),animations='disabled')
            friend.tap();bell.tap();assert page.evaluate('qaHeader.events')==['friends','incoming']
            head.locator('[data-mv-header-action=settings]').tap()
            expect(page.locator('#mv86AdvancedToggle')).to_have_attribute('aria-expanded','true')
            expect(page.locator('#mv128Settings')).to_be_visible()
            expect(page.locator('#mv128Settings #globalLanguage')).to_be_visible()
            assert page.locator('#mv128Settings #globalLanguage option').count()>=8
            page.locator('#mv128Settings #globalLanguage').select_option('en')
            expect(head.locator('[data-mv-header-action=profile]')).to_have_attribute('aria-label','Profile')
            page.locator('#mv128Settings #globalLanguage').select_option('zh-Hans')
            expect(head.locator('[data-mv-header-action=profile]')).to_have_attribute('aria-label','个人资料')
            page.locator('#mv128Settings #globalLanguage').select_option('zh-Hant')
            expect(head.locator('[data-mv-header-action=profile]')).to_have_attribute('aria-label','個人資料')
            page.locator('#mv128Settings #globalLanguage').select_option('ja')
            expect(head.locator('[data-mv-header-action=profile]')).to_have_attribute('aria-label','プロフィール')
            head.locator('[data-mv-header-action=profile]').tap();expect(page.locator('#mv86ProfileCard')).to_be_visible()
            head.locator('[data-mv-header-action=ranking]').tap()
            panel=page.locator('#mv104Ranking');expect(panel).to_be_visible()
            expect(page.locator('.wrap>header')).to_be_hidden()
            expect(panel.locator('.mv105ProfileLink').first).to_have_text('公開テスト')
            panel.locator('.mv105ProfileLink').first.tap()
            d=page.locator('#mv105PublicProfile');expect(d).to_be_visible();expect(d).to_contain_text('公開テスト');expect(d.locator('#mv107Social')).to_have_count(0)
            assert 'フォロー' not in d.inner_text();d.get_by_role('button',name='閉じる').tap()
            assert page.evaluate('qaHeader.follows')==[]
            page.locator('nav [data-tab=profile]').tap()
            before=page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")
            plus.tap();page.wait_for_function('qaHeader.shops.length===1')
            assert page.evaluate('qaHeader.shops')==[{'id':'gacha-role-a','kidMode':False,'token':True}]
            assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")==before
            page.evaluate("qaGacha.switchOwner('gacha-role-b')")
            expect(head.locator('#mv116Rank')).to_have_text('プレイヤーLv. 1')
            expect(head.locator('#mv116Exp')).to_have_text('0 / 100 XP')
            expect(friend).to_be_hidden();expect(bell).to_be_hidden();expect(page.locator('#mvReferralHomeOpen')).to_be_hidden()
            assert page.evaluate("qaGacha.actions.every(a=>['unified_status','legendary_status'].includes(a.action))")
            assert page.evaluate('qaHeader.rankWrites===0&&qaHeader.referrals.every(x=>x==="status")')
            page.close()
            print(f'{width}x{height}: actual header logo, 44px tasks, plus existing iOS bridge, settings/ranking/profile routing, read-only ranking profile, friends/referral gates, owner-switch; no production writes.')
        browser.close()
