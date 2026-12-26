import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('pre-draw disclosure is before cabinet and contains all tiers and conditional LR',()=>{
 const js=read('js/pre-draw-odds.js'),html=read('index.html');
 assert.match(html,/src="js\/pre-draw-odds\.js"/);
 assert.match(js,/handle\.before\(panel\)/);assert.match(js,/pct\(79.99\)/);assert.match(js,/pct\(\.01\)/);
 assert.match(js,/data-draw-source/);assert.match(js,/mvAccountPity/);
 assert.doesNotMatch(js,/Math\.random|localStorage\.setItem|\.invoke\(|\.click\(/);
});
test('native purchase odds precede product rows, all base rates and conditional LR',()=>{
 const swift=read('ios/App/App/MushiverseCoinShopView.swift');
 assert.ok(swift.indexOf('accessibilityIdentifier("mushiversePrePurchaseOdds")')<swift.indexOf('productRow(id:'));
 for(const s of ['SSR 0.1%','SR 1.9%','R 18%','N 79.99–80%','LR 0–0.01%','3 worldwide'])assert.ok(swift.includes(s),s);
});
