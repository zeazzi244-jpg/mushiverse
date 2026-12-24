import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
test('HP bars drain gradually, with numeric values interpolated',()=>{
 assert.match(page,/transition:width \.95s cubic-bezier/);
 assert.match(page,/displayedHp=\[100,100\]/);
 assert.match(page,/displayedHp\[i\]=from\+\(target-from\)\*eased/);
});
test('HP reset is instant and animation can be cancelled',()=>{
 assert.match(page,/render\(\{instant:true\}\)/);
 assert.match(page,/cancelAnimationFrame\(hpFrames\[i\]\)/);
 assert.match(page,/prefers-reduced-motion: reduce/);
});
test('KO resolution waits until HP drain finishes',()=>{
 assert.match(page,/\},1050\)\}/);
});
