"""Real mobile battle entry and story stage 19, paginated server fixture only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from os import environ
from playwright.sync_api import sync_playwright, expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
MOCK="""async()=>{
 qaGacha.setup();
 const {STORY_STAGES}=await import('/js/story-mode.mjs');
 const owner=qaGacha.owner;
 const card=window.mushiverseGachaCatalogue.find(c=>c[1]==='SSR');
 const store={coins:1500,cards:[{name:card[0],rarity:card[1]}],storyProgress:{cleared:STORY_STAGES.slice(0,18).map(s=>s.id),settled:[]}};
 localStorage.setItem('mushiverse-v77-game:user:'+owner,JSON.stringify(store));
 localStorage.setItem('mushiverse-solo-growth-v1:user:'+owner,JSON.stringify({xp:3900}));
 localStorage.setItem('mushiverse-solo-tutorial-v1:user:'+owner,'done');
 localStorage.setItem('mushiverse-solo-tutorial-v1:user:gacha-role-b','done');
 localStorage.setItem('mushiverse-v77-game:user:gacha-role-b',JSON.stringify({coins:19,cards:store.cards}));
 const common=Array.from({length:50},(_,i)=>({draw_id:'f1111111-2222-4333-8444-'+String(i+1).padStart(12,'0'),draw_count:1,coins_spent:50,results:[{card_id:1,rarity:'N'}],created_at:'2026-12-29T09:00:00Z'}));
 const older={draw_id:'f2222222-2222-4333-8444-555555555555',draw_count:1,coins_spent:50,results:[{card_id:101,rarity:'LR',edition:1}],created_at:'2026-12-28T09:00:00Z'};
 const old=window.db.functions.invoke;const calls=[];
 window.qaAlba={calls,stage:STORY_STAGES[18].id,original:JSON.stringify(store)};
 window.db.functions.invoke=async(service,opts)=>{
  if(service!=='paid-gacha-wallet'||opts.body.action!=='unified_status')return old(service,opts);
  const page=opts.body.page??0, owner=qaGacha.owner;calls.push({owner,page});
  const draws=owner==='gacha-role-a'?(page===0?common:page===1?[older]:[]):[];
  return {data:{ok:true,page,draws,has_more:owner==='gacha-role-a'&&page===0,balance:24,free_balance:24,paid_balance:0,paid_draws_enabled:true,draws_enabled:true}};
 };
 document.dispatchEvent(new Event('mushiverse:profile-account'));
 document.dispatchEvent(new Event('mushiverse:shop-closed'));
}"""
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(390,844),(428,926)]:
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,reduced_motion='reduce')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');")
            page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("window.mushiverseGachaCatalogue?.length===400&&typeof window.mushiverseOpenStoryBattle==='function'&&typeof window.mushiverseResolveDuelSeraph==='function'&&(!(typeof authRestorePending!=='undefined'&&authRestorePending))")
            page.evaluate(MOCK)
            # Wait for exact current-account page 0 without fetching older cards manually.
            page.wait_for_function("qaAlba.calls.some(x=>x.owner==='gacha-role-a'&&x.page===0)&&window.mushiverseDuelCardCounts().size===1")
            assert page.evaluate('window.mushiverseHasDuelSeraph()') is False
            page.evaluate('window.mushiverseOpenStoryBattle(qaAlba.stage)')
            d=page.locator('.mvBattleV1Dialog');expect(d).to_be_visible()
            d.locator('.soloRosterRow').first.tap()
            expect(d.locator('.soloStoryInfo')).to_contain_text('19/100')
            expect(d.locator('.soloAssist input')).to_be_visible(timeout=12000)
            assert page.evaluate("qaAlba.calls.some(x=>x.owner==='gacha-role-a'&&x.page===1)")
            d.locator('.soloAssist input').check()
            expect(d.locator('.soloAssist input')).to_be_checked()
            assert page.evaluate("window.mushiverseHasDuelSeraph()")
            d.locator('.mvBattleV1Top button').last.tap();expect(d).not_to_be_visible()
            # Normal battle still exposes the same verified proof after the page-0 wallet refresh.
            page.evaluate("document.dispatchEvent(new Event('mushiverse:shop-closed'))")
            page.locator('#mvBattleNav').tap();expect(d).to_be_visible()
            d.locator('.soloRosterRow').first.tap();expect(d.locator('.soloAssist input')).to_be_visible()
            d.locator('.mvBattleV1Top button').last.tap();expect(d).not_to_be_visible()
            assert page.evaluate("(()=>{const a=JSON.parse(localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')),b=JSON.parse(qaAlba.original);return a.coins===b.coins&&JSON.stringify(a.cards)===JSON.stringify(b.cards)&&JSON.stringify(a.storyProgress)===JSON.stringify(b.storyProgress)})()")
            # Switch account: old owner's verified proof cannot carry forward.
            page.evaluate("qaGacha.switchOwner('gacha-role-b')")
            page.wait_for_function("qaAlba.calls.some(x=>x.owner==='gacha-role-b')&&!window.mushiverseHasDuelSeraph()")
            page.locator('#mvBattleNav').tap();expect(d).to_be_visible()
            d.locator('.soloRosterRow').first.tap();expect(d.locator('.soloAssist input')).to_have_count(0)
            assert page.evaluate("qaGacha.actions.every(a=>!['unified_draw','unified_receipt','starter_claim','claim_earned_bonus'].includes(a.action))")
            page.close()
        browser.close()
print('PASS story 19 and normal battle, archived page-1 LR proof, refresh, owner switch, no card/coin mutations.')
