do $$
begin
 if (select count(*) from mushiverse_referral.claims where invitee_user_id='10100000-0000-4000-8000-000000000010')<>1
 or (select count(*) from mushiverse_referral.ledger where source_id in(select id from mushiverse_referral.claims where invitee_user_id='10100000-0000-4000-8000-000000000010'))<>2
 or (select balance from public.gacha_earned_wallets where user_id='10100000-0000-4000-8000-000000000009')<>50
 or (select balance from public.gacha_earned_wallets where user_id='10100000-0000-4000-8000-000000000010')<>50 then raise exception 'race duplicated reward';end if;
end;
$$;