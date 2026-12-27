-- Run only on disposable CI. Settings are fixture timestamps and fake HMACs.
do $$
declare
 opener uuid:='10100000-0000-4000-8000-000000000001';
 a uuid:='10100000-0000-4000-8000-000000000002';
 b uuid:='10100000-0000-4000-8000-000000000003';
 old uuid:='10100000-0000-4000-8000-000000000004';
 unverified uuid:='10100000-0000-4000-8000-000000000005';
 limited uuid:='10100000-0000-4000-8000-000000000006';
 overflow_owner uuid:='10100000-0000-4000-8000-000000000007';
 overflow_invitee uuid:='10100000-0000-4000-8000-000000000008';
 retired uuid:='10100000-0000-4000-8000-000000000011';
 cutover timestamptz:=now()-interval '1 day';
 code text; self_code text; overflow_code text; response jsonb; i integer; uid uuid;
begin
 if has_function_privilege('anon','public.referral_rewards_v1(uuid,text,text,timestamptz,text)','execute')
 or has_function_privilege('authenticated','public.referral_rewards_v1(uuid,text,text,timestamptz,text)','execute')
 or has_table_privilege('authenticated','mushiverse_referral.ledger','select')
 or has_table_privilege('service_role','mushiverse_referral.ledger','insert') then raise exception 'unexpected privilege';end if;
 response:=public.referral_rewards_v1(a,'status',null,null,repeat('2',64));
 if response->>'reason' is distinct from 'unavailable' then raise exception 'rollout gate';end if;
 response:=public.referral_rewards_v1(a,'status',null,cutover,repeat('2',64));
 if response->>'reason' is distinct from 'unavailable' then raise exception 'database rollout default-off';end if;
 update mushiverse_referral.rollout set enabled=true where singleton;
 response:=public.referral_rewards_v1(a,'status',null,cutover,repeat('2',64));
 if response->>'eligible' is distinct from 'true' or exists(select 1 from mushiverse_referral.identities) then raise exception 'status mutated';end if;
 code:=public.referral_rewards_v1(opener,'get_code',null,cutover,repeat('1',64))->>'code';
 if code !~ '^MV-[0-9A-F]{20}$' or code is null then raise exception 'code';end if;
 if public.referral_rewards_v1(opener,'get_code',null,cutover,repeat('1',64))->>'code' is distinct from code then raise exception 'code replay';end if;
 self_code:=public.referral_rewards_v1(a,'get_code',null,cutover,repeat('2',64))->>'code';
 if public.referral_rewards_v1(a,'claim',self_code,cutover,repeat('2',64))->>'reason' is distinct from 'self_referral' then raise exception 'self';end if;
 if public.referral_rewards_v1(old,'claim',code,cutover,repeat('4',64))->>'reason' is distinct from 'new_account_only' then raise exception 'eligibility';end if;
 if public.referral_rewards_v1(unverified,'claim',code,cutover,repeat('5',64))->>'reason' is distinct from 'verification_required' then raise exception 'verification';end if;
 response:=public.referral_rewards_v1(a,'claim',code,cutover,repeat('2',64));
 if response->>'claimed' is distinct from 'true' or response->>'reward' is distinct from '50' or response->>'replayed' is distinct from 'false' then raise exception 'claim %',response;end if;
 if public.referral_rewards_v1(a,'claim',code,cutover,repeat('2',64))->>'replayed' is distinct from 'true'
 or public.referral_rewards_v1(a,'claim',self_code,cutover,repeat('2',64))->>'replayed' is distinct from 'true'
 or public.referral_rewards_v1(b,'claim',code,cutover,repeat('2',64))->>'reason' is distinct from 'already_used_identity'
 or public.referral_rewards_v1(a,'claim',code,cutover,repeat('3',64))->>'reason' is distinct from 'verification_changed' then raise exception 'duplicate or changed identity';end if;
 if (select balance from public.gacha_earned_wallets where user_id=opener)<>150
 or (select balance from public.gacha_earned_wallets where user_id=a)<>53
 or (select count(*) from mushiverse_referral.ledger)<>2
 or exists(select 1 from public.gacha_earned_wallets where user_id=b) then raise exception 'replay changed wallet';end if;
 for i in 1..8 loop
   if public.referral_rewards_v1(limited,'claim','MV-00000000000000000000',cutover,repeat('6',64))->>'reason' is distinct from 'invalid_code' then raise exception 'attempt %',i;end if;
 end loop;
 if public.referral_rewards_v1(limited,'claim',code,cutover,repeat('6',64))->>'reason' is distinct from 'rate_limited' then raise exception 'limiter';end if;
 overflow_code:=public.referral_rewards_v1(overflow_owner,'get_code',null,cutover,repeat('7',64))->>'code';
 begin
   perform public.referral_rewards_v1(overflow_invitee,'claim',overflow_code,cutover,repeat('8',64));
   raise exception 'expected wallet overflow';
 exception when numeric_value_out_of_range then null;
 end;
 if exists(select 1 from mushiverse_referral.claims where invitee_user_id=overflow_invitee)
 or exists(select 1 from public.gacha_earned_wallets where user_id=overflow_invitee)
 or (select count(*) from mushiverse_referral.ledger)<>2
 or (select balance from public.gacha_earned_wallets where user_id=overflow_owner)<>9223372036854775800 then raise exception 'rollback failure';end if;
 -- Delete account and re-create same email subject; no new code or reward.
 perform public.referral_rewards_v1(retired,'get_code',null,cutover,repeat('f',64));
 delete from auth.users where id=retired;
 uid:=pg_catalog.gen_random_uuid();
 insert into auth.users(id,email,created_at,email_confirmed_at,is_anonymous) values(uid,'retired@example.test',now(),now(),false);
 if public.referral_rewards_v1(uid,'claim',code,cutover,repeat('f',64))->>'reason' is distinct from 'already_used_identity' then raise exception 'identity reuse';end if;
 for i in 1..10 loop
   uid:=pg_catalog.gen_random_uuid();
   insert into auth.users(id,email,created_at,email_confirmed_at,is_anonymous) values(uid,i||'@cap.example.test',now(),now(),false);
   response:=public.referral_rewards_v1(uid,'claim',code,cutover,pg_catalog.lpad((100+i)::text,64,'0'));
   if i<10 and response->>'claimed' is distinct from 'true' then raise exception 'cap before 10 %',response;end if;
   if i=10 and response->>'reason' is distinct from 'inviter_daily_limit' then raise exception 'cap limit %',response;end if;
 end loop;
 if (select count(*) from mushiverse_referral.claims)<>10
 or (select count(*) from mushiverse_referral.ledger)<>20
 or (select balance from public.gacha_earned_wallets where user_id=opener)<>600
 or (select balance from public.gacha_coin_wallets where user_id=opener)<>700
 or (select balance from public.gacha_coin_wallets where user_id=a)<>20
 or (select issued from public.albaseraph_inventory where singleton)<>0
 or exists(select 1 from public.gacha_earned_draws)
 or exists(select 1 from public.gacha_paid_draws) then raise exception 'invariant';end if;
end;
$$;
set role service_role;
select public.referral_rewards_v1('10100000-0000-4000-8000-000000000009','get_code',null,now()-interval '1 day',repeat('9',64));
reset role;
