import test from 'node:test';
import assert from 'node:assert/strict';
import {newTutorial,tutorialAction,tutorialSeen,markTutorialSeen,completeTutorial,tutorialStorageKey,createTutorialPreview} from '../js/solo-tutorial.mjs';

test('tutorial teaches a winning hand before special move and finish',()=>{
 let state=newTutorial();
 assert.equal(state.step,'choose');
 state=tutorialAction(state,'choose',0);
 assert.equal(state.step,'hand');
 state=tutorialAction(state,'hand','rock');
 assert.equal(state.feedback,'tie');
 assert.equal(state.step,'hand');
 state=tutorialAction(state,'hand','scissors');
 assert.equal(state.feedback,'lost');
 assert.equal(state.step,'hand');
 state=tutorialAction(state,'hand','paper');
 assert.equal(state.step,'skill');
 state=tutorialAction(state,'skill');
 assert.equal(state.step,'finish');
});
test('tutorial completion marker is scoped per account and never writes coins',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 assert.equal(tutorialSeen(storage,'player-a'),false);
 assert.equal(markTutorialSeen(storage,'player-a'),true);
 assert.equal(tutorialSeen(storage,'player-a'),true);
 assert.equal(tutorialSeen(storage,'player-b'),false);
 assert.notEqual(tutorialStorageKey('player-a'),tutorialStorageKey('player-b'));
 assert.equal(values.size,1);
});
test('invalid card selection and invalid hand cannot advance the tutorial',()=>{
 const initial=newTutorial();
 assert.deepEqual(tutorialAction(initial,'choose',-1),initial);
 assert.deepEqual(tutorialAction(initial,'choose',2),initial);
 const hand=tutorialAction(initial,'choose',1);
 assert.deepEqual(tutorialAction(hand,'hand','invalid'),hand);
 assert.deepEqual(tutorialAction(hand,'skill'),hand);
});

test('practice finish leads to optional invite and skipping never awards coins',()=>{
 let state=newTutorial();
 state=tutorialAction(state,'choose',0);
 state=tutorialAction(state,'hand','paper');
 state=tutorialAction(state,'skill');
 assert.equal(state.step,'finish');
 state=tutorialAction(state,'continue');
 assert.equal(state.step,'invite');
 assert.deepEqual(tutorialAction(state,'submit','   '),state);
 state=tutorialAction(state,'skip');
 assert.equal(state.step,'done');
 assert.equal(state.feedback,'skipped');
 assert.equal(Object.hasOwn(state,'coins'),false);
 assert.deepEqual(tutorialAction(state,'skip'),state);
});

test('referral submission waits for trusted server result and never creates client rewards',()=>{
 let state=newTutorial();
 state=tutorialAction(state,'choose',1);
 state=tutorialAction(state,'hand','paper');
 state=tutorialAction(state,'skill');
 state=tutorialAction(state,'continue');
 state=tutorialAction(state,'submit','FRIEND-2026');
 assert.equal(state.step,'invite-pending');
 assert.deepEqual(tutorialAction(state,'verified',false),state);
 assert.deepEqual(tutorialAction(state,'verified','true'),state);
 state=tutorialAction(state,'rejected');
 assert.equal(state.step,'invite');
 state=tutorialAction(state,'submit','FRIEND-2026');
 state=tutorialAction(state,'verified',true);
 assert.equal(state.step,'done');
 assert.equal(state.feedback,'verified');
 assert.equal(Object.hasOwn(state,'coins'),false);
});

test('cannot persist tutorial completion before the user finishes or skips invite',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 let state=newTutorial();
 assert.equal(completeTutorial(storage,'player',state),false);
 state=tutorialAction(state,'choose',0);
 state=tutorialAction(state,'hand','paper');
 state=tutorialAction(state,'skill');
 assert.equal(completeTutorial(storage,'player',state),false);
 state=tutorialAction(state,'continue');
 assert.equal(completeTutorial(storage,'player',state),false);
 state=tutorialAction(state,'submit','REF');
 assert.equal(completeTutorial(storage,'player',state),false);
 assert.equal(tutorialSeen(storage,'player'),false);
 state=tutorialAction(state,'skip');
 assert.equal(completeTutorial(storage,'player',state),true);
 assert.equal(tutorialSeen(storage,'player'),true);
 assert.equal(values.size,1);
});

test('developer replay resets independently without touching account rewards or completion',()=>{
 const preview=createTutorialPreview();
 const original=preview.snapshot();
 assert.equal(original.step,'choose');
 assert.equal(preview.dispatch('choose',0).step,'hand');
 assert.equal(preview.dispatch('hand','paper').step,'skill');
 assert.equal(preview.dispatch('skill').step,'finish');
 assert.equal(preview.dispatch('continue').step,'invite');
 assert.equal(preview.dispatch('skip').step,'done');
 const fresh=preview.restart();
 assert.equal(fresh.step,'choose');
 assert.deepEqual(fresh,original);
 assert.equal(Object.hasOwn(fresh,'coins'),false);
 assert.equal(Object.hasOwn(fresh,'cardId'),false);
});
