"""Read-only card render proof using browser-only fixture account (never production)."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
OUT=Path("card-reference-proof");OUT.mkdir(exist_ok=True)
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for width,height in ((320,568),(390,844),(428,926)):
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("mushiverseClassicCards?.length===100&&window.mushiverseArchivedCards?.length===100&&window.mushiverseOriginalCards?.length===200&& typeof window.mushiverseSoloCardPanel==='function'&&typeof window.mushiverseBattle?.ratings==='function'")
            page.evaluate("""()=>{qaGacha.setup();const key='mushiverse-v77-game:user:gacha-role-a';const s=JSON.parse(localStorage.getItem(key));const c=mushiverseClassicCards[0];s.cards=[{id:c.id,name:c.name,rarity:c.rarity}];localStorage.setItem(key,JSON.stringify(s));document.dispatchEvent(new Event('mushiverse:profile-account'));}""")
            page.locator('nav [data-tab="collection"]').tap()
            page.locator("#mv90Search").fill("No.001")
            tile=page.locator("#mv90CardList .mv90Tile")
            expect(tile).to_have_count(1)
            expect(tile).to_have_attribute("data-card-name","紅玻璃ルーメル")
            expect(tile.locator(".mv90Tier")).to_contain_text("N")
            expect(tile).not_to_have_class(__import__("re").compile("mv90Unowned"))
            val=page.evaluate("""async()=>{const classic=mushiverseClassicCards[0],cards=[...mushiverseClassicCards,...mushiverseArchivedCards,...mushiverseOriginalCards];const ratings=mushiverseBattle.ratings(classic.name),card={name:classic.name,rarity:classic.rarity,copies:1,stats:ratings};const {HANDS}=await import('./js/battle-modes-engine.mjs');const move=mushiverseSoloMove(card);return {counts:[mushiverseClassicCards.length,mushiverseArchivedCards.length,mushiverseOriginalCards.length],uniqueIds:new Set(cards.map(c=>c.id)).size,uniqueNames:new Set(cards.map(c=>c.name)).size,id:classic.id,name:classic.name,rarity:classic.rarity,photo:classic.photo,ratings,trait:move.key,mappedHand:HANDS[move.key],stats:mushiverseSoloStats(card),move:move.name}}""")
            assert val["counts"]==[100,100,200] and val["uniqueIds"]==400 and val["uniqueNames"]==400,val
            assert val["id"]=="mv-classic-001" and val["name"]=="紅玻璃ルーメル" and val["rarity"]=="N"
            assert val["ratings"]==[3,6,9] and val["trait"]==2 and val["mappedHand"]=="paper",val
            assert val["stats"]=={"hp":96,"attack":18,"defense":14,"level":1,"power":130},val
            assert val["move"]=="紅玻璃ルーメル・紅蓮クラッシュ・ファング",val
            before=page.evaluate("""()=>({a:localStorage.getItem('mushiverse-v77-game:user:gacha-role-a'),b:localStorage.getItem('mushiverse-v77-game:user:gacha-role-b'),wallets:JSON.stringify(qaGacha.wallets)})""")
            tile.tap()
            detail=page.locator("#mv90Dialog")
            expect(detail).to_be_visible();expect(detail.locator("h2")).to_have_text("紅玻璃ルーメル")
            expect(detail.locator("#mv90DialogSummary")).to_contain_text("No.001")
            expect(detail.locator(".mv90ArtZoom")).to_have_attribute("data-owned","true")
            img=detail.locator(".mv90ArtZoom img")
            expect(img).to_be_visible()
            page.wait_for_function("""()=>{const e=document.querySelector('#mv90Dialog .mv90ArtZoom img');return e?.complete&&e.naturalWidth>0&&e.naturalHeight>0&&e.currentSrc.endsWith('/assets/cards/classic/mv-classic-001.webp')}""")
            proof=img.evaluate("e=>({source:e.currentSrc,width:e.naturalWidth,height:e.naturalHeight})")
            for value in ("HP 96","攻撃 18","防御 14","130","紅玻璃ルーメル・紅蓮クラッシュ・ファング"):
                expect(detail.locator(".soloCollectionPanel")).to_contain_text(value)
            # The existing preferred-hand mapping is derived, not a new visual field.
            page.screenshot(path=str(OUT/f"No001-{width}.png"),animations="disabled")
            detail.locator(".mv90Close").tap();expect(detail).not_to_be_visible()
            after=page.evaluate("""()=>({a:localStorage.getItem('mushiverse-v77-game:user:gacha-role-a'),b:localStorage.getItem('mushiverse-v77-game:user:gacha-role-b'),wallets:JSON.stringify(qaGacha.wallets)})""")
            assert before==after,(before,after)
            assert not page.evaluate("qaGacha.actions.some(a=>a.action==='unified_draw')"),"Draw must not take place"
            assert not errors,errors
            print(f"No001 {width}x{height} rendering verified {val} image={proof} inventory unchanged")
            page.close()
        browser.close()
