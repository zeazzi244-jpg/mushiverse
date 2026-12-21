"""Offline guest HP fight with real card art, safety and motion checks."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=environ.get("CHROMIUM", "/usr/bin/chromium"),
                               args=["--no-sandbox"])
        for mode in ["no-preference", "reduce"]:
            p = b.new_page(viewport={"width":320,"height":700},is_mobile=True,has_touch=True,reduced_motion=mode)
            p.route("**/*",lambda r: r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            p.add_init_script("localStorage.setItem('mushiverse-language-v1','ja')")
            p.goto(url,wait_until="domcontentloaded")
            p.locator("#mvBattleNav").tap()
            p.evaluate("Math.random=()=>0.41")
            d=p.locator("#mvDuel")
            expect(d.get_by_role("button",name="3 vs 3",exact=True)).to_have_attribute("aria-pressed","true")
            old=p.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('mv-duel-v2:'))")
            d.locator(".duelHpOpen").tap()
            ally=d.locator(".mvHpFighter[data-side=ally]")
            enemy=d.locator(".mvHpFighter[data-side=enemy]")
            atk=d.locator("[data-hp-move=attack]")
            guard=d.locator("[data-hp-move=guard]")
            special=d.locator("[data-hp-move=special]")
            for panel in [ally,enemy]:
                expect(panel.locator(".mvHpVisual img")).to_have_count(1)
                assert panel.locator(".mvHpVisual img").evaluate("e=>e.complete && e.naturalWidth>0")
            expect(special).to_be_disabled()
            # The reduced-motion lock lasts only 125 ms per action. Observe the
            # immediate state in the same event loop turn even on a slow runner.
            pose,animation,locked=guard.evaluate("""el=>{
                el.click();
                const panel=document.querySelector('.mvHpFighter[data-side=ally]');
                return [panel.dataset.pose,getComputedStyle(panel.querySelector('.mvHpVisual')).animationName,
                  document.querySelector('[data-hp-move=attack]').disabled];
            }""")
            assert pose=="guard" and locked
            expected="mvHpGuard" if mode=="no-preference" else "none"
            assert animation==expected
            expect(atk).to_be_enabled(timeout=3000)
            hp=int(enemy.locator("progress").get_attribute("value"))
            p.evaluate("()=>{const n=document.querySelector('[data-hp-move=attack]');n.click();n.click()}")
            expect(d.locator(".mvHpLog")).to_contain_text("反撃")
            expect(atk).to_be_enabled(timeout=3000)
            assert int(enemy.locator("progress").get_attribute("value"))!=hp
            last=[3,3]
            chosen=False
            for _ in range(55):
                if d.locator(".duelResult").is_visible(): break
                if special.is_enabled():
                    pose=special.evaluate("el=>{el.click();return document.querySelector('.mvHpFighter[data-side=ally]').dataset.pose}")
                    assert pose=="special"
                    chosen=True
                else: atk.tap()
                expect(d.locator("[data-hp-move=attack]:not(:disabled), .duelResult")).to_be_visible(timeout=3000)
                counts=[int(panel.locator("small").first.inner_text().split(" ")[-1][0]) for panel in [ally,enemy]]
                assert all(x<=y for x,y in zip(counts,last))
                last=counts
            assert chosen and 0 in last and min(last)==0
            expect(d.locator(".duelResult")).to_be_visible()
            expect(d.locator(".mvHpXp")).to_contain_text("獲得経験値 · +0 XP")
            assert old==p.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('mv-duel-v2:'))")
            d.get_by_role("button",name="再戦",exact=True).tap()
            atk.tap()
            d.get_by_role("button",name="編成へ",exact=True).tap()
            expect(d.locator(".mvHpArena")).to_have_count(0)
            d.locator(".duelHpOpen").tap()
            expect(ally.locator("small").first).to_contain_text("3/3")
            expect(enemy.locator("small").first).to_contain_text("3/3")
            p.close()
print("Complete mobile guest HP fights: art, attacks, guard, counter, special, three knockouts, reduced motion, replay and no persistence.")
