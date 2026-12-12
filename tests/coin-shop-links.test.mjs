import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const links=readFileSync('www/js/coin-shop-links.js','utf8');
const bridge=readFileSync('ios/App/App/MushiverseBridgeViewController.swift','utf8');
test('balance shortcuts only invoke the existing shop button, never checkout or draws',()=>{
  assert.match(links,/entry\.open\.click\(\)/);
  assert.doesNotMatch(links,/\.purchase\(|\.openShop\(|\.invoke\(|fetch\(|localStorage|sessionStorage|accessToken/);
  assert.match(links,/link\.type = 'button'/);
  assert.match(links,/aria-haspopup/);
  assert.match(links,/entry\.kidMode\(\) \|\| entry\.open\.disabled \|\| origin/);
});

test('back and swipe dismiss announce a payload-free refresh and wallet reads status',()=>{
  assert.match(bridge,/localized\("戻る", "Back"\)/);
  assert.match(bridge,/presentationControllerDidDismiss[\s\S]*dismissShop\(\)/);
  assert.match(bridge,/notifyListeners\("shopClosed", data: \[:\]\)/);
  assert.match(links,/shopClosed[\s\S]*closed/);
  for (const file of ['paid-gacha-wallet','purchased-gacha-ui']){
    const source=readFileSync('www/js/'+file+'.js','utf8');
    const handler=source.split("addEventListener('mushiverse:shop-closed',")[1].split('});')[0];
    assert.match(handler,/refresh\(\)/);
    assert.doesNotMatch(handler,/draw\(|purchase\(/);
  }
});

test('all eight locales distinguish paid amount, holds and paused draws',()=>{
  let locale;
  const window={globalPreferredLanguage:()=>locale};
  runInNewContext(links,{window});
  const texts=new Set();
  for(locale of ['ja','ko','en','zh-Hans','zh-Hant','fr','de','es']){
    const {paidText}=window.mushiverseCoinLinks;
    const label=paidText(150,false,true);
    assert.match(label,/150/);
    assert.notEqual(paidText(150,false,false),label);
    const held=paidText(150,true,false);
    assert.match(held,/Apple/);
    texts.add(held);
  }
  assert.equal(texts.size,8);
});
