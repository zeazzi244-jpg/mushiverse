"""Real gacha entry: opt-in collection ranking, tie display, owner and child-mode isolation.
All network is intercepted or blocked. No production records or wallet writes.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
MOCK = """()=>{
 const qa=window.qaRank={rows:[
  {user_id:'public-fixture-a',display_name:'公開テストA',catalogue_unique_species:320,catalogue_total_species:400},
  {user_id:'public-fixture-b',display_name:'公開テストB',catalogue_unique_species:320,catalogue_total_species:400},
  {user_id:'public-fixture-c',display_name:'公開テストC',catalogue_unique_species:120,catalogue_total_species:400},
  {user_id:'old-fixture',display_name:'旧集計',catalogue_unique_species:100,catalogue_total_species:100}
 ],reads:[],writes:[],fail:false};
 let ownerA=qaGacha.owner;
 const cards=window.mushiverseGachaCatalogue.slice(0,4).map(([name,rarity],index)=>({id:index+1,name,rarity}));
 localStorage.setItem('mushiverse-v77-game:user:'+ownerA,JSON.stringify({coins:1500,cards:[cards[0],cards[1],cards[1],cards[2],{name:'fixture-not-in-catalogue'}]}));
 localStorage.setItem('mushiverse-v77-game:user:gacha-role-b',JSON.stringify({coins:19,cards:[cards[3]]}));
 const guest=()=>localStorage.getItem('mushiverse-v77-game:guest');
 localStorage.setItem('mushiverse-v77-game:guest',JSON.stringify({coins:0,cards:[]}));
 window.db.from=table=>{
   const criteria={};let action='select';
   const chain={
    select(){return this},eq(k,v){criteria[k]=v;return this},order(){return this},in(){return this},is(){return this},
    limit(n){if(table!=='gacha_collection_leaderboard')return Promise.resolve({data:[]});
      qa.reads.push({owner:window.user?.id??null,criteria:{...criteria}});
      if(qa.fail)return Promise.resolve({data:null,error:{message:'fixture failure'}});
      return Promise.resolve({data:qa.rows.filter(x=>x.catalogue_total_species===criteria.catalogue_total_species).slice(0,n)});},
    maybeSingle(){return Promise.resolve({data:null})},
    upsert(row){if(table==='gacha_collection_leaderboard')qa.writes.push({action:'upsert',row});return Promise.resolve({})},
    update(row){if(table==='gacha_collection_leaderboard')qa.writes.push({action:'update',row});return this;},
    delete(){action='delete';return this;},
    insert(row){if(table==='gacha_collection_leaderboard')qa.writes.push({action:'insert',row});return Promise.resolve({})},
    then(resolve){if(table==='gacha_collection_leaderboard'&&action==='delete')qa.writes.push({action:'delete',owner:criteria.user_id});return Promise.resolve({data:[]}).then(resolve)}
   };return chain;
 };
 document.dispatchEvent(new Event('mushiverse:profile-account'));
}"""
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false');")
        page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("window.mushiverseGachaCatalogue?.length===400&&document.querySelector('#mv104Ranking')&&(! (typeof authRestorePending!=='undefined'&&authRestorePending))")
        page.evaluate('qaGacha.setup()')
        page.evaluate(MOCK)
        panel=page.locator('#mv104Ranking')
        expect(panel).to_have_count(1)
        page.wait_for_function("()=>{const e=document.querySelector('#mv104Ranking');return e?.parentElement?.id==='gacha'&&e.parentElement.lastElementChild===e}")
        page.locator('nav [data-tab="collection"]').tap()
        expect(panel).to_be_hidden()
        page.locator('nav [data-tab="gacha"]').tap()
        expect(panel).to_be_visible()
        expect(panel.locator('#mv104MyRate')).to_contain_text('3 / 400種類')
        expect(panel.locator('li')).to_have_count(3)
        assert panel.locator('li').evaluate_all('es=>es.map(e=>e.value)')==[1,1,3]
        expect(panel.locator('li').nth(0)).to_contain_text('320 / 400種類')
        expect(panel).not_to_contain_text('旧集計')
        assert panel.evaluate("e=>!!(document.querySelector('#mvPreDrawOdds').compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)")
        assert panel.evaluate("e=>!!(document.querySelector('.mvWoodMachine').compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)")
        for width in [320,390,428]:
            page.set_viewport_size({'width':width,'height':926})
            assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            assert panel.locator('#mv104Refresh').evaluate("e=>e.getBoundingClientRect().height>=44")
        panel.scroll_into_view_if_needed()
        Path('rarity-artifacts').mkdir(exist_ok=True)
        panel.screenshot(path='rarity-artifacts/gacha-ranking-fixture.png')
        panel.locator('#mv104Name').fill('Aから入力')
        page.evaluate("qaGacha.switchOwner('gacha-role-b')")
        expect(panel.locator('#mv104MyRate')).to_contain_text('1 / 400種類')
        expect(panel.locator('#mv104Name')).to_have_value('')
        page.evaluate("()=>{window.user=null;document.dispatchEvent(new Event('mushiverse:profile-account'))}")
        expect(panel.locator('#mv104MyRate')).to_contain_text('0 / 400種類')
        expect(panel.locator('#mv104Join')).to_be_disabled()
        expect(panel.locator('#mv104Leave')).to_be_disabled()
        page.evaluate('qaRank.fail=true')
        panel.locator('#mv104Refresh').tap()
        expect(panel.locator('#mv104Status')).to_contain_text('読み込めません')
        expect(panel.locator('li')).to_have_count(0)
        page.evaluate('qaRank.fail=false')
        panel.locator('#mv104Refresh').tap()
        expect(panel.locator('li')).to_have_count(3)
        assert page.evaluate("qaRank.writes.length===0"), 'navigation/auth refresh must not enroll or update'
        page.evaluate("document.body.classList.add('mv128Kids')")
        expect(panel).to_be_hidden()
        before=page.evaluate('qaRank.reads.length')
        page.evaluate("document.querySelector('#mv104Refresh').click()")
        assert page.evaluate('qaRank.reads.length')==before
        assert page.evaluate("qaRank.writes.length===0")
        assert page.evaluate("qaGacha.actions.every(a=>!['unified_draw','unified_receipt','starter_claim','claim_earned_bonus'].includes(a.action))")
        browser.close()
print('Actual gacha bottom: opt-in public rows, 400 unique cards, tie rank 1/1/3, odds before, 320/390/428, owner/guest isolation, error, kids hidden, no writes.')
