import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const script=readFileSync(new URL('../js/coin-shop-links.js',import.meta.url),'utf8');

test('gacha cabinet displays authenticated unified server balance before local counter is ready',()=>{
  const caption={textContent:''};
  const cabinet={querySelector:()=>caption};
  const ids={mv77Coins:cabinet};
  const ctx={window:{user:{id:'owner-a'},globalPreferredLanguage:()=> 'ja'},document:{getElementById:id=>ids[id]||null},MutationObserver:class{},setTimeout,clearTimeout};
  runInNewContext(script,ctx);
  // The server callback can arrive before a local free() callback.
  ctx.window.mushiverseCoinLinks.wallet('owner-a',2000000,true);
  assert.match(caption.textContent,/2,000,000/);
  ctx.window.user={id:'owner-b'};
  ctx.window.mushiverseCoinLinks.wallet('owner-a',2000000,true);
  assert.equal(caption.textContent,'—');
});
