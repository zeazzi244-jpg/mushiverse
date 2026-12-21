import test from 'node:test';
import assert from 'node:assert/strict';
import {strikeFrames,IMPACT_MS,SPECIAL_IMPACT_MS,animateStrike,battleCueTiming} from '../js/battle-motion.js';

test('hit animation always finishes before the battle advances',()=>{
  assert.equal(IMPACT_MS,480);
  assert.equal(SPECIAL_IMPACT_MS,720);
  assert.ok(SPECIAL_IMPACT_MS>IMPACT_MS);
  for(const sign of [-1,1]){
    const normal=strikeFrames(sign,false),special=strikeFrames(sign,true);
    assert.equal(normal.attacker.length,3);
    assert.equal(normal.defender.length,3);
    assert.notDeepEqual(normal.attacker,special.attacker);
    assert.ok(normal.attacker[1].transform.includes(sign<0?'-16px':'16px'));
    assert.ok(special.attacker[1].transform.includes(sign<0?'-24px':'24px'));
  }
});
test('reduced motion suppresses all impact animations',()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  let calls=0;
  try{
    globalThis.document={hidden:false,body:{classList:{contains:x=>x==='mvGachaEco'}}};
    globalThis.window={matchMedia:()=>({matches:false})};
    animateStrike({animate(){calls++;}},{animate(){calls++;}},1,true);
    assert.equal(calls,0);
  }finally{
    if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  }
});
test('missing Web Animations support never interrupts battle',()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  try{
    globalThis.document={hidden:false,body:{classList:{contains:()=>false}}};
    globalThis.window={matchMedia:()=>({matches:false})};
    assert.doesNotThrow(()=>animateStrike({}, {},1,true));
    assert.doesNotThrow(()=>animateStrike({animate(){throw Error('unsupported');}},{animate(){}},1,true));
  }finally{
    if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  }
});

test('KO cue precedes verdict and both align to visual animation length',()=>{
  for(const skillUsed of [false,true]){
    const cues=battleCueTiming({skillUsed});
    const visualEnd=(skillUsed?SPECIAL_IMPACT_MS:IMPACT_MS)/1000;
    assert.ok(cues.knockout>=.12);
    assert.ok(cues.knockout<visualEnd);
    assert.ok(cues.verdict>=visualEnd);
    assert.ok(cues.verdict>cues.knockout);
  }
});
