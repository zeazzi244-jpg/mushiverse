import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/home-legibility-hotfix.css', import.meta.url), 'utf8');

test('home contrast hotfix is linked from the offline app entry', () => {
  assert.match(html, /<link rel="stylesheet" href="css\/home-legibility-hotfix\.css">/);
  assert.match(html, /id="mv116Hud"/);
  assert.match(html, /id="mv116Coins"/);
  assert.match(html, /id="mv116GoGacha"/);
});

test('player HUD is in normal document flow, not a sticky overlay', () => {
  assert.match(css, /\.mv116Hud\s*\{[\s\S]*?position:relative!important/);
  assert.match(css, /top:auto!important/);
  assert.match(css, /safe-area-inset-top/);
  assert.match(css, /flex-wrap:wrap!important/);
});

test('dark surfaces and light text remain readable in home and settings', () => {
  assert.match(css, /background:#08150f!important/);
  assert.match(css, /background:#14251d!important/);
  assert.match(css, /color:#f4faf5!important/);
  assert.match(css, /#mv128Settings/);
  assert.match(css, /\.nav/);
});

test('coin counter remains visible and no wallet data is modified by styles', () => {
  assert.match(css, /\.mv116HudCoin/);
  assert.match(css, /max-width:100%!important/);
  assert.doesNotMatch(css, /localStorage|fetch\(|coin_balance|wallet_update|purchase/);
});
