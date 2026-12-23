import test from 'node:test';
import assert from 'node:assert/strict';
import {newTutorial,tutorialAction,tutorialSeen,markTutorialSeen,tutorialStorageKey} from '../js/solo-tutorial.mjs';
test('first tutorial requires a sample, winning hand and skill, incorrect hands do not advance or cost HP',()=>{
 let s=newTutorial();assert.equal(tutorialAction(s,'skill'),s);assert.equal(tutorialAction(s,'choose',9),s);
 s=tutorialAction(s,'choose',0);assert.equal(s.step,'hand');
 for(const [hand,feedback] of [['scissors','lost'],['rock','tie']]){s=tutorialAction(s,'hand',hand);assert.equal(s.step,'hand');assert.equal(s.hp,100);assert.equal(s.feedback,feedback);}
 s=tutorialAction(s,'hand','paper');assert.equal(s.step,'skill');assert.equal(s.hp,80);
 s=tutorialAction(s,'skill');assert.equal(s.step,'finish');assert.equal(s.hp,50);
 assert.equal(tutorialAction(s,'skill'),s);
});
test('dismissal/completion is account-scoped and storage-only, broken storage is safe',()=>{
 const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 assert.equal(tutorialSeen(store,'a'),false);
 assert.equal(markTutorialSeen(store,'a'),true);assert.equal(tutorialSeen(store,'a'),true);
 assert.equal(tutorialSeen(store,'b'),false);assert.equal(tutorialSeen(store,null),false);
 assert.deepEqual([...data.keys()],[tutorialStorageKey('a')]);
 const denied={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.equal(tutorialSeen(denied,'a'),false);assert.equal(markTutorialSeen(denied,'a'),false);
});
