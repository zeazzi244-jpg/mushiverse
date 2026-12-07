import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const styles=readFileSync('www/css/winter-collection.css','utf8');
const html=readFileSync('www/index.html','utf8');

function luma(hex){
  const v=hex.match(/\w{2}/g).map(s=>Number.parseInt(s,16)/255)
    .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  return v[0]*.2126+v[1]*.7152+v[2]*.0722;
}
function contrast(a,b){
  const pair=[luma(a),luma(b)].sort((x,y)=>y-x);
  return (pair[0]+.05)/(pair[1]+.05);
}

test('the card detail keeps large controls, dynamic viewport scrolling and a visible focus outline',()=>{
  assert.match(html,/<link rel="stylesheet" href="css\/winter-collection\.css">/);
  const panel=styles.match(/#mv90Dialog \{([^{}]+)\}/)[1];
  assert.match(panel,/max-height:\s*calc\(100vh/);
  assert.match(panel,/max-height:\s*calc\(100dvh[^;]+safe-area-inset-top[^;]+safe-area-inset-bottom/);
  assert.match(panel,/overflow:\s*auto/);
  assert.match(styles,/#mv90Dialog > button \{[^}]+min-inline-size:\s*max\(44px,[^}]+min-block-size:\s*max\(44px,/);
  assert.match(styles,/#mv90Dialog > button:focus-visible \{[^}]+outline:\s*3px solid #f7e39e/);
  assert.ok(contrast('f7e39e','132d25')>=3);
  assert.ok(contrast('f4fff6','132d25')>=4.5);
  assert.ok(contrast('f4fff6','23483c')>=4.5);
});

test('all five rarity frames are static and preserve the separate unowned silhouette',()=>{
  const frames=[...styles.matchAll(/\.mv90Dialog \.mvSharedCardArt\[data-card-rarity="(N|R|SR|SSR|LR)"\] \{ --mv90-frame: #(\w{6}); \}/gu)];
  assert.deepEqual(frames.map(frame=>frame[1]),['N','R','SR','SSR','LR']);
  assert.equal(new Set(frames.map(frame=>frame[2])).size,5);
  for(const [,tier,color] of frames)assert.ok(contrast(color,'192e27')>=3,tier);
  assert.match(styles,/\.mv90ArtZoom\[data-owned="false"\][^{]+\{ filter: brightness\(0\); \}/);
  const frame=styles.match(/\.mv90Dialog \.mv90ArtZoom > \.mvSharedCardArt\[data-card-rarity\] \{([^{}]+)\}/)[1];
  assert.doesNotMatch(frame,/animation|transition/);
  assert.match(html,/art\.dataset\.owned=String\(count>0\)/);
});
