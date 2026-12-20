with periods as (
 select unit, date_trunc(unit,now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo' as since
 from unnest(array['day','week','month']) as unit
), members as (
 select id,created_at,confirmed_at from auth.users
 where deleted_at is null and not is_anonymous
), payments as (
 select e.purchase_date,e.user_id,e.revocation_date,c.coins,c.initial_granted_coins
 from public.apple_iap_events e join public.gacha_coin_purchase_credits c using(transaction_id,user_id,product_id)
 where e.environment='Production' and e.verified_at is not null
), pending_claims as (
 -- The Sandbox ledger can retain a pending claim with a null environment.
 -- Classify only exact isolated 100-coin matches, never client hints.
 select exists (
   select 1 from public.apple_sandbox_coin_credits s
   where s.transaction_id=c.transaction_id and s.user_id=c.user_id and s.coins=100
     and c.product_id='mushiverse.coins.100' and c.original_transaction_id=c.transaction_id
 ) and not exists (
   select 1 from public.apple_iap_events e where e.transaction_id=c.transaction_id and e.environment='Production'
 ) and not exists (
   select 1 from public.gacha_coin_purchase_credits g where g.transaction_id=c.transaction_id
 ) and not exists (
   select 1 from public.apple_coin_checkout_authorizations a where a.transaction_id=c.transaction_id
 ) as sandbox_matched
 from public.apple_purchase_claims c where c.status='pending' and c.environment is null
), windows as (
 select unit,jsonb_build_object(
   'since',since,
   'newExistingAccounts',(select count(*) from members where created_at>=since),
   'postingAccounts',(select count(distinct user_id) from public.insect_posts where created_at>=since),
   'paidDraws',(select coalesce(sum(draw_count),0) from public.gacha_paid_draws where created_at>=since),
   'creditedPurchases',(select count(*) from payments where purchase_date>=since),
   'buyers',(select count(distinct user_id) from payments where purchase_date>=since),
   'revocations',(select count(*) from payments where revocation_date>=since),
   'sales',null,'proceeds',null,'activeUsers',null
 ) as stats from periods
), country as (
 select upper(country_code) as country,count(*) as posts,count(distinct user_id) as authors
 from public.insect_posts where created_at>=(select since from periods where unit='month')
 and country_code ~ '^[a-zA-Z]{2}$' group by 1 having count(distinct user_id)>=5
), rarity as (
 select item->>'rarity' as tier,count(*) as n from public.gacha_paid_draws
 cross join lateral jsonb_array_elements(results) item
 where item->>'rarity' in ('N','R','SR','SSR','LR') group by 1
)
select jsonb_build_object(
 'asOf',now(),'timezone','Asia/Tokyo',
 'registered',(select count(*) from members),
 'confirmed',(select count(confirmed_at) from members),
 'windows',(select jsonb_object_agg(unit,stats) from windows),
 'monthlyObservationCountriesMin5Authors',coalesce((select jsonb_agg(to_jsonb(c) order by country) from country c),'[]'::jsonb),
 'paid',jsonb_build_object(
   'walletBalance',(select case when count(*) filter(where balance>0)>=5 then sum(balance) end from public.gacha_coin_wallets),
   'initialCredits',(select coalesce(sum(coalesce(initial_granted_coins,coins)),0) from payments),
   'drawCoins',(select coalesce(sum(coins_spent),0) from public.gacha_paid_draws),
   'creditedPurchases',(select count(*) from payments),
   'revokedPurchases',(select count(*) from payments where revocation_date is not null),
   'refundHolds',(select count(*) from public.apple_coin_refund_holds),
   'pendingClaimsUnknownEnvironment',(select count(*) from pending_claims where not sandbox_matched),
   'pendingClaimsRawUnknownEnvironment',(select count(*) from pending_claims),
   'pendingClaimsSandboxLedgerMatched',(select count(*) from pending_claims where sandbox_matched),
   'failedPurchases',null,
   'draws',(select coalesce(sum(draw_count),0) from public.gacha_paid_draws),
   'rarity',coalesce((select jsonb_object_agg(tier,n) from rarity),'{}'::jsonb)
 ),
 'albaseraph',public.read_albaseraph_stock()
) as snapshot
