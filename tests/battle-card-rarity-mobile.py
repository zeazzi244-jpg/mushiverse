"""Offline real battle-entry and tier presentation QA; no network/wallet changes."""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from time import sleep
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

OUT = Path("rarity-artifacts")
OUT.mkdir(exist_ok=True)
CAPTURE_LOCALE = "ja" if environ.get("RARITY_CAPTURE_LOCALE","ja")=="ja" else "en"
(OUT/"capture-locale.txt").write_text("Full battle capture locale: "+CAPTURE_LOCALE+"\n",encoding="utf-8")
# Hide existing battle overlays exclusively inside the isolated inspection crops.
# The full battle screenshots immediately afterward retain the real READY/VS display.
CARD_INSPECTION_STYLE = ".soloIntro,.soloVersusBadge{visibility:hidden!important}"
COUNTS = {"N": 0, "R": 2, "SR": 4, "SSR": 6, "LR": 8}
EXPECTED_EDGES = {"N":"#92aa94","R":"#8fd6f2","SR":"#d6a0ff","SSR":"#efb954","LR":"#f8efde"}

def validate_frame(card, tier):
    expect(card).to_have_attribute("data-rarity-finish", tier)
    expect(card.locator(".soloRaritySpark")).to_have_count(COUNTS[tier])
    expect(card.locator(".soloRarityBadge")).to_have_text(tier)
    expect(card.locator(".soloRarityBadge")).to_have_attribute("aria-hidden","true")
    expect(card.locator(".soloRarityFX")).to_have_attribute("aria-hidden","true")
    assert card.evaluate("(el) => getComputedStyle(el).getPropertyValue('--rarity-edge').trim()") == EXPECTED_EDGES[tier]
    assert card.locator(".soloRarityFX").evaluate("(el) => getComputedStyle(el).pointerEvents") == "none"
    assert card.locator(".soloRarityBadge").evaluate("(el) => getComputedStyle(el).pointerEvents") == "none"

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        for tier in COUNTS:
            page=browser.new_page(viewport={"width":428,"height":926},device_scale_factor=2,is_mobile=True,has_touch=True,reduced_motion="no-preference")
            page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(url+"/") else route.abort())
            page.add_init_script(f"localStorage.setItem('mushiverse-language-v1','{CAPTURE_LOCALE}');localStorage.setItem('mushiverse-solo-tutorial-v1:user:rarity-fixture','done')")
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function' && window.mushiverseGachaCatalogue?.length>100")
            page.evaluate("""tier => {
              window.user={id:'rarity-fixture'};
              const wanted=tier==='LR'?'SSR':tier;
              const [name,rarity]=window.mushiverseGachaCatalogue.find(c=>c[1]===wanted);
              const cards=[{name,rarity}];
              localStorage.setItem('mushiverse-v77-game:user:rarity-fixture',JSON.stringify({coins:70,cards}));
              // Fixture models existing LR ownership solely for the local browser test.
              if(tier==='LR')window.mushiverseHasDuelSeraph=()=>true;
            }""",tier)
            page.clock.install()
            page.locator("#mvBattleNav").tap()
            d=page.locator(".mvBattleV1Dialog")
            expect(d).to_be_visible()
            d.locator(f'.soloRosterRow[data-rarity={"SSR" if tier=="LR" else tier}]').first.tap()
            expect(d.locator(".soloCompareCardFrame")).to_have_count(2)
            if tier=="LR":
                d.locator(".soloAssist input").check()
                expect(d.locator(".soloAssist input")).to_be_checked()
            else:
                validate_frame(d.locator(".soloCompareCardFrame").first,tier)
            page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()")+1000)/1000,timezone.utc))
            d.locator(".rpsPrimary").evaluate("e=>e.click()")
            expect(d.locator(".soloIntro")).to_have_text("READY")
            if tier=="LR":
                card=d.locator(".soloMythicCardFrame")
            else:
                page.clock.run_for(3000)
                expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
                card=d.locator('.rpsCard[data-side="player"]')
            validate_frame(card,tier)
            expect(d.locator(".rpsCard[data-art=true]")).to_have_count(2)
            expect(d.locator("canvas.rpsInsectModel")).to_have_count(0)
            page.wait_for_function("""() => {
              const focus=document.querySelector('.soloMythicCardFrame')||document.querySelector('.rpsCard[data-side="player"]');
              const art=focus?.querySelector('.mvSharedCardArt');
              const img=art?.querySelector('img');
              return img?.complete && img.naturalWidth>0 || !!art?.querySelector('svg');
            }""")
            # Save actual game render and card crop for user preview.
            card.screenshot(path=str(OUT/f"{tier}-card.png"),animations="disabled",style=CARD_INSPECTION_STYLE)
            page.screenshot(path=str(OUT/f"{tier}-battle.png"),animations="disabled")
            if tier=="SSR":
                frames=[]
                for _ in range(12):
                    card.screenshot(path=str(OUT/"_motion.png"),animations="allow",style=CARD_INSPECTION_STYLE)
                    with Image.open(OUT/"_motion.png") as frame:
                        f=frame.convert("RGB");f.thumbnail((300,450));frames.append(f.copy())
                    sleep(.18)
                frames[0].save(OUT/"SSR-actual-motion.gif",save_all=True,append_images=frames[1:],duration=200,loop=0,optimize=True)
                (OUT/"_motion.png").unlink()
            if tier=="LR":
                # LR is never a fighter and cannot change the two-card battle format.
                expect(d.locator(".rpsCard[data-rarity-finish=LR]")).to_have_count(0)
                page.clock.run_for(3000)
                expect(d.locator(".soloAssistNotice")).to_be_visible()
            else:
                # Animation preference and economy modes retain the static tier finish.
                if COUNTS[tier]:
                    spark=card.locator(".soloRaritySpark").first
                    assert spark.evaluate("(el)=>getComputedStyle(el).animationName")=="soloRarityTwinkle"
                    page.emulate_media(reduced_motion="reduce")
                    assert spark.evaluate("(el)=>getComputedStyle(el).animationName")=="none"
                    page.emulate_media(reduced_motion="no-preference")
                    for cls in ["forceReduce","mvGachaEco"]:
                        page.evaluate("cls=>document.body.classList.add(cls)",cls)
                        assert spark.evaluate("(el)=>getComputedStyle(el).animationName")=="none"
                        page.evaluate("cls=>document.body.classList.remove(cls)",cls)
                assert d.locator(".soloDuelHands").bounding_box()["y"]+d.locator(".soloDuelHands").bounding_box()["height"]<=926
                assert d.locator(".mvBattleV1Hands button").evaluate_all("bs=>bs.every(b=>b.getBoundingClientRect().width>=44 && b.getBoundingClientRect().height>=44)")
                d.locator('[data-hand="rock"]').evaluate("e=>e.click()")
                expect(d.locator("#mvBattleV1ChoiceTimer")).to_have_count(0)
                expect(d.locator(".soloCpuHand[data-revealed=true]")).to_have_count(1)
            assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:rarity-fixture')).coins===70")
            page.close()
        browser.close()

