import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('battle soundtrack ignores unrelated screen ambience preference',()=>{
 const start=html.indexOf('function syncMusic(){');
 const end=html.indexOf('function playCue(',start);
 const body=html.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.doesNotMatch(body,/mushiverse-screen-ambience/);
 assert.match(body,/soundEnabled&&soundReady/);
 assert.match(body,/soundVolume\(\)>0/);
});
