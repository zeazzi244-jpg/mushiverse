import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync('index.html','utf8');
const start=html.indexOf("let lastUserKey='',state=null,working=false");
const source=html.slice(start,html.indexOf('function message(t)',start));
function fixture(metadata,initial,fail=false){
  let raw=JSON.stringify(initial);
  const context={window:{user:metadata===null?null:{id:'account',app_metadata:metadata}},BONUS_DAYS:365,PREFIX:'test:',localStorage:{getItem:()=>raw,setItem:(_key,value)=>{if(fail)throw Error('storage unavailable');raw=value;}},drawStatus(){},gachaResultText:(_key,value)=>value};
  const run=code=>runInNewContext(code,context);
  run(source+'\nsyncWallet()');
  return {run};
}
test('campaign credits the existing free wallet once without altering cards or earlier grant',()=>{
  const f=fixture({mushiverse_free_coin_grant_v1:1000000,mushiverse_free_coin_grant_v2:1000},{coins:123,cards:[{id:'old'}],freeCoinGrantV1:true});
  f.run('applyFreeCoinGrant();applyFreeCoinGrant()');
  assert.equal(f.run('state.coins'),1123);
  assert.equal(f.run('state.cards[0].id'),'old');
  assert.equal(f.run('state.freeCoinGrantV2'),true);
  assert.equal(f.run('state.freeCoinGrantV1'),true);
});
test('campaign does not credit guests, unselected accounts or failed local writes',()=>{
  for(const metadata of [null,{}, {mushiverse_free_coin_grant_v2:999}]){
    const f=fixture(metadata,{coins:10});f.run('applyFreeCoinGrant()');assert.equal(f.run('state.coins'),10);
  }
  const f=fixture({mushiverse_free_coin_grant_v2:1000},{coins:10},true);f.run('applyFreeCoinGrant()');assert.equal(f.run('state.coins'),10);assert.equal(f.run('state.freeCoinGrantV2'),false);
});
test('a persisted campaign receipt prevents another credit on the same local wallet',()=>{
  const f=fixture({mushiverse_free_coin_grant_v2:1000},{coins:777,freeCoinGrantV2:true});f.run('applyFreeCoinGrant()');assert.equal(f.run('state.coins'),777);
});
test('individual 10000-coin grant is independent from the earlier campaign',()=>{
  const f=fixture({mushiverse_free_coin_grant_v2:1000,mushiverse_free_coin_grant_v3:10000},{coins:2000,freeCoinGrantV2:true});
  f.run('applyFreeCoinGrant();applyFreeCoinGrant()');assert.equal(f.run('state.coins'),12000);assert.equal(f.run('state.freeCoinGrantV3'),true);
  const previous=fixture({mushiverse_free_coin_grant_v3:10000},{coins:3000,freeCoinGrantV3:true});previous.run('applyFreeCoinGrant()');assert.equal(previous.run('state.coins'),3000);
});

test('individual 100000-coin gift is independent of the previous gift and survives wallet reload',()=>{
  const metadata={mushiverse_free_coin_grant_v3:10000,mushiverse_free_coin_grant_v4:100000};
  const f=fixture(metadata,{coins:12000,freeCoinGrantV3:true});
  f.run('applyFreeCoinGrant();applyFreeCoinGrant()');
  assert.equal(f.run('state.coins'),112000);
  assert.equal(f.run('state.freeCoinGrantV4'),true);
  const restored=fixture(metadata,JSON.parse(f.run('JSON.stringify(state)')));
  restored.run('applyFreeCoinGrant()');
  assert.equal(restored.run('state.coins'),112000);
  const failed=fixture(metadata,{coins:12000,freeCoinGrantV3:true},true);
  failed.run('applyFreeCoinGrant()');
  assert.equal(failed.run('state.coins'),12000);
  assert.equal(failed.run('state.freeCoinGrantV4'),false);
});
