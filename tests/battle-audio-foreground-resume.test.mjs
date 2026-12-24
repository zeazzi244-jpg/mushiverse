import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('backgrounding stops sound and foregrounding only resumes active unlocked battle',()=>{
 const start=html.indexOf("document.addEventListener?.('visibilitychange'");
 const end=html.indexOf('function cardImage(',start);
 assert.ok(start>=0&&end>start);
 const section=html.slice(start,end);
 assert.match(section,/if\(document\.hidden\)\{stopSound\(\);return;\}/);
 assert.match(section,/soundReady&&soundEnabled&&!trainingOpen&&!selectionOpen/);
 assert.match(section,/state\?\.phase!=='ready'&&!state\?\.ended\)syncMusic\(\)/);
});
