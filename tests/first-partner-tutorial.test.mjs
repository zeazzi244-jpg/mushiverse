import test from 'node:test';
import assert from 'node:assert/strict';
import {recordFreshSignup,hasFreshSignup,clearFreshSignup} from '../js/first-partner-tutorial.mjs';
const memory=()=>{const map=new Map();return{getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};};
test('first partner signup proof is explicit, fresh, nonanonymous, owner-scoped and one-time',()=>{
 const store=memory(),now=Date.parse('2026-12-26T04:00:00Z');
 const a={id:'a',created_at:new Date(now).toISOString(),identities:[{id:'sign-up'}]};
 assert.equal(recordFreshSignup(store,{...a,identities:[]},now),false);
 assert.equal(recordFreshSignup(store,{...a,is_anonymous:true},now),false);
 assert.equal(recordFreshSignup(store,{...a,created_at:new Date(now-600000).toISOString()},now),false);
 assert.equal(recordFreshSignup(store,a,now),true);
 assert.equal(hasFreshSignup(store,a),true);
 assert.equal(hasFreshSignup(store,{...a,id:'b'}),false);
 assert.equal(hasFreshSignup(store,{...a,created_at:new Date(now+1).toISOString()}),false);
 clearFreshSignup(store,a.id);assert.equal(hasFreshSignup(store,a),false);
});
