"""Real offline preparation UI A/B using exact previous stylesheet and
candidate stylesheet, with fixture-only cards and no production access."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

OUT=Path('rarity-artifacts');OUT.mkdir(exist_ok=True)
CSS=Path('www/css/battle-v1-preview.css').read_text()
MARKER='/* Compact pre-battle roster:'
assert CSS.count(MARKER)==1
BASE=CSS.split(MARKER,1)[0]

def measure(page,url,width,height,before):
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
    baseline_loaded=[]
    if before:
        def old_css(route):
            baseline_loaded.append(True)
            route.fulfill(content_type='text/css',body=BASE)
        page.route('**/css/battle-v1-preview.css*',old_css)
    page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');
       localStorage.setItem('mushiverse-screen-ambience','false');
       localStorage.setItem('mushiverse-battle-mute','true');
       localStorage.setItem('mushiverse-solo-tutorial-v1:user:prep-fixture','done');""")
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function' && window.mushiverseGachaCatalogue?.length>100")
    if before:assert baseline_loaded,'did not load exact baseline CSS'
    fixture=page.evaluate("""()=>{window.user={id:'prep-fixture'};
      const cards=window.mushiverseGachaCatalogue.filter(c=>c[1]==='SSR').slice(0,16).map(([name,rarity])=>({name,rarity}));
      if(cards.length<16)throw Error('fixture SSR count');
      localStorage.setItem('mushiverse-v77-game:user:prep-fixture',JSON.stringify({coins:70,cards}));return cards;
    }""")
    page.locator('#mvBattleNav').tap()
    d=page.locator('.mvBattleV1Dialog')
    expect(d).to_be_visible()
    roster=d.locator('.soloRoster')
    rows=d.locator('.soloRosterRow')
    expect(rows).to_have_count(12)
    expect(d.locator('.soloModeTabs button')).to_have_count(2)
    expect(d.locator('.soloStepCount')).to_have_text('1 / 3')
    expect(d.locator('.soloRosterCount')).to_have_text('1–12 / 16')
    assert d.locator('.soloRosterThumb img,.soloRosterThumb svg').count()>=12
    page.wait_for_function("""()=>Array.from(document.querySelectorAll('.soloRosterRow')).slice(0,2).every(r=>{
      const i=r.querySelector('.soloRosterThumb img');return i?.complete&&i.naturalWidth>0||!!r.querySelector('.soloRosterThumb svg')})""")
    header=d.locator('.mvBattleV1Top').bounding_box()
    first=rows.first.bounding_box()
    data={'headerY':round(header['y'],1),'firstY':round(first['y'],1),'rosterHeight':round(roster.bounding_box()['height'],1),
          'rowHeight':round(first['height'],1),'artHeight':round(d.locator('.soloRosterThumb').first.bounding_box()['height'],1)}
    if not before:
        footer=d.locator('.soloPrepNav')
        expect(footer).to_be_visible()
        expect(footer.locator('button')).to_have_count(4)
        expect(footer.locator('[data-prep-tab=battle]')).to_have_attribute('aria-current','page')
        assert footer.locator('button').evaluate_all("es=>es.map(e=>e.getAttribute('aria-label'))")==['ホーム','バトル','ガチャ','カード']
        assert footer.evaluate("e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1}")
        assert footer.locator('button').evaluate_all("es=>es.every(e=>{const b=e.getBoundingClientRect();return b.width>=44&&b.height>=44})")
        d.evaluate("e=>e.scrollTop=e.scrollHeight")
        assert d.locator('.soloTutorialReplay').bounding_box()['y']+d.locator('.soloTutorialReplay').bounding_box()['height']<=footer.bounding_box()['y']+1
        d.evaluate("e=>e.scrollTop=0")
        for target in [d.locator('.soloModeTabs button'), d.locator('.soloFilters input,.soloFilters select'),
                       rows, d.locator('.soloRosterPages button'),d.locator('.mvBattleV1Top button')]:
            assert target.evaluate_all("es=>es.every(e=>{const b=e.getBoundingClientRect();return b.width>=44&&b.height>=44})")
        assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),'horizontal overflow'
    if width==428:page.screenshot(path=str(OUT/('prep-before-428.png' if before else 'prep-after-428.png')),animations='disabled')
    if not before:
        page.screenshot(path=str(OUT/f'prep-after-{width}.png'),animations='disabled')
        # Preserve paging, sorting, search, record, tutorial and boss mode.
        next_button=d.locator('.soloRosterPages button').last
        next_button.tap();expect(rows).to_have_count(4);expect(d.locator('.soloRosterCount')).to_have_text('13–16 / 16')
        d.locator('.soloRosterPages button').first.tap();expect(rows).to_have_count(12)
        order=d.locator('.soloFilters select');order.select_option('name')
        expect(rows).to_have_count(12)
        search=d.locator('.soloFilters input')
        search.fill(fixture[0]['name']);expect(rows).to_have_count(1)
        expect(d.locator('.soloRosterCount')).to_have_text('1–1 / 1')
        expect(d.locator('.soloRosterPages button:visible')).to_have_count(0)
        search.fill('');expect(rows).to_have_count(12)
        expect(d.locator('.soloRosterPages button:visible')).to_have_count(2)
        d.locator('.soloCompactRecord summary').tap();expect(d.locator('.soloCompactRecord')).to_have_attribute('open','')
        d.locator('.soloCompactRecord summary').tap()
        expect(d.locator('.soloTutorialReplay')).to_be_visible()
        d.locator('.soloModeTabs button').last.tap();expect(d.locator('.soloModeTabs button').last).to_have_attribute('aria-pressed','true')
        d.locator('.soloModeTabs button').first.tap();expect(d.locator('.soloModeTabs button').first).to_have_attribute('aria-pressed','true')
        # Return to the same ordering and scroll position before comparison.
        order=d.locator('.soloFilters select');order.select_option('power')
    rows.first.tap()
    expect(d.locator('.soloStepCount')).to_have_text('2 / 3')
    expect(d.locator('.soloCompare')).to_have_count(2)
    expect(d.locator('.soloMatchup')).to_be_visible()
    ready=d.locator('.rpsPrimary');back=d.locator('.soloBack')
    data['readyY']=round(ready.bounding_box()['y'],1)
    assert ready.bounding_box()['height']>=44 and back.bounding_box()['height']>=44
    if width==428:page.screenshot(path=str(OUT/('compare-before-428.png' if before else 'compare-after-428.png')),animations='disabled')
    if not before:
        # Route from selected comparison; modal/audio cleanup occurs before
        # the original navigation button handles the route. Reopen cleanly.
        for tab in ('profile','gacha','collection'):
            expect(footer).to_be_visible()
            d.evaluate("e=>e.scrollTop=e.scrollHeight")
            assert back.bounding_box()['y']+back.bounding_box()['height']<=footer.bounding_box()['y']+1
            footer.locator(f'[data-prep-tab={tab}]').tap()
            expect(d).not_to_be_visible()
            page.wait_for_function("tab=>document.body.dataset.screen===tab",arg=tab)
            assert page.evaluate("()=>JSON.parse(localStorage.getItem('mushiverse-v77-game:user:prep-fixture')).coins===70")
            page.locator('#mvBattleNav').tap()
            expect(d.locator('.soloStepCount')).to_have_text('1 / 3')
            expect(footer).to_be_visible()
            rows.first.tap()
            expect(d.locator('.soloStepCount')).to_have_text('2 / 3')
        back.tap();expect(d.locator('.soloStepCount')).to_have_text('1 / 3')
        rows.first.tap();ready.tap()
        expect(footer).not_to_be_visible()
        expect(d.locator('.rpsCard[data-art=true]')).to_have_count(2)
        expect(d.locator('canvas.rpsInsectModel')).to_have_count(0)
        expect(d.locator('#mvBattleV1ChoiceTimer')).to_contain_text('10',timeout=6000)
        assert page.evaluate("""()=>JSON.parse(localStorage.getItem('mushiverse-v77-game:user:prep-fixture')).coins===70""")
    return data

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            results=[]
            for before in [True,False]:
                page=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=True,has_touch=True)
                page.set_default_timeout(10000)
                results.append(measure(page,url,width,height,before));page.close()
            old,new=results
            print(f'{width}x{height}: baseline={old}, compact={new}')
            assert new['headerY']<=old['headerY']+1
            assert new['firstY']<=old['firstY']-8
            assert new['rosterHeight']<=old['rosterHeight']*.84,(old,new)
            assert new['artHeight']>=old['artHeight']*.85,(old,new)
            assert new['readyY']<=old['readyY']+1,(old,new)
        browser.close()
print('Actual compact battle setup: three sizes, A/B geometry, 44px targets, multi-page/search/sort/boss/back/start, existing coin and 2D 1v1 10s preserved.')
