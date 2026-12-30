"""Fixed species identity vs acquired battle power. Local browser fixture only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((390,844),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("mushiverseClassicCards?.length===100&&typeof window.mushiverseCardFront==='function'&&typeof window.mushiverseOwnedBattleCards==='function'")
            page.evaluate("""()=>{qaGacha.setup();const key='mushiverse-v77-game:user:gacha-role-a';const s=JSON.parse(localStorage.getItem(key));const c=mushiverseClassicCards[26];s.cards=Array.from({length:44},()=>({id:c.id,name:c.name,rarity:c.rarity}));localStorage.setItem(key,JSON.stringify(s));localStorage.setItem('mushiverse-solo-tutorial-v1:user:gacha-role-a','done');window.mushiverseDuelCards=()=>new Map([[c.name,'SSR']]);window.mushiverseDuelCardCounts=()=>new Map([[c.name,1]]);document.dispatchEvent(new Event('mushiverse:gacha-drawn'));}""")
            snapshot=page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")
            name=page.evaluate("mushiverseClassicCards[26].name")
            expected=page.evaluate("""name=>{const c=mushiverseOwnedBattleCards().find(x=>x.name===name);if(c.rarity!=='SSR'||c.copies!==45)throw Error('fixture invalid');return mushiverseSoloStats(c)}""",name)
            assert expected['power']==145
            page.locator('nav [data-tab="collection"]').tap()
            page.locator("#mv90Search").fill("No.027")
            tile=page.locator("#mv90CardList .mv90Tile")
            expect(tile).to_have_count(1)
            face=tile.locator(".mvCardFace")
            expect(face).to_have_attribute("data-card-rarity","N")
            expect(face).to_have_attribute("data-level","45")
            expect(face.locator(".mvCardFaceTier")).to_have_text("N")
            expect(face.locator(".mvCardFacePower b")).to_have_text("145")
            for label,key in (("HP","hp"),("攻撃","attack"),("防御","defense")):
                expect(face.locator(".soloCollectionPanel")).to_contain_text(label+" "+str(expected[key]))
            tile.tap()
            detail=page.locator("#mv90Dialog")
            expect(detail.locator(".mvCardFaceTier")).to_have_text("N")
            expect(detail.locator(".mvCardFacePower b")).to_have_text("145")
            detail.locator(".mv90Close").tap()
            page.locator("#mvBattleNav").tap()
            d=page.locator(".mvBattleV1Dialog")
            row=d.locator(".soloRosterRow").filter(has_text=name).first
            expect(row).to_have_attribute("data-rarity","N")
            expect(row.locator(".soloRosterMeta")).to_contain_text("N · Lv.45")
            expect(row.locator(".soloPower")).to_contain_text("145")
            row.tap()
            expect(d.locator(".soloCompareCardFrame").first.locator(".soloRarityBadge")).to_have_text("N")
            expect(d.locator(".soloCompare").first.locator(".soloPower")).to_contain_text("145")
            assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")==snapshot
            assert page.evaluate("name=>mushiverseOwnedBattleCards().find(x=>x.name===name).rarity",name)=="SSR"
            page.close()
        browser.close()
print("Fixed N identity plus capped N power despite historical SSR receipt, collection/detail/CPU roster and preview across 2 widths; ownership unchanged.")
