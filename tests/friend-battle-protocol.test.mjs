import {test} from 'node:test';import assert from 'node:assert/strict';import {newMatch,submit,expire,view} from '../supabase/candidates/friend-battle-protocol.mjs';
const start=()=>newMatch({id:'fixture',players:['a','b'],cards:[{name:'A',rarity:'N',copies:1},{name:'B',rarity:'N',copies:1}],now:100});
test('friend duel server protocol hides opponent hand, first lock wins, immediately resolves both locks',()=>{
 let s=start();assert.equal(s.deadline,10100);
 s=submit(s,{uid:'a',turn:0,hand:'rock',now:200});assert.equal(view(s,'b').opponentSelected,true);assert.equal(view(s,'b').lastRound,null);
 assert.equal(view(s,'c'),null);assert.equal(submit(s,{uid:'c',turn:0,hand:'rock',now:201}),s);
 assert.equal(submit(s,{uid:'a',turn:0,hand:'paper',now:201}),s);
 s=submit(s,{uid:'b',turn:0,hand:'scissors',now:300});assert.equal(s.game.turn,1);assert.equal(s.game.history[0].playerHand,'rock');assert.ok(s.game.cpu[0].hp<s.game.cpu[0].maxHp);assert.equal(s.deadline,10300);
 assert.equal(submit(s,{uid:'b',turn:0,hand:'paper',now:301}),s);
});
test('friend duel uses official HP0 KO and does not generate any reward on timeout',()=>{
 let s=start();for(let now=200;now<1000&&!s.game.winner;now++){const turn=s.game.turn;s=submit(s,{uid:'a',turn,hand:'rock',now});s=submit(s,{uid:'b',turn,hand:'scissors',now})}
 assert.equal(s.game.cpu[0].hp,0);assert.equal(s.phase,'finished');assert.equal(view(s,'b').winner,'opponent');assert.equal(view(s,'a').winner,'you');assert.equal(expire(s,20000),s);
 let t=start();assert.equal(submit(t,{uid:'a',turn:0,hand:'rock',now:10100}),t);t=expire(t,10100);assert.equal(t.phase,'expired');assert.equal(t.game.winner,null);assert.equal(view(t,'a').winner,null);
});
