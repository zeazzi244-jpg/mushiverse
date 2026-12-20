"""Mobile smoke of the bottom-nav battle entry and real five-round CPU game."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        page=browser.new_page(viewport={"width":320,"height":568},is_mobile=True,has_touch=True,reduced_motion="reduce")
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-language-v1','en')")
        page.set_default_timeout(5000)
        page.goto(url,wait_until="domcontentloaded")
        nav=page.locator("nav.nav")
        assert nav.locator("button:visible").count()==4
        battle=nav.locator("#mvBattleNav")
        assert battle.get_attribute("aria-label")=="Battle"
        battle.tap()
        dialog=page.locator("#mvDuel")
        assert dialog.get_by_role("button", name="3 vs 3", exact=True).get_attribute("aria-pressed")=="true"
        assert dialog.locator(".duelChip").count()==3
        dialog.get_by_role("button", name="5 vs 5", exact=True).tap()
        assert dialog.get_by_role("button", name="5 vs 5", exact=True).get_attribute("aria-pressed")=="true"
        assert dialog.locator(".duelChip").count()==5
        dialog.locator(".duelSaveDeck").tap()
        dialog.locator("button").first.tap()
        page.reload(wait_until="domcontentloaded")
        battle.tap()
        assert dialog.locator(".duelChip").count()==5
        assert dialog.locator('.duelModes [aria-pressed="true"]').inner_text()=='5 vs 5'
        dialog.locator("button.duelGo").tap()
        for round_number in range(1,6):
            assert dialog.locator("#mvDuelTitle").inner_text().startswith(f"{round_number}/5")
            assert dialog.locator(".duelGrid button").count()==6-round_number
            skills=dialog.locator(".duelSkills button")
            if round_number==1:
                assert skills.evaluate_all("buttons=>new Set(buttons.map(b=>b.getBoundingClientRect().top)).size===1")
                skills.last.tap()
                assert skills.last.get_attribute("aria-pressed")=="true"
            else:
                assert dialog.locator(".duelSkills button:disabled").count()==3
            dialog.locator(".duelGrid button").first.tap()
            assert dialog.locator(".duelResult").count()==1
            if round_number<5: dialog.locator("button.duelGo").tap()
        assert dialog.get_by_role("status").is_visible()
        assert dialog.get_by_role("status").evaluate("""el=>{
            const verdict=el.getBoundingClientRect(), modal=el.closest('dialog');
            return verdict.top>=modal.getBoundingClientRect().top &&
              verdict.bottom<=modal.querySelector('.duelResult').getBoundingClientRect().top &&
              modal.querySelector('.duelGo').getBoundingClientRect().bottom<=modal.getBoundingClientRect().bottom;
        }""")
        assert page.evaluate("localStorage.getItem('mv-duel-v2:guest:results')!==null")
        assert page.evaluate("localStorage.getItem('mv-duel-v2:guest:practice-xp-v1')===null")
        dialog.locator("button").first.tap()
        page.evaluate("""() => {
            window.user={id:'practice-owner'};
            const names=window.mushiverseGachaCatalogue.slice(0,5).map(([name,rarity])=>({name,rarity}));
            localStorage.setItem('mushiverse-v77-game:user:practice-owner', JSON.stringify({cards:names}));
        }""")
        battle.tap()
        assert dialog.get_by_role("button", name="3 vs 3", exact=True).get_attribute("aria-pressed")=="true"
        dialog.get_by_role("button", name="5 vs 5", exact=True).tap()
        assert dialog.locator(".duelChip").count()==5
        assert dialog.get_by_role("button", name="5 vs 5", exact=True).get_attribute("aria-pressed")=="true"
        assert dialog.locator(".duelCardProgress").first.inner_text().endswith("0/100 XP")
        dialog.locator("button.duelGo").tap()
        for round_number in range(1,6):
            dialog.locator(".duelGrid button").first.tap()
            if round_number<5: dialog.locator("button.duelGo").tap()
        assert dialog.locator(".duelEarnedXp").is_visible()
        saved=page.evaluate("JSON.parse(localStorage.getItem('mv-duel-v2:user:practice-owner:practice-xp-v1'))")
        assert len(saved)==5 and all(x in (10,15,30) for x in saved.values()),saved
        dialog.locator("button").first.tap()
        battle.tap()
        assert not dialog.locator(".duelCardProgress").first.inner_text().endswith(" 0/100 XP")
        dialog.locator(".duelHistory summary").tap()
        assert dialog.locator(".duelHistory p").count()==1
        assert "5 vs 5" in dialog.locator(".duelHistory p").inner_text()
        dialog.locator("button").first.tap()
        page.evaluate('''() => {
            const key='mv-duel-v2:user:practice-owner:practice-xp-v1';
            const xp=JSON.parse(localStorage.getItem(key));
            const [first,second]=Object.keys(xp);
            xp[first]=900;
            xp[second]=1900;
            localStorage.setItem(key,JSON.stringify(xp));
        }''')
        battle.tap()
        assert dialog.locator('[data-growth-form="1"] .duelGrowthForm').inner_text()=="Evolved"
        assert dialog.locator('[data-growth-form="2"] .duelGrowthForm').inner_text()=="Awakened"
        dialog.locator("button").first.tap()
        # Authenticated status fixture only. No real purchase, draw or award.
        page.evaluate("""() => {
            window.user={id:'receipt-owner'};
            window.walletCalls=[];
            const ready=new Promise(resolve=>{window.showReceipts=resolve});
            localStorage.setItem('mv-duel-v2:user:receipt-owner:deck',JSON.stringify([
              '創世の白蝶・アルバセラフ',window.mushiverseClassicCards[11].name,window.mushiverseClassicCards[0].name
            ]));
            window.db={
              auth:{getSession:async()=>({data:{session:{access_token:'fixture',user:window.user}}})},
              functions:{invoke:async(service,{body})=>{
                if(service!=='paid-gacha-wallet')return {error:'offline'};
                walletCalls.push(body.action);
                if(body.action!=='unified_status')return {error:'unsupported'};
                await ready;
                const draws=[{draw_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',results:[
                  {card_id:12,rarity:'SR'},{card_id:101,rarity:'LR',edition:1}]}];
                return {data:{ok:true,draws,balance:0,paid_balance:0,free_balance:0,draws_enabled:false}};
              }}
            };
            document.dispatchEvent(new Event('mushiverse:profile-account'));
        }""")
        battle.tap()
        assert dialog.locator('.duelCard [data-card-rarity="LR"]').count()==0
        page.evaluate('window.showReceipts()')
        page.wait_for_function("window.mushiverseHasDuelSeraph?.()===true")
        assert dialog.locator(".duelCardProgress").count()==2
        assert 'アルバセラフ' in dialog.locator(".duelChip").first.inner_text()
        assert dialog.locator('.duelCard [data-card-rarity="LR"]').count()==1
        assert dialog.locator('.duelCard [data-card-rarity="SR"]').count()==1
        assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:receipt-owner')===null || !JSON.parse(localStorage.getItem('mushiverse-v77-game:user:receipt-owner')).cards?.length")
        assert page.evaluate("walletCalls.every(action=>['unified_status','legendary_status'].includes(action))")
        page.evaluate("""() => {
            window.user=null;
            document.dispatchEvent(new Event('mushiverse:profile-account'));
        }""")
        assert not dialog.is_visible()
        battle.tap()
        assert dialog.locator('.duelCard [data-card-rarity="LR"]').count()==0
        assert dialog.locator(".duelCardProgress").count()==0
        browser.close()
    server.shutdown()
print("Four-button navigation, five-round CPU play and owned-card XP persistence passed at 320px")
