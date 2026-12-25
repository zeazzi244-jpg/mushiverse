import test from 'node:test';
import assert from 'node:assert/strict';
import {arcadeBeatTiming,arcadeBeatFrames} from '../js/battle-motion.js';

test('round presentation preserves brief reveal and unique contact, reduced-motion total stays 550ms',()=>{
 assert.deepEqual(arcadeBeatTiming({outcome:1}),{reveal:420,lunge:240,contact:480});
 assert.deepEqual(arcadeBeatTiming({outcome:-1,skillUsed:true}),{reveal:420,lunge:480,contact:720});
 assert.deepEqual(arcadeBeatTiming({outcome:0}),{reveal:380,lunge:0,contact:300});
 for(const event of [{outcome:1},{outcome:-1,skillUsed:true},{outcome:0}]){
  const q=arcadeBeatTiming(event,true);assert.equal(q.lunge,0);assert.equal(q.reveal+q.contact,550);
 }
});
test('card choreography joins lunge peak to contact start, then recoils only after contact',()=>{
 for(const direction of [-1,1])for(const special of [false,true])for(const species of ['stag','rhino','mantis','wing','charge']){
  const event={outcome:direction,skillUsed:special};
  const l=arcadeBeatFrames(direction,event,species,'lunge'),c=arcadeBeatFrames(direction,event,species,'contact');
  assert.equal(l.defender,null);
  assert.equal(l.attacker.at(-1).transform,c.attacker[0].transform);
  assert.match(l.attacker.at(-1).transform,new RegExp('translate\\('+direction*(special?32:24)+'%'));
  assert.equal(c.defender[0].offset,0);
  assert.equal(c.defender[1].offset,.19);
  assert.equal(c.attacker.at(-1).transform,c.defender.at(-1).transform);
  const ko=arcadeBeatFrames(direction,{...event,knockout:true},species,'contact');
  assert.equal(ko.defender[0].opacity,1);
  assert.equal(ko.defender.at(-1).opacity,.48);
 }
});
