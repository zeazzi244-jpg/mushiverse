import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261215223200_unified_gacha_earned_v1.sql');
const edge=read('supabase/functions/paid-gacha-wallet/index.ts');
const client=read('js/paid-gacha-wallet.js');

test('earned reward is server-generated, account-scoped, daily and serialized',()=>{
  assert.match(sql,/claim_earned_gacha_bonus_v1\(p_user_id uuid\)/);
  assert.match(sql,/now\(\) at time zone 'Asia\/Tokyo'/);
  assert.match(sql,/last_claim >= v_date/);
  assert.match(sql,/pg_advisory_xact_lock/);
  assert.match(sql,/balance=balance\+v_reward/);
  assert.match(edge,/claim_earned_gacha_bonus_v1",\{p_user_id:user.id\}/);
  assert.match(edge,/key!=="action"/);
  assert.doesNotMatch(sql,/p_(?:legacy|client)_balance/i);
});
test('same global LR inventory and issuance rate as purchased gacha',()=>{
  assert.match(sql,/v_roll<0\.001 then 'SSR' when v_roll<0\.02 then 'SR' when v_roll<0\.20 then 'R' else 'N'/);
  assert.match(sql,/v_rarity='N' and public\.secure_gacha_uniform\(\)<0\.000125/);
  assert.match(sql,/update public\.albaseraph_inventory set issued=issued\+1\s+where singleton and distribution_enabled and issued<3 returning issued into v_edition/);
  assert.equal(0.8*0.000125,0.0001);
  assert.match(sql,/public\.draw_with_purchased_gacha_coins_and_lr\(p_draw_id,p_user_id,p_count\)/);
  assert.doesNotMatch(sql,/update public\.gacha_coin_wallets|insert into public\.gacha_paid_draws/i);
});
test('receipts are checked across both sources before spending',()=>{
  const replay=sql.indexOf('if found then\n   if v_count<>p_count');
  const charge=sql.indexOf('update public.gacha_earned_wallets set balance=balance-v_cost');
  assert.ok(replay>0&&charge>replay);
  assert.match(sql,/select draw_count,results into v_count,v_results from public\.gacha_earned_draws/);
  assert.match(sql,/select draw_count,results into v_count,v_results from public\.gacha_paid_draws/);
  assert.match(sql,/elsif p_receipt_only then\s+return/);
  assert.match(edge,/p_paid_allowed:paidAllowed,p_receipt_only:false/);
  assert.match(edge,/p_paid_allowed:false,p_receipt_only:true/);
});
test('public clients cannot write earned balances or invoke privileged RPCs',()=>{
  for(const table of ['gacha_earned_wallets','gacha_earned_draws']){
    assert.match(sql,new RegExp('alter table public\\.'+table+' enable row level security'));
    assert.match(sql,new RegExp('revoke all on public\\.'+table+' from public, anon, authenticated, service_role'));
  }
  assert.match(sql,/revoke all on function public\.draw_unified_gacha_v1\(text,uuid,integer,boolean,boolean\) from public,anon,authenticated,service_role/);
  assert.match(edge,/user\.is_anonymous===true/);
  assert.match(edge,/user\.app_metadata\?\.minor!==true/);
});
test('one client pool and preserved old device balances',()=>{
  assert.match(client,/usableBalance=\(\)=>Math\.max\(freeBalance,paidAvailable\?paidBalance:0\)/);
  assert.match(client,/action:'unified_status'/);
  assert.match(client,/action:'unified_draw'/);
  assert.match(client,/action:'unified_receipt'/);
  assert.match(client,/action:'claim_earned_bonus'/);
  assert.doesNotMatch(client,/localStorage\.removeItem\(['"]mushiverse-v77-game/);
});
