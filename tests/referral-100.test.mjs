import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/candidates/referral_rewards_100_off_v2.sql');
const edge=read('supabase/functions/referral-rewards/index.ts');
const ui=read('js/referral-rewards.js');
test('100 referral candidate is OFF, private, preserves historical 50 receipts',()=>{
 assert.match(sql,/enabled boolean not null default false/);
 assert.match(sql,/rollout_100 enable row level security/);
 assert.match(sql,/check\(amount in \(50,100\)\)/);
 assert.match(sql,/open_at is null for share/);
 assert.match(sql,/min\(amount\)=max\(amount\)/);
 assert.match(sql,/v_created<greatest\(p_open_at,v_cutoff\)/);
 assert.match(sql,/inviter_subject=v_other and created_at>=v_month\)>=10/);
 assert.match(sql,/banned_until/);
 assert.doesNotMatch(sql,/insert into public\.gacha_coin_wallets|update public\.gacha_coin_wallets|insert into public\.gacha_paid_draws|update public\.albaseraph_inventory/);
});
test('100 is advertised only on confirmed protocol 2; no legacy replay as new claim',()=>{
 assert.match(edge,/MUSHIVERSE_REFERRAL_100_ENABLED/);
 assert.match(edge,/data.offer_reward===100/);
 assert.match(edge,/data.reward===100\|\|data.replayed===true&&data.reward===50/);
 assert.match(ui,/result.protocol===2&&result.offerReward===100/);
 assert.match(ui,/action==='status'&&requestedProtocol===1/);
});
