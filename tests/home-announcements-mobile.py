"""Actual Home announcement panel on 320/390/428px mobile screens.
All traffic loopback-only. Populated notices are injected fixture module only,
never shipped. No real accounts; no gacha draws or billing."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
import json
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def entry(id,kind='update',published=True,publishedAt='2020-01-02T00:00:00Z',**attrs):
    return dict(id=id,kind=kind,published=published,publishedAt=publishedAt,
        titles={'ja':'テスト用のお知らせ','en':'Fixture notice'},
        bodies={'ja':'テスト用本文です。','en':'Fixture body.'},**attrs)

fixture=[
    entry('old-update'),
    entry('latest-maintenance',kind='maintenance',publishedAt='2020-01-03T00:00:00Z'),
    entry('draft',published=False),
    entry('future',publishedAt='2099-01-01T00:00:00Z'),
    entry('expired',expiresAt='2020-02-01T00:00:00Z'),
]
fixture[1]['titles']['ja']='テスト：メンテナンスについて <img src=x onerror=alert(1)>'
fixture[1]['bodies']['ja']='テスト用の内容\n長い本文でも画面の外にはみ出さないことを確認します。<b>文字のまま表示</b>'

OUT=Path('rarity-artifacts');OUT.mkdir(exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            for populated in (False,True):
                page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,reduced_motion='reduce')
                page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
                injected=[]
                if populated:
                    def replace_fixture(route):
                        injected.append(True)
                        route.fulfill(content_type='application/javascript',body='export const HOME_ANNOUNCEMENTS='+json.dumps(fixture,ensure_ascii=False)+';')
                    page.route('**/js/home-announcement-data.mjs',replace_fixture)
                page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false');")
                page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
                def ready():
                    page.wait_for_function("document.querySelector('.mvCompactBrand')&&document.querySelector('#mvHomeAnnouncementsOpen')&&(!(typeof authRestorePending!=='undefined'&&authRestorePending))")
                    page.locator('nav [data-tab=profile]').tap()
                    page.evaluate("document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px')")
                page.goto(url,wait_until='domcontentloaded');ready()
                notice=page.locator('#mvHomeAnnouncements')
                hud=page.locator('#mv116Hud')
                button=hud.locator('#mvHomeAnnouncementsOpen')
                badge=button.locator('.mvHomeAnnouncementsBadge')
                profile=hud.locator('[data-mv-header-action="profile"]')
                expect(button).to_be_visible();expect(button.locator('svg')).to_be_visible()
                assert button.evaluate('e=>e.nextElementSibling.dataset.mvHeaderAction')=='profile'
                assert hud.locator('#mvHomeAnnouncementsOpen').count()==1 and notice.count()==1
                assert page.locator('nav.nav button:visible').count()==4
                page.evaluate('window.scrollTo(0,0)')
                b=button.bounding_box();p=profile.bounding_box();h=hud.bounding_box()
                assert b['width']>=44 and b['height']>=44 and b['x']+b['width']<=p['x']+1,(width,b,p)
                assert hud.locator('.mvHeaderTools button:visible').evaluate_all("els=>els.every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1})")
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                expect(notice).to_be_hidden();expect(button).to_have_attribute('aria-expanded','false')
                if populated:
                    assert injected
                    page.evaluate('qaGacha.setup()')
                    account_before=page.evaluate("JSON.stringify(qaGacha.wallets)")
                    expect(badge).to_have_text('2');expect(badge).to_be_visible()
                    expect(button).to_have_attribute('aria-label','お知らせ · 未読 2 件')
                else:
                    expect(badge).to_be_hidden();expect(button).to_have_attribute('aria-label','お知らせ')
                button.tap();expect(notice).to_be_visible();expect(button).to_have_attribute('aria-expanded','true')
                expect(notice.locator('h2')).to_contain_text('お知らせ')
                # The legacy icon renderer may convert the bell emoji into SVG.
                # The visible header bell SVG is the actual access point.
                expect(notice.locator('.mvHomeAnnouncementsBell')).to_be_visible()
                n=notice.bounding_box();h=hud.bounding_box()
                assert n['y']>=h['y']+h['height']-1 and n['x']>=0 and n['x']+n['width']<=width+1,(width,h,n)
                assert n['y']<height and page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,n)
                assert notice.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                for selector in ['#mvHomeAnnouncements h2','#mvHomeAnnouncements p:visible']:
                    assert page.locator(selector).evaluate_all(r"""nodes=>nodes.every(e=>{
                        const fg=getComputedStyle(e).color;let bg=getComputedStyle(e).backgroundColor,n=e;
                        while(bg==='rgba(0, 0, 0, 0)'&&n.parentElement){n=n.parentElement;bg=getComputedStyle(n).backgroundColor}
                        function luminance(rgb){const v=rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]}
                        const a=luminance(fg),b=luminance(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5
                    })"""),selector
                if populated:
                    # Opening the corner alone does not mark any notice read.
                    expect(badge).to_have_text('2')
                    expect(notice.locator('details')).to_have_count(2)
                    assert notice.locator('details').evaluate_all("rows=>rows.map(e=>e.dataset.noticeId)")==['latest-maintenance','old-update']
                    expect(notice.locator('.mvHomeAnnouncementKind').first).to_have_text('メンテナンス')
                    expect(notice.locator('.mvHomeAnnouncementTitle').first).to_contain_text('<img src=x onerror=alert(1)>')
                    assert notice.locator('img,script,b').count()==0
                    for summary in notice.locator('summary').all(): assert summary.bounding_box()['height']>=44
                    summary=notice.locator('summary').first
                    summary.tap();expect(notice.locator('details').first).to_have_attribute('open','')
                    expect(notice.locator('.mvHomeAnnouncementBody').first).to_contain_text('<b>文字のまま表示</b>')
                    expect(badge).to_have_text('1')
                    assert notice.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                    summary.tap();expect(notice.locator('details').first).not_to_have_attribute('open','')
                    assert page.evaluate("JSON.stringify(qaGacha.wallets)")==account_before
                    page.screenshot(path=str(OUT/f'home-notices-populated-{width}.png'),animations='disabled')
                    # Reload restores only this account's read IDs. Other accounts
                    # get their own independent badge and storage key.
                    page.reload(wait_until='domcontentloaded');ready();page.evaluate('qaGacha.setup()')
                    expect(badge).to_have_text('1');expect(notice).to_be_hidden()
                    page.evaluate("qaGacha.switchOwner('gacha-role-b')")
                    expect(badge).to_have_text('2');expect(notice).to_be_hidden()
                    button.tap();expect(notice).to_be_visible()
                    notice.locator('summary').last.tap();expect(badge).to_have_text('1')
                    page.evaluate("qaGacha.switchOwner('gacha-role-a')")
                    expect(notice).to_be_hidden();expect(badge).to_have_text('1')
                    button.tap();expect(notice).to_be_visible()
                    notice.locator('summary').last.tap();expect(badge).to_be_hidden()
                    # A and B have distinct IDs; no guest storage or wallet writes.
                    assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-home-notice-read-v1:user:gacha-role-a'))")==['latest-maintenance','old-update']
                    assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-home-notice-read-v1:user:gacha-role-b'))")==['old-update']
                    assert page.evaluate("localStorage.getItem('mushiverse-home-notice-read-v1:guest')") is None
                    page.evaluate("qaGacha.switchOwner('gacha-role-b')")
                    expect(badge).to_have_text('1')
                    page.evaluate("qaGacha.switchOwner('gacha-role-a')")
                    expect(badge).to_be_hidden()
                    button.tap();expect(notice).to_be_visible()
                else:
                    expect(notice.locator('.mvHomeAnnouncementsEmpty')).to_have_text('現在、お知らせはありません。')
                    expect(notice.locator('details')).to_have_count(0)
                    assert n['height']<=130,(width,n)
                    page.screenshot(path=str(OUT/f'home-notices-empty-{width}.png'),animations='disabled')
                hud.locator('[data-mv-header-action="settings"]').tap()
                language=page.locator('#mv128Settings #globalLanguage');expect(language).to_be_visible()
                language.select_option('en')
                expect(notice.locator('h2')).to_contain_text('News')
                if populated:
                    expect(notice.locator('.mvHomeAnnouncementTitle').first).to_have_text('Fixture notice')
                else: expect(notice.locator('.mvHomeAnnouncementsEmpty')).to_have_text('There are no announcements right now.')
                language.select_option('ja')
                expect(notice.locator('h2')).to_contain_text('お知らせ')
                for tab in ('gacha','collection'):
                    page.locator(f'nav [data-tab={tab}]').tap()
                    expect(notice).to_be_hidden();expect(notice).to_have_attribute('inert','')
                    expect(button).to_be_hidden()
                page.locator('nav [data-tab=profile]').tap()
                expect(button).to_be_visible();expect(notice).to_be_hidden()
                button.tap();expect(notice).to_be_visible()
                assert page.locator('#mvHomeAnnouncements').count()==1
                assert page.locator('nav.nav button:visible').count()==4
                if populated:
                    assert page.evaluate("JSON.stringify(qaGacha.wallets)")==account_before
                    assert page.evaluate("qaGacha.actions.every(x=>x.action!=='unified_draw')")
                page.close()
            print(f'{width}x{height}: left-of-profile bell, 44px target, empty, 2→1→0 unread, reload and owner isolation, language, contrast, safe bounds, tabs and unchanged wallet verified.')
        browser.close()
print('PASS: actual Home notices in six isolated mobile cases; no live account, publishing or production requests.')
