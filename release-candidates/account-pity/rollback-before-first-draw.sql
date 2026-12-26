-- Roll back ONLY before any new counter-bearing draw; otherwise forward repair.
begin;
set local lock_timeout='5s';
do $$begin if current_setting('mushiverse.account_pity_apply',true) is distinct from 'approved' then raise exception 'explicit rollback approval required';end if;end$$;
lock table public.gacha_earned_draws,public.gacha_paid_draws,public.albaseraph_inventory,public.gacha_earned_wallets,public.gacha_coin_wallets,public.apple_coin_refund_holds in share row exclusive mode;
do $$declare f record;begin
 if exists(select 1 from mv_pity_candidate.deployment_state where first_draw_committed) or exists(select 1 from mv_pity_candidate.counters where new_draws>0) then raise exception 'forward_repair_required_preserve_counters';end if;
 for f in select definition from mv_pity_candidate.prior_definitions order by signature loop execute f.definition;end loop;
 if exists(select 1 from mv_pity_candidate.prior_definitions snap join pg_proc p on p.oid=snap.signature::regprocedure where p.proacl is distinct from snap.original_acl or p.proowner<>snap.original_owner) then raise exception 'account_pity_acl_drift';end if;
end$$;
drop index public.mv_earned_draw_receipt_key_idx;
drop index public.mv_paid_draw_receipt_key_idx;
drop schema mv_pity_candidate cascade;
commit;
