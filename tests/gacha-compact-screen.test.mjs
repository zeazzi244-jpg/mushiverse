import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const css=readFileSync('css/adventure-ui.css','utf8');
const wallet=readFileSync('js/paid-gacha-wallet.js','utf8');
test('gacha retires the duplicate local gallery but leaves the real collection and persisted history intact',()=>{
  assert.match(html,/<div class="mvGachaRetiredGallery" hidden inert>/);
  const old=html.slice(html.indexOf('<div class="mvGachaRetiredGallery"'),html.indexOf('<p class="mv77Warn">'));
  for(const id of ['mv81Catalogue','mv77Cards','mv78History'])assert.ok(old.includes('id="'+id+'"'));
  assert.match(html,/state\.cards\.push\(\.\.\.got\)/);
  assert.match(html,/state\.history\.push\(/);
  assert.match(html,/id="mv90Gacha" role="tabpanel"/);
  assert.match(css,/#gacha \.mvGachaRetiredGallery\[hidden\]/);
  assert.match(wallet,/history\.hidden=true/);
  assert.match(wallet,/if\(list\.hidden\)return;/);
  assert.match(wallet,/const duelHistory=\(\)=>account/);
});
test('compact cabinet has controls before optional odds and audio, retains receipt recovery and store link',()=>{
  const cabinet=html.slice(html.indexOf("unit.innerHTML='<div class=\"mvWoodHeader"),html.indexOf("const clock=unit.querySelector('.mvWoodClock')"));
  assert.ok(cabinet.indexOf('class="mvWoodActions"')<cabinet.indexOf('class="mvGachaOdds"'));
  assert.ok(cabinet.indexOf('class="mvWoodActions"')<cabinet.indexOf('class="mvWoodAudio"'));
  assert.match(cabinet,/class="mvWoodCollection" hidden/);
  assert.match(cabinet,/id="mvWoodStatus" role="status"/);
  assert.match(cabinet,/class="mvWoodHandle"/);
  assert.match(wallet,/oddsMore\.append\(oddsLabel,amount,intro,odds,legacy,refreshButton,moreButton\)/);
  assert.match(wallet,/byID\('mvPaidCoinRetry'\)/);
  assert.match(html,/balance\.append\(coins\.closest\('\.mvShopBalance'\)\|\|coins\)/);
});
