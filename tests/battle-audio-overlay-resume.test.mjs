import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('opening training or card selection stops audio, returning to an existing battle resumes it',()=>{
 const start=html.indexOf('function setView(view){');
 const end=html.indexOf('function setTraining(',start);
 assert.ok(start>=0&&end>start);
 const view=html.slice(start,end);
 assert.match(view,/if\(trainingOpen\|\|selectionOpen\)\{?stopSound\(\)/);
 assert.match(view,/else\s*\{?if\(hasBattle\)syncMusic\(\)/);
});
