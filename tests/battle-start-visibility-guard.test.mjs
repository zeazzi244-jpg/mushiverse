import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('battle countdown must not start while the iOS webview is hidden',()=>{
 const start=battle.indexOf('function beginBattle(){');
 const end=battle.indexOf("el('beginBattle').onclick",start);
 assert.ok(start>=0&&end>start);
 const body=battle.slice(start,end);
 assert.ok(body.includes('||document.hidden)return'));
 assert.ok(body.includes("playCue('battle-start',true);syncMusic()"));
});