# Contact sheet uses actual rendered cards only, never a generated mockup.
sheet=Image.new("RGB",(1240,468),"#111719")
draw=ImageDraw.Draw(sheet)
fontpath="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
heading=ImageFont.truetype(fontpath,20)
small=ImageFont.truetype(fontpath,13)
for i,tier in enumerate(COUNTS):
    x=12+i*246
    draw.text((x+114,19),tier if tier!="LR" else "LR ASSIST",font=heading,fill="#e7f2e9",anchor="mm")
    with Image.open(OUT/f"{tier}-card.png") as source:
        crop=source.convert("RGB")
        crop.thumbnail((224,350))
        sheet.paste(crop,(x+(224-crop.width)//2,44+(350-crop.height)//2))
    draw.text((x+114,418),{"N":"SUBTLE","R":"SILVER BLUE","SR":"VIOLET AURA","SSR":"GOLD FOIL","LR":"WHITE PLATINUM"}[tier],font=small,fill=EXPECTED_EDGES[tier],anchor="mm")
draw.text((620,448),"ACTUAL MUSHIVERSE CARD RENDER  |  LR remains an assist",font=small,fill="#b3bbb8",anchor="mm")
sheet.save(OUT/"all-five-rarities.png")
print("Card rarity mobile QA: N/R/SR/SSR actual #mvBattleNav, LR assist, reduced motion, instant result passed.")
