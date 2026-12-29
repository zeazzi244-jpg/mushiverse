import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {verifiedEmailIdentity,referralSubject} from '../supabase/functions/referral-rewards/identity.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/candidates/referral_rewards_v1.sql'),edge=read('supabase/functions/referral-rewards/index.ts'),ui=read('js/referral-rewards.js');
test('verified Gmail aliases share server-only HMAC, other providers never collapse tags',async()=>{
 assert.equal(verifiedEmailIdentity(' A.B+C@GoogleMail.com '),'ab@gmail.com');
 assert.equal(verifiedEmailIdentity('A.B+C@other.test'),'a.b+c@other.test');
 assert.equal(verifiedEmailIdentity('invalid'),null);
 const key='12'.repeat(32),a=await referralSubject('A.B+C@GoogleMail.com',key);
 assert.match(a,/^[a-f0-9]{64}$/);assert.equal(a,await referralSubject('ab@gmail.com',key));
 assert.notEqual(a,await referralSubject('ab@gmail.com','34'.repeat(32)));
 assert.equal(await referralSubject('ab@gmail.com','not-a-secret'),null);
});
test('referral edge authenticates server actor, strict inputs and fail-closed rollout',()=>{
 assert.match(edge,/auth\.getUser\(\)/);assert.match(edge,/email_confirmed_at/);
 assert.match(edge,/MUSHIVERSE_REFERRAL_OPEN_AT/);assert.match(edge,/MUSHIVERSE_REFERRAL_IDENTITY_KEY/);
 assert.match(edge,/keys\.some\(k=>k!=="action"&&k!=="code"\)/);
 assert.match(edge,/p_user_id:user\.id/);assert.match(edge,/p_subject:subject/);
 assert.doesNotMatch(edge,/p_user_id:input|reward:input|balance:input/);
});
test('staged SQL uses private schema, service-only RPC, locks, receipt uniqueness and free-wallet-only grant',()=>{
 assert.match(sql,/create schema mushiverse_referral/);assert.match(sql,/enable row level security/);
 assert.match(sql,/invitee_subject text unique/);assert.match(sql,/invitee_user_id uuid unique/);
 assert.match(sql,/primary key\(source_id,event_type\)/);assert.match(sql,/amount integer not null check\(amount=50\)/);
 assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/attempts_row\.attempts<8/);
 assert.match(sql,/created_at>=v_day\)>=10/);
 assert.match(sql,/revoke all on function public\.referral_rewards_v1.*public,anon,authenticated,service_role/);
 assert.match(sql,/public\.gacha_earned_wallets as wallet/);
 assert.doesNotMatch(sql,/insert into public\.gacha_coin_wallets|update public\.gacha_coin_wallets|insert into public\.gacha_paid_draws|update public\.albaseraph_inventory/);
});
test('client preserves assets, sends only code/action, refreshes server wallet after confirmed receipt',()=>{
 assert.match(ui,/mushiverse:first-tutorial-complete/);assert.match(ui,/mushiverse-referral-offer-v1:user:/);
 assert.match(ui,/session\.user\?\.id!==id/);assert.match(ui,/owner\(\)!==id/);
 assert.match(ui,/action==='claim'\?\{action,code\}:\{action\}/);
 assert.match(ui,/result\.claimed===true&&\(result\.reward===50\|\|result\.reward===100\)/);assert.match(ui,/chosenProtocol===2\?\(result\.reward===100\|\|result\.replayed===true&&result\.reward===50\):result\.reward===50/);
 assert.doesNotMatch(ui,/localStorage\.setItem\([^\n]*(wallet|gacha|coin)/i);
 assert.match(ui,/mushiverse:shop-closed/);
 assert.match(read('www/index.html'),/js\/referral-rewards\.js/);
});

test('referral rollout requires independent explicit Edge and private database opt-in',()=>{
 assert.match(edge,/MUSHIVERSE_REFERRAL_REWARDS_ENABLED.*==="true"/);
 assert.match(edge,/if\(!enabled\|\|/);
 assert.match(sql,/enabled boolean not null default false/);
 assert.match(sql,/insert into mushiverse_referral\.rollout\(singleton\) values\(true\)/);
 assert.match(sql,/if not exists\(select 1 from mushiverse_referral\.rollout where singleton and enabled\)/);
});
test('first invitation acknowledges only an opened modal and failed server completion does not close',()=>{
 assert.match(ui,/window\.mushiverseOfferFirstReferral=offerFirst/);
 assert.match(ui,/querySelector\('dialog\[open\]:not\(#mvReferralDialog\)'\)/);
 assert.match(ui,/if\(!dialog\.open\)\{openOwner=null;return false;\}/);
 assert.match(ui,/window\.mushiverseFinishInvite\?\.\(id\)!==true/);
 assert.match(ui,/skip\.disabled=closing/);
 assert.doesNotMatch(ui,/offeredInSession\.add/);
});