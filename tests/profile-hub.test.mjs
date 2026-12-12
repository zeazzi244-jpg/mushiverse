import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync('www/js/profile-hub.js','utf8');
function fixture(){
  const data=new Map();
  const window={user:{id:'sample'}};
  const localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const document={getElementById:()=>null};
  runInNewContext(source,{window,localStorage,document});
  return {hub:window.mvHub,window,localStorage,data};
}

test('coin history is per account and does not touch game data or ticket-only draws',()=>{
  const {hub,window,data}=fixture();
  hub.log('user:sample',12);
  hub.log('user:sample',0);
  hub.log('user:sample',-50);
  window.user=null;
  hub.log('user:sample',999);
  hub.log('guest',5);
  assert.equal(data.size,2);
  assert.deepEqual(JSON.parse(data.get('mushiverse-mv110-free:user:sample')).map(x=>x.amount),[-50,12]);
  assert.equal(JSON.parse(data.get('mushiverse-mv110-free:guest'))[0].amount,5);
});

test('local journal is bounded, non-fatal on quota errors and safe on account deletion',()=>{
  const {hub,localStorage,data}=fixture();
  for(let i=1;i<=125;i++)hub.log('user:sample',i);
  const entries=JSON.parse([...data.values()][0]);
  assert.equal(entries.length,100);
  assert.equal(entries.at(-1).amount,26);
  localStorage.setItem=()=>{throw Error('quota')};
  assert.doesNotThrow(()=>hub.log('user:sample',-450));
  assert.ok([...data.keys()].every(key=>key.startsWith('mushiverse')));
});

test('post timestamps are localized with a safe missing-date fallback',()=>{
  const {hub}=fixture();
  assert.equal(hub.date('invalid'),'');
  assert.equal(hub.date(null),'');
  assert.match(hub.date('2026-12-01T23:10:00Z'),/2026.*:/);
  assert.doesNotMatch(hub.date('2026-12-01'),/:/);
});

test('all hub controls cover eight languages and render public fields as text',()=>{
  const labels=source.split('const labels = {')[1].split('};')[0];
  const entries=[...labels.matchAll(/\w+:'([^']+)'/g)];
  assert.ok(entries.length>=25);
  for(const [,row] of entries)assert.equal(row.split('|').filter(Boolean).length,8);
  assert.doesNotMatch(source,/innerHTML|profile_usernames|\.select\(['"]\*|\.update\(|\.upsert\(/);
  assert.match(source,/delete\(\).eq\('follower_id',me\).eq\('followed_id',id\)/);
});
