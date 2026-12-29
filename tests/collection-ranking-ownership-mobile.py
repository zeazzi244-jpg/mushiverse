"""Reproduce the actual 390/395 discrepancy with device cards and verified server receipts.
No real account/network, no coin, purchase or card mutations."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from os import environ
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

MOCK="""()=>{
 const qa=window.qaRankFix={writes:[],scores:{'gacha-role-a':390},fail:false};
 const source=window.mushiverseClassicCards;
 const missing=new Set(source.slice(0,10).map(c=>c.name));
 const local=window.mushiverseGachaCatalogue.filter(([name])=>!missing.has(name)).map(([name,rarity])=>({name,rarity}));
 if(local.length!==390)throw Error('fixture needs exactly 390 distinct local names');
 local.push(local[0]); // existing duplicate is still just one species.
 const localA=JSON.stringify({coins:1500,cards:local});
 localStorage.setItem('mushiverse-v77-game:user:gacha-role-a',localA);
 localStorage.setItem('mushiverse-v77-game:user:gacha-role-b',JSON.stringify({coins:19,cards:[local[0]]}));
 qa.localA=localA;
 const results=[1,2,3,4,5,11,1,2,3,4].map(id=>({card_id:id,rarity:source[id-1].rarity}));
 const receipt={draw_id:'f1111111-2222-4333-8444-555555555555',draw_count:results.length,coins_spent:450,results,created_at:'2026-12-25T09:00:00Z'};
 qa.receipts=[receipt,receipt]; // duplicate trusted receipt IDs counted once.
 window.db.from=table=>{
  let criteria={},action='select',row;
  const chain={select(){return this},eq(k,v){criteria[k]=v;return this},order(){return this},in(){return this},is(){return this},
   limit(){return Promise.resolve({data:table==='gacha_collection_leaderboard'?Object.entries(qa.scores).map(([user_id,catalogue_unique_species])=>({user_id,display_name:'テスト',catalogue_unique_species,catalogue_total_species:400})):[]})},
   maybeSingle(){return Promise.resolve({data:table==='gacha_collection_leaderboard'&&Object.hasOwn(qa.scores,criteria.user_id)?{user_id:criteria.user_id,catalogue_unique_species:qa.scores[criteria.user_id],catalogue_total_species:400}:null})},
   update(value){action='update';row=value;return this},
   upsert(value){qa.writes.push({action:'upsert',owner:value.user_id,row:value});qa.scores[value.user_id]=value.catalogue_unique_species;return Promise.resolve({})},
   delete(){action='delete';return this},insert(){throw Error('unexpected insertion')},
   then(resolve){if(table==='gacha_collection_leaderboard'&&action==='update'){qa.writes.push({action,owner:criteria.user_id,row});if(Object.hasOwn(qa.scores,criteria.user_id))qa.scores[criteria.user_id]=row.catalogue_unique_species;}return Promise.resolve({data:[]}).then(resolve)}
  };return chain;
 };
 document.dispatchEvent(new Event('mushiverse:profile-account'));
}"""
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false');")
        page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("window.mushiverseGachaCatalogue?.length===400&&document.querySelector('#mv104Ranking')&&window.mushiverseCollectionOwnership&&(!(typeof authRestorePending!=='undefined'&&authRestorePending))")
        page.evaluate('qaGacha.setup()')
        page.evaluate(MOCK)
        page.locator('nav [data-tab="gacha"]').tap()
        panel=page.locator('#mv104Ranking')
        expect(panel.locator('#mv104MyRate')).to_contain_text('390 / 400種類')
        # Actual wallet status refresh supplies five additional server species.
        page.evaluate("qaGacha.wallets['gacha-role-a'].history=qaRankFix.receipts;document.dispatchEvent(new Event('mushiverse:shop-closed'))")
        page.wait_for_function("window.mushiverseDuelCardCounts().size===6")
        expect(panel.locator('#mv104MyRate')).to_contain_text('395 / 400種類')
        page.wait_for_function("qaRankFix.scores['gacha-role-a']===395")
        expect(panel.locator('li').first).to_contain_text('395 / 400種類')
        assert page.evaluate("qaRankFix.writes.length===1 && qaRankFix.writes[0].action==='update' && qaRankFix.writes[0].owner==='gacha-role-a'")
        page.locator('nav [data-tab="collection"]').tap()
        expect(page.locator('#mv90Stats')).to_contain_text('395 / 400')
        page.locator('nav [data-tab="profile"]').tap()
        expect(page.locator('#mv86Species')).to_have_text('395')
        # First partner projection must also be shared, but never change wallets.
        page.evaluate("""()=>{const original=window.mushiverseWithFirstPartner;window.mushiverseWithFirstPartner=cards=>{const prior=original?.(cards)??cards;const c=window.mushiverseClassicCards[5];return window.user?.id==='gacha-role-a'?[...prior,{name:c.name,rarity:c.rarity}]:prior};document.dispatchEvent(new Event('mushiverse:first-partner-changed'))}""")
        expect(page.locator('#mv86Species')).to_have_text('396')
        page.locator('nav [data-tab="gacha"]').tap()
        expect(panel.locator('#mv104MyRate')).to_contain_text('396 / 400種類')
        page.wait_for_function("qaRankFix.scores['gacha-role-a']===396")
        # A different account has no opt-in and must never get A's receipts.
        page.evaluate("qaGacha.switchOwner('gacha-role-b')")
        expect(panel.locator('#mv104MyRate')).to_contain_text('1 / 400種類')
        page.wait_for_function("window.mushiverseDuelCardCounts().size===0")
        assert page.evaluate("!Object.hasOwn(qaRankFix.scores,'gacha-role-b')")
        # Missing server data must not replace a larger previously published score.
        page.evaluate("qaGacha.blockStatus=true;qaGacha.switchOwner('gacha-role-a')")
        expect(panel.locator('#mv104MyRate')).to_contain_text('391 / 400種類')
        page.wait_for_timeout(300)
        assert page.evaluate("qaRankFix.scores['gacha-role-a']===396")
        assert page.evaluate("(()=>{const now=JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')),before=JSON.parse(qaRankFix.localA);return now.coins===before.coins&&JSON.stringify(now.cards)===JSON.stringify(before.cards)})()")
        assert page.evaluate("qaGacha.actions.every(a=>!['unified_draw','unified_receipt','starter_claim','claim_earned_bonus'].includes(a.action))")
        assert page.evaluate("qaRankFix.writes.every(w=>w.owner==='gacha-role-a'&&w.action==='update')")
        browser.close()
print('PASS 390 local→395 loaded server→396 first partner: ranking, collection, Home agree; duplicate receipt/name, no auto enrollment, no decrease on unavailable history, no card/coin mutations.')
