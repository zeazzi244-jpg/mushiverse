import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('both sets use the same triangular hand placement, with a compact minimum tap size',()=>{
 for(const root of ['../','../www/']){
  const css=readFileSync(new URL(root+'css/battle-v1-preview.css',import.meta.url),'utf8');
  for(const [hand,col,row] of [['rock',2,1],['scissors',1,2],['paper',3,2]]){
   assert.ok(css.includes('.soloDuelHands :is([data-hand='+hand+'],[data-cpu-option='+hand+']){grid-column:'+col+' / span 2;grid-row:'+row+'}'),hand+' '+root);
  }
  assert.match(css,/\.soloDuelHands .mvBattleV1Hands,\s*\.mvBattleV1Playing .soloFoeHands\{\s*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/min-height:54px;min-width:44px/);
 }
});
