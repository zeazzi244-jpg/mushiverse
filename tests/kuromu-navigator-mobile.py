"""Actual Home navigator on three iPhone widths; no remote network or real account."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

OUT=Path('rarity-artifacts');OUT.mkdir(exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false');")
            page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("document.querySelector('#mvKuromuGuide[data-bound=true]')&&document.querySelector('.mvCompactBrand')&&(!(typeof authRestorePending!=='undefined'&&authRestorePending))")
            page.locator('nav [data-tab=profile]').tap()
            guide=page.locator('#mvKuromuGuide');summary=guide.locator('summary')
            expect(guide).to_be_visible();expect(summary).to_contain_text('公式ナビゲーター')
            assert guide.count()==1
            assert page.locator('nav.nav button:visible').count()==4
            assert page.evaluate("document.getElementById('mvStoryHome').compareDocumentPosition(document.getElementById('mvKuromuGuide')) & Node.DOCUMENT_POSITION_FOLLOWING")
            expect(guide.locator('.mvKuromuBody')).to_be_hidden()
            summary.scroll_into_view_if_needed()
            page.wait_for_function("document.querySelector('.mvKuromuAvatar').naturalWidth>0")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            b=summary.bounding_box()
            assert b['height']>=44 and b['x']>=0 and b['x']+b['width']<=width+1,(width,b)
            summary.tap();expect(guide.locator('.mvKuromuBody')).to_be_visible()
            guide.locator('.mvKuromuPortrait').scroll_into_view_if_needed()
            page.wait_for_function("document.querySelector('.mvKuromuPortrait').naturalWidth>0")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert guide.locator('button').evaluate_all("els=>els.every(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth+1})")
            guide.screenshot(path=str(OUT/f'kuromu-guide-{width}.png'))
            guide.locator('[data-kuromu-go=cards]').tap()
            expect(guide).to_be_hidden()
            assert page.evaluate("document.body.dataset.screen==='collection'")
            page.locator('nav [data-tab=profile]').tap()
            expect(guide).to_be_visible();assert not guide.evaluate('e=>e.open')
            summary.tap();guide.locator('[data-kuromu-go=gacha]').tap()
            assert page.evaluate("document.body.dataset.screen==='gacha'")
            page.locator('nav [data-tab=profile]').tap()
            expect(guide).to_be_visible()
            page.close()
            print(f'KUROMU_MOBILE_PASS {width}x{height}')
        browser.close()
