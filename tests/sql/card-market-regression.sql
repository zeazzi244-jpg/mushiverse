-- Isolated database only. Run after the card market schema and catalogue seed.
begin;
insert into auth.users(id,raw_app_meta_data) values
 ('10000000-0000-4000-8000-000000000001','{}'),
 ('10000000-0000-4000-8000-000000000002','{}'),
 ('10000000-0000-4000-8000-000000000003','{"minor":true}');
insert into mushiverse_market.members(user_id,adult_verified) select id,true from auth.users
 where id::text like '10000000-0000-4000-8000-%';
insert into mushiverse_market.operators(user_id) values ('10000000-0000-4000-8000-000000000002');
insert into mushiverse_market.species(id,title,max_issued) values ('pilot-one','Pilot One',1),('pilot-two','Pilot Two',1),('pilot-three','Pilot Three',1);
do $$
begin
  assert (select count(*) from mushiverse_market.species where id not like 'pilot-%')=400;
  assert (select count(*) from mushiverse_market.cards)=0;
  assert (select count(*) from mushiverse_market.controls where enabled)=0;
  assert not has_function_privilege('anon','public.market_write(text,uuid,uuid,text,integer)','execute');
  assert not has_function_privilege('authenticated','public.market_issue_card(uuid,text,uuid,text)','execute');
  assert not has_function_privilege('authenticated','public.market_grant_free_points(uuid,uuid,integer,text)','execute');
  assert not has_schema_privilege('authenticated','mushiverse_market','usage');
  assert public.market_issue_card('20000000-0000-4000-8000-000000000001','pilot-one','10000000-0000-4000-8000-000000000001','first')=1;
  assert public.market_issue_card('20000000-0000-4000-8000-000000000001','pilot-one','10000000-0000-4000-8000-000000000001','first')=1;
  begin
    perform public.market_issue_card('20000000-0000-4000-8000-000000000002','pilot-one','10000000-0000-4000-8000-000000000002');
    raise exception 'duplicate_issue_succeeded';
  exception when raise_exception then if sqlerrm<>'issue_limit' then raise; end if; end;
  assert public.market_issue_card('20000000-0000-4000-8000-000000000002','pilot-two','10000000-0000-4000-8000-000000000002')=1;
  assert public.market_issue_card('20000000-0000-4000-8000-000000000003','pilot-three','10000000-0000-4000-8000-000000000001')=1;
  assert public.market_grant_free_points('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',80,'pilot_grant');
  assert not public.market_grant_free_points('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',80,'pilot_grant');
end $$;

update mushiverse_market.controls set enabled=true where market='game';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  assert public.market_verify_certificate('20000000-0000-4000-8000-000000000001',1)->>'your_card'='true';
  assert public.market_verify_certificate('20000000-0000-4000-8000-000000000001',1)->>'edition'='first';
  perform public.market_watch('pilot-one','wanted');
  assert public.market_snapshot()->'watch'->0->>'wanted'='true';
  assert public.market_write('list','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',null,50)->>'replayed'='false';
  assert public.market_write('list','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',null,50)->>'replayed'='true';
  begin
    perform public.market_write('accept','30000000-0000-4000-8000-000000000001');
    raise exception 'self_trade_succeeded';
  exception when raise_exception then if sqlerrm<>'listing_unavailable' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  assert public.market_snapshot()->>'allowed'='false';
  begin
    perform public.market_write('accept','30000000-0000-4000-8000-000000000001');
    raise exception 'minor_trade_succeeded';
  exception when raise_exception then if sqlerrm<>'market_access_denied' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  assert public.market_write('accept','30000000-0000-4000-8000-000000000001')->>'replayed'='false';
  assert public.market_write('accept','30000000-0000-4000-8000-000000000001')->>'replayed'='true';
  assert public.market_snapshot()->>'points'='30';
  assert public.market_snapshot()->'alerts'->0->>'kind'='trade';
  assert jsonb_array_length(public.market_snapshot('',0,'SSR','points',false)->'listings')=0;
  assert jsonb_array_length(public.market_snapshot()->'history')=1;
  assert jsonb_array_length(public.market_snapshot()->'prices')=0;
  assert public.market_verify_certificate('20000000-0000-4000-8000-000000000001',1)->>'current'='false';
  assert public.market_verify_certificate('20000000-0000-4000-8000-000000000001',2)->>'your_card'='true';
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  assert public.market_snapshot()->>'points'='50';
  perform public.market_write('list','30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003','pilot-two',null);
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  perform public.market_write('accept','30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002');
  assert public.market_verify_certificate('20000000-0000-4000-8000-000000000003',2)->>'your_card'='true';
  -- An existing listing must be frozen when the operator pauses the pilot.
  assert public.market_write('list','30000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000003','pilot-two',null)->>'replayed'='false';
  begin
    perform public.market_admin('game');
    raise exception 'non_mfa_pause_succeeded';
  exception when raise_exception then if sqlerrm<>'market_operator_required' then raise; end if; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin
  assert public.market_admin('game')->'controls'->>'game'='false';
  begin
    perform public.market_write('list','30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000003',null,1);
    raise exception 'paused_listing_succeeded';
  exception when raise_exception then if sqlerrm<>'market_paused' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  begin
    perform public.market_write('accept','30000000-0000-4000-8000-000000000005',
      '20000000-0000-4000-8000-000000000002');
    raise exception 'paused_accept_succeeded';
  exception when raise_exception then if sqlerrm<>'market_paused' then raise; end if; end;
  begin
    perform public.market_write('cancel','30000000-0000-4000-8000-000000000005');
    raise exception 'nonowner_cancellation_succeeded';
  exception when raise_exception then if sqlerrm<>'listing_not_owned' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  -- The seller can pull the listing from the paused market and safely retry.
  assert public.market_write('cancel','30000000-0000-4000-8000-000000000005')->>'replayed'='false';
  assert public.market_write('cancel','30000000-0000-4000-8000-000000000005')->>'replayed'='true';
  assert public.market_verify_certificate('20000000-0000-4000-8000-000000000003',2)->>'your_card'='true';
end $$;
reset role;
-- Both halves of the swap transfer exactly once and keep their original serials.
do $$ begin
  assert exists (select 1 from mushiverse_market.cards where species_id='pilot-two'
    and owner_id='10000000-0000-4000-8000-000000000001' and serial=1 and revision=2);
  assert exists (select 1 from mushiverse_market.cards where species_id='pilot-three'
    and owner_id='10000000-0000-4000-8000-000000000002' and serial=1 and revision=2);
  assert exists (select 1 from mushiverse_market.trades where listing_id='30000000-0000-4000-8000-000000000003'
    and swapped_card_id='20000000-0000-4000-8000-000000000002');
  assert (select count(*) from mushiverse_market.listings where closed_at is null)=0;
  assert not exists(select 1 from mushiverse_market.trades where listing_id='30000000-0000-4000-8000-000000000005');
  assert (select sum(points) from mushiverse_market.accounts)=80;
end $$;
delete from auth.users where id='10000000-0000-4000-8000-000000000001';
do $$ begin
  assert not mushiverse_market.allowed_member('10000000-0000-4000-8000-000000000001');
  assert (select count(*) from mushiverse_market.trades)=2;
  assert (select sum(points) from mushiverse_market.accounts)=80;
end $$;
rollback;
