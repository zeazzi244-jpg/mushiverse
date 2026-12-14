"""Run after npm run build:web with Python Playwright and local Chromium installed."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def seed_collection(page, count):
    page.evaluate("""count => {
        const cards = window.mushiverseGachaCatalogue.slice(0, count)
            .map(([name, rarity]) => ({name, rarity}));
        localStorage.setItem('mushiverse-v77-game:guest', JSON.stringify({cards}));
        document.querySelector('#mv90GachaTab').click();
    }""", count)


def verify(page):
    page.evaluate("""() => {
        document.body.dataset.screen = 'collection';
        document.querySelector('#collection').classList.remove('hide');
    }""")
    for count in (399, 400, 0):
        seed_collection(page, count)
        stats = page.locator('#mv90Stats')
        assert stats.evaluate("el => el.classList.contains('mvCatalogueComplete')") == (count == 400)
        page.locator('#mv90CardList .mv90Tile').first.click()
        profile = page.locator('#mv90Dialog details').last
        if count:
            profile.locator('summary').click()
            expect(profile.locator('p').first).to_be_visible()
        else:
            expect(page.locator('#mv90Dialog details')).to_have_count(0)
        page.locator('#mv90Dialog .mv90Close').click()
        expect(page.locator('#mv90CardList .mv90Tile').first).to_be_focused()

    seed_collection(page, 8)
    for size in (3, 5):
        page.locator('#mvDuelOpen').click()
        duel = page.locator('#mvDuel')
        if size == 5:
            duel.get_by_role('button', name='5 vs 5').click()
        expect(duel.locator('.duelChip')).to_have_count(size)
        duel.locator('.duelSettings select').select_option('3')
        duel.locator('.duelGo').click()
        for turn in range(size):
            duel.locator('button.duelCard').first.click()
            expect(duel.locator('.duelResult')).to_be_visible()
            if turn < size - 1:
                duel.locator('.duelGo').click()
        expect(duel.locator('h2[role=status]')).to_be_visible()
        duel.locator('button').first.click()
        expect(page.locator('#mvDuelOpen')).to_be_focused()


def main():
    root = Path(__file__).resolve().parents[1] / 'www'
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/'
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
            for locale, width in [('ja', 320), ('en', 375), ('de', 430)]:
                page = browser.new_page(viewport={'width': width, 'height': 750},
                                        is_mobile=True, has_touch=True, reduced_motion='reduce')
                page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
                page.goto(url)
                page.evaluate("lang => localStorage.setItem('mushiverse-language-v1', lang)", locale)
                page.evaluate("document.dispatchEvent(new Event('mushiverse:language-changed'))")
                verify(page)
                print(f'{locale} {width}px: collection, details, Master CPU and return focus passed')
                page.unroute_all(behavior='wait')
                page.close()
            browser.close()
        server.shutdown()


if __name__ == '__main__':
    main()
