// Run only in an ephemeral, in-memory Postgres instance.
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const db=new PGlite();
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;
create table auth.users(id uuid,created_at timestamptz default now(),confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean default false,banned_until timestamptz);
create table auth.sessions(id uuid,user_id uuid,aal text,factor_id uuid,oauth_client_id uuid,not_after timestamptz);
create table auth.mfa_factors(id uuid,user_id uuid,status text);
create function auth.uid() returns uuid language sql as $$select '00000000-0000-4000-8000-000000000111'::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id','00000000-0000-4000-8000-000000000112','aal',current_setting('test.aal'))$$;
create table apple_refund_operators(user_id uuid);
create table moderator_accounts(user_id uuid);
create table insect_posts(user_id uuid,created_at timestamptz,country_code text);
create table apple_iap_events(transaction_id text,user_id uuid,product_id text,purchase_date timestamptz,revocation_date timestamptz,verified_at timestamptz,environment text);
create table gacha_coin_purchase_credits(transaction_id text,user_id uuid,product_id text,coins int,initial_granted_coins int);
create table gacha_coin_wallets(balance int);
create table gacha_paid_draws(created_at timestamptz,draw_count int,coins_spent int,results jsonb);
create table apple_coin_refund_holds(transaction_id text);
create table apple_purchase_claims(status text, environment text, transaction_id text, original_transaction_id text, user_id uuid, product_id text);
create table apple_sandbox_coin_credits(transaction_id text,user_id uuid,coins int);
create table apple_coin_checkout_authorizations(transaction_id text);
create function read_albaseraph_stock() returns jsonb language sql as $$select '{}'::jsonb$$;
insert into auth.users(id) values(auth.uid());
insert into moderator_accounts values(auth.uid());
insert into apple_refund_operators values(auth.uid());
insert into auth.sessions values('00000000-0000-4000-8000-000000000112',auth.uid(),'aal2',auth.uid(),null,null);
insert into auth.mfa_factors values(auth.uid(),auth.uid(),'verified');
insert into gacha_coin_wallets values(100);
insert into gacha_paid_draws values(now(),2,100,'[{"rarity":"N"},{"rarity":"SSR"}]');
insert into apple_iap_events values('1',auth.uid(),'test',now(),null,now(),'Sandbox');
insert into gacha_coin_purchase_credits values('1',auth.uid(),'test',100,null);
insert into apple_purchase_claims
select 'pending',null,tx,case when tx='bad-original' then 'other' else tx end,auth.uid(),
case when tx='bad-product' then 'other' else 'mushiverse.coins.100' end
from unnest(array['matched','no-ledger','bad-owner','bad-coins','bad-product','bad-original','prod-event','prod-credit','prod-checkout']) tx;
insert into apple_sandbox_coin_credits
select tx,case when tx='bad-owner' then '00000000-0000-4000-8000-000000000999'::uuid else auth.uid() end,
case when tx='bad-coins' then 99 else 100 end
from unnest(array['matched','bad-owner','bad-coins','bad-product','bad-original','prod-event','prod-credit','prod-checkout']) tx;
insert into apple_iap_events values('prod-event',auth.uid(),'mushiverse.coins.100',now(),null,now(),'Production');
insert into gacha_coin_purchase_credits values('prod-credit',auth.uid(),'mushiverse.coins.100',100,100);
insert into apple_coin_checkout_authorizations values('prod-checkout');
`);
await db.exec(execFileSync(process.execPath,['migration.mjs'],{encoding:'utf8'}));
const value=async(q,p=[])=>(await db.query('select '+q+' as val',p)).rows[0].val;
const issue="mv_connect_approve(repeat('x',43))";
await db.exec("set role anon;set test.aal='aal2'");
await assert.rejects(value(issue),{code:'42501'});
await db.exec("set role authenticated;set test.aal='aal1'");
await assert.rejects(value(issue),{code:'42501'});
await assert.rejects(value("mv_connect_read(repeat('a',64),true)"),{code:'42501'});
await db.exec("set test.aal='aal2'");
const code=await value(issue);
await db.exec("set role service_role");
const exchange=(challenge)=>value("mv_connect_exchange($1,$2,repeat('a',64))",[code,challenge]);
assert.equal(await exchange('x'),false);
assert.equal(await exchange('x'.repeat(43)),true);
assert.equal(await exchange('x'.repeat(43)),false);
const read=()=>value("mv_connect_read(repeat('a',64),true)");
const data=(await read()).snapshot;
assert.equal(data.registered,1);
assert.equal(data.paid.walletBalance,null);
assert.equal(data.paid.creditedPurchases,0);
assert.equal(data.paid.pendingClaimsRawUnknownEnvironment,9);
assert.equal(data.paid.pendingClaimsSandboxLedgerMatched,1);
assert.equal(data.paid.pendingClaimsUnknownEnvironment,8);
assert.equal(data.paid.rarity.SSR,1);
await db.exec("reset role;update mv_connect.grants set calls=60;set role service_role");
assert.equal((await read()).limited,true);
await db.exec("reset role;delete from auth.sessions;set role service_role");
assert.equal(await read(),null);
console.log('PASS isolated Postgres permissions, AAL2, PKCE, replay, privacy, Sandbox exclusion, rarity, quota, session revocation');
await db.close();
