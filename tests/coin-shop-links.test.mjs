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

test('merged MUSHI COIN balance is presentation only and protected on account switch',()=>{
  const node=()=>({textContent:'',hidden:false, classList:{toggle(){}},setAttribute(){},append(){}});
  const caption=node();
  const ids={mv116Paid:node(),mv116Free:node(),mv116Coins:node(),mv116CoinsPlus:node(),
    mv77Coins:{querySelector:()=>caption},mv77CoinsPlus:node()};
  const events={}; const doc={
    getElementById:id=>ids[id]||null,querySelectorAll:()=>[],createElement:node,
    body:node(),addEventListener:(n,fn)=>events[n]=fn
  };
  const window={user:{id:'a'},globalPreferredLanguage:()=> 'ja'};
  runInNewContext(links,{window,document:doc,MutationObserver:class{observe(){}}});
  const ui=window.mushiverseCoinLinks;
  ui.connect({kidMode:()=>false,open:{disabled:false},native:{}});
  ui.free(724555);
  ui.wallet('a',1000024,true);
  assert.equal(ids.mv116Paid.textContent,'ムシコイン 1,724,579');
  assert.equal(caption.textContent,'ムシコイン 1,724,579');
  assert.equal(ids.mv116Coins.hidden,true);
  assert.equal(ids.mv116Free.textContent,'');
  ui.free(724505);
  assert.equal(ids.mv116Paid.textContent,'ムシコイン 1,724,529');
  ui.wallet('a',999974,true);
  assert.equal(ids.mv116Paid.textContent,'ムシコイン 1,724,479');
  assert.equal(ui.displayTotal(Number.MAX_SAFE_INTEGER,1),null);
  assert.equal(ui.displayTotal(-1,100),null);
  window.user={id:'b'};
  events['mushiverse:profile-account']();
  assert.equal(ids.mv116Paid.hidden,true);
  assert.equal(ids.mv116Coins.hidden,false);
  assert.equal(caption.textContent,'—');
  ui.wallet('a',1000024,true); // late old-account response
  assert.equal(ids.mv116Paid.hidden,true);
  ui.free(10);
  ui.wallet('b',20,true);
  assert.equal(ids.mv116Paid.textContent,'ムシコイン 30');
  ui.wallet(null,0,true); // offline or unconfirmed
  assert.equal(ids.mv116Paid.hidden,true);
  assert.equal(ids.mv116Coins.hidden,false);
  assert.equal(caption.textContent,'端末保存分 10');
});
