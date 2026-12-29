\set ON_ERROR_STOP on
do $$declare r jsonb; c text; i int;begin
 if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;
 if exists(select 1 from mushiverse_referral.rollout_100 where enabled or open_at is not null) then raise exception 'NOT OFF';end if;
 if (select referral_fixture.protected()) is distinct from (select fingerprint from referral_fixture.audit) then raise exception 'protected';end if;
 if exists((select * from public.gacha_earned_wallets except select * from referral_fixture.wallet_before) union all (select * from referral_fixture.wallet_before except select * from public.gacha_earned_wallets)) then raise exception 'migration mutated wallet';end if;
 if exists(select receipt from referral_fixture.historical except select to_jsonb(l) from mushiverse_referral.ledger l) then raise exception 'old ledger';end if;
 if has_function_privilege('anon','public.referral_rewards_100(uuid,text,text,timestamptz,text)','execute') or has_function_privilege('authenticated','public.referral_rewards_100(uuid,text,text,timestamptz,text)','execute') or not has_function_privilege('service_role','public.referral_rewards_100(uuid,text,text,timestamptz,text)','execute') then raise exception 'ACL';end if;
 if has_table_privilege('authenticated','mushiverse_referral.rollout_100','select') or has_table_privilege('service_role','mushiverse_referral.rollout_100','update') then raise exception 'config ACL';end if;
 update mushiverse_referral.rollout set enabled=true where singleton;
 r:=public.referral_rewards_100(fixture_user(4),'status',null,now()-interval '3 days',fixture_subject(4));
 if r->>'reason' is distinct from 'unavailable' then raise exception 'OFF %',r;end if;
 c:=public.referral_rewards_v1(fixture_user(1),'get_code',null,now()-interval '3 days',fixture_subject(1))->>'code';
 update mushiverse_referral.rollout_100 set enabled=true,open_at=now()-interval '2 hours' where singleton;
 r:=public.referral_rewards_v1(fixture_user(4),'claim',c,now()-interval '3 days',fixture_subject(4));
 if r->>'reason' is distinct from 'unavailable' then raise exception 'legacy %',r;end if;
 r:=public.referral_rewards_100(fixture_user(4),'status',null,now()-interval '3 days',fixture_subject(4));
 if r->>'eligible' is distinct from 'true' or r->>'offer_reward' is distinct from '100' then raise exception 'status %',r;end if;
 r:=public.referral_rewards_100(fixture_user(2),'claim',c,now()-interval '3 days',fixture_subject(2));
 if r->>'reward' is distinct from '50' or r->>'replayed' is distinct from 'true' then raise exception 'old replay %',r;end if;
 r:=public.referral_rewards_100(fixture_user(3),'claim',c,now()-interval '3 days',fixture_subject(3));
 if r->>'reason' is distinct from 'new_account_only' then raise exception 'old user %',r;end if;
 for i in 22..24 loop
 r:=public.referral_rewards_100(fixture_user(i),'claim',c,now()-interval '3 days',fixture_subject(i));
 if r->>'reason' is distinct from 'verification_required' then raise exception 'verification %: %',i,r;end if;
 end loop;
 r:=public.referral_rewards_100(fixture_user(21),'claim',c,now()-interval '3 days',fixture_subject(21));
 if r->>'reason' is distinct from 'tutorial_required' then raise exception 'tutorial %',r;end if;
 r:=public.referral_rewards_100(fixture_user(20),'claim',c,now()-interval '3 days',fixture_subject(20));
 if r->>'reason' is distinct from 'already_used_identity' then raise exception 'social replay %',r;end if;
 r:=public.referral_rewards_100(fixture_user(4),'claim',c,now()-interval '3 days',fixture_subject(4));
 if r->>'reward' is distinct from '100' or r->>'replayed' is distinct from 'false' then raise exception 'claim %',r;end if;
 r:=public.referral_rewards_100(fixture_user(4),'claim',c,now()-interval '3 days',fixture_subject(9));
 if r->>'reason' is distinct from 'verification_changed' then raise exception 'identity changed %',r;end if;
 r:=public.referral_rewards_100(fixture_user(9),'claim',c,now()-interval '3 days',fixture_subject(4));
 if r->>'reason' is distinct from 'already_used_identity' then raise exception 'duplicate identity %',r;end if;
 if (select balance from public.gacha_earned_wallets where user_id=fixture_user(1))<>650 or not exists(select 1 from public.gacha_earned_wallets where user_id=fixture_user(4) and balance=110 and bonus_day=11 and streak=4) then raise exception 'wallet';end if;
end$$;
