import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
test('Kuromu is bundled as one optional Home navigator, using the supplied photo',()=>{
 const html=read('www/index.html').toString();const asset=read('www/assets/navigator/kuromu-dj.jpeg');
 assert.equal((html.match(/id="mvKuromuGuide"/g)||[]).length,1);
 assert.match(html,/<details id="mvKuromuGuide" lang="ja">/);
 assert.ok(html.indexOf('id="profile"')<html.indexOf('id="mvKuromuGuide"'));
 assert.equal(asset.length,366193);
 assert.equal(createHash('sha1').update('blob '+asset.length+'\0').update(asset).digest('hex'),'d02f2a86bd20de9dfa4f5c8f0a35e08ea0024a7c');assert.equal(asset[0],255);assert.equal(asset[1],216);
 assert.deepEqual(asset,read('assets/navigator/kuromu-dj.jpeg'));
 assert.ok(html.includes('css/kuromu-navigator.css'));assert.ok(html.includes('js/kuromu-navigator.js'));
});
test('Kuromu does not read or write player state, wallet, login, audio or server',()=>{
 const source=read('js/kuromu-navigator.js').toString();
 assert.doesNotMatch(source,/localStorage|sessionStorage|indexedDB|fetch\(|supabase|navigator\.sendBeacon|Audio\(|wallet|\.rpc\(/i);
 assert.match(source,/battle:'#mvBattleNav'/);assert.match(source,/gacha:'nav \[data-tab="gacha"\]'/);
 assert.match(source,/cards:'nav \[data-tab="collection"\]'/);
});
