import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');

test('training and selection stop audio, while returning to an active battle resumes it',()=>{
 const start=html.indexOf('function setView(view){');
 const end=html.indexOf('function setTraining(',start);
 assert.ok(start>=0&&end>start,'view transition handler must exist');
 const view=html.slice(start,end);
 assert.match(view,/trainingOpen\s*=\s*view==='training'/);
 assert.match(view,/selectionOpen\s*=\s*view==='selection'/);
 assert.match(view,/if\s*\(trainingOpen\s*\|\|\s*selectionOpen\)\s*\{\s*stopSound\(\)/);
 assert.match(view,/else\s*\{\s*if\s*\(hasBattle\)\s*syncMusic\(\)/);
});
