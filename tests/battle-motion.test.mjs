import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function setup(reduce = true) {
  const window = {matchMedia: () => ({matches: reduce})};
  const context = {window, document: {createElement: () => ({setAttribute(){},remove(){}})},setTimeout};
  vm.runInNewContext(fs.readFileSync(new URL('../js/battle-motion.js',import.meta.url),'utf8'),context);
  return window.MUSHIVERSEBattleMotion;
}
test('reduced motion applies impact without requiring animation API', async () => {
  const motion=setup(true);
  const node={classList:{add(){},remove(){}}};
  let impacts=0;
  assert.equal(await motion.animateStrike(node,node,{onImpact:()=>impacts++}),true);
  assert.equal(impacts,1);
});
test('missing fighters do not apply impact',async()=>{
  const motion=setup();
  let impacts=0;
  assert.equal(await motion.animateStrike(null,{}, {onImpact:()=>impacts++}),false);
  assert.equal(impacts,0);
});
test('motion engine exposes no balance or game mutation operations',()=>{
  const motion=setup();
  assert.deepEqual(Object.keys(motion).sort(),['animateStrike','reduced']);
});
