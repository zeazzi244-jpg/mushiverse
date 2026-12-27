"""Approved card-face proof, all 400 real assets and settled duplicate stats.
Local HTTP fixture only. No production requests, purchases or user mutations."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
OUT=Path("card-front-artifacts");OUT.mkdir(exist_ok=True)
A='gacha-role-a';B='gacha-role-b'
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
            page.wait_for_function("mushiverseClassicCards?.length===100&&window.mushiverseArchivedCards?.length===100&&window.mushiverseOriginalCards?.length===200&&typeof window.mushiverseCardFront==='function'&&typeof window.mushiverseBattle?.ratings==='function'")
            page.evaluate("""()=>{qaGacha.setup();const key='mushiverse-v77-game:user:gacha-role-a';const s=JSON.parse(localStorage.getItem(key));const c=mushiverseClassicCards[0];s.cards=[{id:c.id,name:c.name,rarity:c.rarity}];localStorage.setItem(key,JSON.stringify(s));document.dispatchEvent(new Event('mushiverse:profile-account'));}""")
            page.locator('nav [data-tab="collection"]').tap()
            page.locator("#mv90Search").fill("No.001")
            tile=page.locator("#mv90CardList .mv90Tile")
            expect(tile).to_have_count(1)
            expect(tile).to_have_attribute("data-card-name","紅玻璃ルーメル")
            expect(tile.locator(".mvCardFace")).to_have_attribute("data-level","1")
            expect(tile.locator(".mvCardFaceHand")).to_have_attribute("data-preferred-hand","paper")
            detail=page.locator("#mv90Dialog")
            tile.tap();expect(detail).to_be_visible()
            expect(detail.locator("h2")).to_have_text("紅玻璃ルーメル")
            expect(detail.locator(".mvCardFaceTier")).to_have_text("N")
            expect(detail.locator(".mvCardFaceHand")).to_contain_text("パー")
            for value in ("HP 96","攻撃 18","防御 14","130","紅玻璃ルーメル・紅蓮クラッシュ・ファング"):
                expect(detail.locator(".soloCollectionPanel")).to_contain_text(value)
            page.wait_for_function("""()=>{const e=document.querySelector('#mv90Dialog .mv90ArtZoom img');return e?.complete&&e.naturalWidth===480&&e.naturalHeight===720&&e.currentSrc.endsWith('/assets/cards/classic/mv-classic-001.webp')}""")
            assert detail.locator(".mvSharedCardArt").evaluate("e=>getComputedStyle(e,\'::after\').display===\'none\'"),"legacy double rarity badge must not appear on the new front"
            art=detail.locator(".mv90ArtZoom")
            before=art.bounding_box()["width"]
            detail.locator(".mvCardFace").screenshot(path=str(OUT/f"No001-detail-{width}.png"),animations="disabled")
            art.tap();expect(art).to_have_attribute("aria-pressed","true")
            assert art.bounding_box()["width"]>before+20,(width,before,art.bounding_box())
            art.tap();expect(art).to_have_attribute("aria-pressed","false")
            assert abs(art.bounding_box()["width"]-before)<1.5
            detail.locator(".mv90Close").tap();expect(detail).not_to_be_visible()
            page.evaluate("""()=>{const key='mushiverse-v77-game:user:gacha-role-a',s=JSON.parse(localStorage.getItem(key));s.cards=Array.from({length:30},()=>({...s.cards[0]}));localStorage.setItem(key,JSON.stringify(s));document.dispatchEvent(new Event('mushiverse:gacha-drawn'));}""")
            expect(tile.locator(".mvCardFace")).to_have_attribute("data-level","30")
            expected=page.evaluate("""()=>{const c=mushiverseClassicCards[0];return mushiverseSoloStats({name:c.name,rarity:c.rarity,copies:30,stats:mushiverseBattle.ratings(c.name)})}""")
            assert expected["hp"]!=96 or expected["attack"]!=18 or expected["defense"]!=14
            tile.tap();expect(detail.locator(".mvCardFace")).to_have_attribute("data-level","30")
            for label,key in (("HP","hp"),("攻撃","attack"),("防御","defense")):
                expect(detail.locator(".soloCollectionPanel")).to_contain_text(label+" "+str(expected[key]))
            detail.locator(".mv90Close").tap()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            if width==428:
                # Actual catalogue renderer: all 400 existing IDs, names, images,
                # three hand types, current move/stat formulas and tier frames.
                all_results=[]
                for start in range(0,400,12):
                    batch=page.evaluate("""async(start)=>{
                      const cards=[...mushiverseClassicCards,...mushiverseArchivedCards,...mushiverseOriginalCards];
                      const {HANDS}=await import('./js/battle-modes-engine.mjs');
                      return Promise.all(cards.slice(start,start+12).map(async(c)=>{
                        const spec={name:c.name,rarity:c.rarity,copies:1,stats:mushiverseBattle.ratings(c.name)};
                        const art=mushiverseCardArt(c.name,c.rarity,true),title=document.createElement('span'),tier=document.createElement('span');
                        title.textContent=c.name;tier.textContent=c.rarity;
                        const face=mushiverseCardFront(spec,'ja',{art,title,tier,compact:true});
                        const img=face.querySelector('.mvSharedCardArt img');
                        if(!img)throw Error('Missing existing image '+c.id);
                        await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('decode timeout '+c.id)),10000))]);
                        const m=mushiverseSoloMove(spec),v=mushiverseSoloStats(spec),s=face.querySelectorAll('.mvCardFaceStat b');
                        if(img.currentSrc!==new URL(c.photo||c.image,document.baseURI).href||img.naturalWidth<=0||img.naturalHeight<=0)throw Error('Image mismatch '+c.id+' '+img.currentSrc);
                        if(face.dataset.cardName!==c.name||face.dataset.cardRarity!==c.rarity||face.querySelector('.mvCardFaceHand')?.dataset.preferredHand!==HANDS[m.key]||Array.from(s).map(e=>Number(e.textContent)).join(',')!==[v.hp,v.attack,v.defense].join(',')||face.querySelector('.mvCardFacePower b').textContent!==String(v.power)||face.querySelector('.mvCardFaceSpecial strong').textContent!==m.name)throw Error('Face mismatch '+c.id);
                        return {id:c.id,name:c.name,rarity:c.rarity,hand:HANDS[m.key],image:img.currentSrc};
                      }));
                    }""",start)
                    all_results.extend(batch)
                assert len(all_results)==len({c["id"] for c in all_results})==len({c["name"] for c in all_results})==400
                assert {c["hand"] for c in all_results}=={"rock","scissors","paper"}
                print("400/400 exact live artwork decoded; 400/400 front names/rarities/hands/stats/special moves verified")
                page.evaluate("""()=>{const key='mushiverse-v77-game:user:gacha-role-a',s=JSON.parse(localStorage.getItem(key));for(const rarity of ['R','SR','SSR']){const c=mushiverseClassicCards.find(c=>c.rarity===rarity);s.cards.push({name:c.name,id:c.id,rarity:c.rarity});}localStorage.setItem(key,JSON.stringify(s));document.dispatchEvent(new Event('mushiverse:gacha-drawn'));}""")
                for tier in ("R","SR","SSR"):
                    name=next(c["name"] for c in all_results if c["rarity"]==tier)
                    page.locator("#mv90Search").fill(name)
                    page.locator("#mv90CardList .mv90Tile").filter(has_text=name).first.tap()
                    expect(detail.locator(".mvCardFace")).to_have_attribute("data-card-rarity",tier)
                    detail.locator(".mvCardFace").screenshot(path=str(OUT/f"sample-{tier}.png"),animations="disabled")
                    detail.locator(".mv90Close").tap()
                # Actual settled server draw, same card as an existing local
                # 30-copy fixture. Verify receipt metadata and result UI, and
                # that the ledger and local wallet are never awarded twice.
                page.locator('nav [data-tab="gacha"]').tap()
                page.evaluate("qaGacha.rarity='N';qaGacha.setFunds(600,0)")
                single=page.locator("#mvPaidCoinSingle")
                expect(single).to_have_attribute("data-draw-source","shared",timeout=10000)
                local=page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")
                other=page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-b')")
                single.evaluate("e=>e.click()")
                overlay=page.locator("#mv88Reveal")
                expect(overlay).to_be_visible()
                overlay.locator(".mv88Close").evaluate("e=>e.click()")
                expect(overlay.locator(".mv88Results")).to_be_visible()
                expect(overlay.locator(".mv88Card")).to_have_attribute("data-card-copies","31")
                expect(overlay.locator(".mv88Card")).to_have_attribute("data-card-level","31")
                assert page.evaluate("qaGacha.wallets[qaGacha.owner].spent===50&&qaGacha.wallets[qaGacha.owner].history.length===1")
                assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")==local
                assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-b')")==other
                overlay.locator(".mv88Close").evaluate("e=>e.click()")
                expect(overlay).to_have_count(0)
                page.wait_for_function("mushiverseDuelCardCounts()?.get(mushiverseClassicCards[0].name)===1")
                page.locator('nav [data-tab="collection"]').tap();page.locator("#mv90Search").fill("No.001")
                expect(tile.locator(".mvCardFace")).to_have_attribute("data-level","31")
                page.evaluate("qaGacha.switchOwner('gacha-role-b')")
                expect(tile.locator(".mvCardFace")).to_have_attribute("data-copies","0")
                assert page.evaluate("localStorage.getItem('mushiverse-v77-game:user:gacha-role-a')")==local
                print("Real settled duplicate: local 30 + verified server 1 = Lv.31; one debit, no local write, account B isolated")
            assert not errors,errors
            print(f"{width}x{height}: approved No001 face, exact art/stats, zoom/recovery, duplicate Lv1→Lv30 passed")
            page.close()
        browser.close()
