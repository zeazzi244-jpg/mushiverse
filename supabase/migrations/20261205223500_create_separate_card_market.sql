-- This ledger accepts only independently issued market cards. No existing
-- collection, IAP, paid draw, refund, LR inventory, or wallet tables are read or written.
create schema mushiverse_market;
revoke all on schema mushiverse_market from public, anon, authenticated;

create table mushiverse_market.controls (
  market text primary key check (market in ('game', 'cash', 'nft', 'physical')),
  enabled boolean not null default false
);
insert into mushiverse_market.controls(market) values ('game'), ('cash'), ('nft'), ('physical');

-- Historical ledger rows must not block existing account deletion.
create table mushiverse_market.members (
  user_id uuid primary key,
  adult_verified boolean not null default false,
  suspended boolean not null default false
);
create table mushiverse_market.operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table mushiverse_market.species (
  id text primary key check (id ~ '^[a-zA-Z0-9-]{1,80}$'),
  title text not null check (length(title) between 1 and 80),
  max_issued integer not null check (max_issued between 1 and 1000000),
  rarity text not null default 'N' check (rarity in ('N','R','SR','SSR')),
  issued integer not null default 0 check (issued >= 0 and issued <= max_issued)
);
create table mushiverse_market.cards (
  id uuid primary key,
  species_id text not null references mushiverse_market.species(id),
  owner_id uuid not null references mushiverse_market.members(user_id),
  serial integer not null check (serial > 0),
  revision integer not null default 1 check (revision > 0),
  edition text not null default 'standard' check (edition in ('first','limited','standard')),
  issued_at timestamptz not null default now(),
  unique (species_id, serial)
);
create table mushiverse_market.accounts (
  user_id uuid primary key references mushiverse_market.members(user_id),
  points integer not null default 0 check (points between 0 and 1000000)
);
create table mushiverse_market.listings (
  id uuid primary key,
  card_id uuid not null references mushiverse_market.cards(id),
  seller_id uuid not null references mushiverse_market.members(user_id),
  wanted_species text references mushiverse_market.species(id),
  points integer check (points between 1 and 1000),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((points is not null) <> (wanted_species is not null))
);
create unique index one_market_offer_per_card on mushiverse_market.listings(card_id) where closed_at is null;
create table mushiverse_market.trades (
  listing_id uuid primary key references mushiverse_market.listings(id),
  buyer_id uuid not null references mushiverse_market.members(user_id),
  swapped_card_id uuid references mushiverse_market.cards(id),
  completed_at timestamptz not null default now()
);
create index market_trade_history_buyer on mushiverse_market.trades(buyer_id, completed_at desc);
create index market_listings_seller on mushiverse_market.listings(seller_id, opened_at desc);
create table mushiverse_market.audit (
  id bigint generated always as identity primary key,
  actor uuid not null,
  action text not null,
  subject text not null,
  at timestamptz not null default now()
);
alter table mushiverse_market.controls enable row level security;
alter table mushiverse_market.members enable row level security;
alter table mushiverse_market.operators enable row level security;
alter table mushiverse_market.species enable row level security;
alter table mushiverse_market.cards enable row level security;
alter table mushiverse_market.accounts enable row level security;
alter table mushiverse_market.listings enable row level security;
alter table mushiverse_market.trades enable row level security;
alter table mushiverse_market.audit enable row level security;

create function mushiverse_market.allowed_member(p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from mushiverse_market.members
    where user_id=p_user and adult_verified and not suspended)
  and exists (select 1 from auth.users u where u.id=p_user and u.deleted_at is null
    and coalesce(u.banned_until,'-infinity')<=now() and not (
    coalesce(u.raw_app_meta_data->>'kid_mode','false')='true'
    or coalesce(u.raw_app_meta_data->>'minor','false')='true'
    or coalesce(u.raw_app_meta_data->>'is_minor','false')='true'
    or coalesce(u.raw_app_meta_data->>'restricted','false')='true'
  ));
$$;

-- The app can hide the market until the viewer belongs to the pilot.
create function public.market_can_preview() returns boolean
language sql stable security definer set search_path='' as $$
  select mushiverse_market.allowed_member(auth.uid()) or (
    auth.jwt()->>'aal'='aal2'
    and exists (select 1 from mushiverse_market.operators where user_id=auth.uid()));
$$;
revoke all on function public.market_can_preview() from public,anon;
grant execute on function public.market_can_preview() to authenticated;

-- Operations issue inventory only through this function. A retried issuance
-- reuses its ID, and row locking plus the serial constraint enforce the cap.
create function public.market_issue_card(p_id uuid, p_species text, p_owner uuid, p_edition text default 'standard') returns integer
language plpgsql security definer set search_path = '' as $$
declare existing mushiverse_market.cards; next_serial integer;
begin
  if p_id is null or p_species is null or p_edition is null or p_edition not in ('first','limited','standard')
    or not mushiverse_market.allowed_member(p_owner)
    then raise exception 'issuance_denied'; end if;
  perform pg_catalog.pg_advisory_xact_lock(107006, 1);
  select * into existing from mushiverse_market.cards where id=p_id;
  if found then
    if existing.species_id<>p_species or existing.owner_id<>p_owner or existing.revision<>1 or existing.edition<>p_edition
      then raise exception 'issuance_conflict'; end if;
    return existing.serial;
  end if;
  update mushiverse_market.species set issued=issued+1
    where id=p_species and issued<max_issued returning issued into next_serial;
  if not found then raise exception 'issue_limit'; end if;
  insert into mushiverse_market.cards(id,species_id,owner_id,serial,edition) values(p_id,p_species,p_owner,next_serial,p_edition);
  return next_serial;
end;
$$;
revoke all on function public.market_issue_card(uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.market_issue_card(uuid,text,uuid,text) to service_role;

create function public.market_write(p_action text, p_id uuid, p_card uuid default null,
  p_wanted text default null, p_points integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  offer mushiverse_market.listings;
  offered mushiverse_market.cards;
  payment mushiverse_market.cards;
  completed mushiverse_market.trades;
  active boolean;
begin
  if actor is null or p_id is null or p_action is null or p_action not in ('list','accept','cancel')
    then raise exception 'market_request_invalid'; end if;
  if p_action <> 'cancel' and not mushiverse_market.allowed_member(actor)
    then raise exception 'market_access_denied'; end if;
  -- Serialize this first market pilot, including its pause switch and issuance.
  perform pg_catalog.pg_advisory_xact_lock(107006, 1);
  select enabled into active from mushiverse_market.controls where market='game';
  if p_action <> 'cancel' and active is distinct from true then raise exception 'market_paused'; end if;
  if p_action <> 'cancel' and not mushiverse_market.allowed_member(actor)
    then raise exception 'market_access_denied'; end if;
  select * into offer from mushiverse_market.listings where id=p_id;

  if p_action='list' then
    if offer.id is not null then
      if offer.seller_id=actor and offer.card_id=p_card and offer.wanted_species is not distinct from p_wanted
        and offer.points is not distinct from p_points
        then return jsonb_build_object('id',p_id,'replayed',true); end if;
      raise exception 'listing_conflict';
    end if;
    if p_card is null or ((p_points is null) = (p_wanted is null)) or (p_points is not null and p_points not between 1 and 1000)
      then raise exception 'invalid_offer';
    end if;
    if not exists (select 1 from mushiverse_market.cards where id=p_card and owner_id=actor)
      then raise exception 'card_not_owned'; end if;
    if (select count(*) from mushiverse_market.listings where seller_id=actor and closed_at is null)>=10
      or (select count(*) from mushiverse_market.listings where seller_id=actor and opened_at>now()-interval '1 day')>=25
      then raise exception 'listing_limit'; end if;
    insert into mushiverse_market.listings(id,card_id,seller_id,wanted_species,points)
      values(p_id,p_card,actor,p_wanted,p_points);
    insert into mushiverse_market.audit(actor,action,subject) values(actor,'listed',p_id::text);
  elsif p_action='cancel' then
    if offer.id is null or offer.seller_id<>actor then raise exception 'listing_not_owned'; end if;
    if offer.closed_at is not null then return jsonb_build_object('id',p_id,'replayed',true); end if;
    update mushiverse_market.listings set closed_at=now() where id=p_id;
    insert into mushiverse_market.audit(actor,action,subject) values(actor,'cancelled',p_id::text);
  else
    select * into completed from mushiverse_market.trades where listing_id=p_id;
    if found and completed.buyer_id=actor and completed.swapped_card_id is not distinct from p_card
      then return jsonb_build_object('id',p_id,'replayed',true); end if;
    if offer.id is null or offer.closed_at is not null or offer.seller_id=actor
      or not mushiverse_market.allowed_member(offer.seller_id) then raise exception 'listing_unavailable'; end if;
    select * into offered from mushiverse_market.cards where id=offer.card_id and owner_id=offer.seller_id for update;
    if not found then raise exception 'listing_unavailable'; end if;
    if (select count(*) from mushiverse_market.trades t join mushiverse_market.listings l on l.id=t.listing_id
      where (t.buyer_id=actor or l.seller_id=actor or t.buyer_id=offer.seller_id or l.seller_id=offer.seller_id)
        and t.completed_at>now()-interval '1 day')>=20
      then raise exception 'trade_limit'; end if;

    if offer.points is not null then
      if p_card is not null then raise exception 'invalid_offer'; end if;
      -- A specific copy cannot repeatedly contribute to a quoted market price.
      if exists(select 1 from mushiverse_market.trades t join mushiverse_market.listings l on l.id=t.listing_id
        where l.card_id=offer.card_id and l.points is not null and t.completed_at>now()-interval '7 days')
        then raise exception 'resale_window'; end if;
      update mushiverse_market.accounts set points=points-offer.points where user_id=actor and points>=offer.points;
      if not found then raise exception 'insufficient_market_points'; end if;
      insert into mushiverse_market.accounts(user_id,points) values(offer.seller_id,offer.points)
        on conflict(user_id) do update set points=accounts.points+excluded.points;
    else
      select * into payment from mushiverse_market.cards where id=p_card and owner_id=actor
        and species_id=offer.wanted_species and id<>offer.card_id for update;
      if not found or exists(select 1 from mushiverse_market.listings where card_id=p_card and closed_at is null)
        then raise exception 'swap_card_unavailable'; end if;
      update mushiverse_market.cards set owner_id=offer.seller_id, revision=revision+1 where id=p_card;
    end if;
    update mushiverse_market.cards set owner_id=actor,revision=revision+1 where id=offered.id;
    update mushiverse_market.listings set closed_at=now() where id=p_id;
    insert into mushiverse_market.trades(listing_id,buyer_id,swapped_card_id) values(p_id,actor,p_card);
    insert into mushiverse_market.audit(actor,action,subject) values(actor,'traded',p_id::text);
  end if;
  return jsonb_build_object('id',p_id,'replayed',false);
end;
$$;
revoke all on function public.market_write(text,uuid,uuid,text,integer) from public, anon;
grant execute on function public.market_write(text,uuid,uuid,text,integer) to authenticated;

create table mushiverse_market.watch (
  user_id uuid not null references mushiverse_market.members(user_id),
  species_id text not null references mushiverse_market.species(id),
  wanted boolean not null default false,
  saved_at timestamptz not null default now(),
  primary key(user_id,species_id)
);
alter table mushiverse_market.watch enable row level security;
create function public.market_watch(p_species text,p_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if not mushiverse_market.allowed_member(actor) then raise exception 'market_access_denied'; end if;
  if p_state is null or p_state not in ('favorite','wanted','remove') then raise exception 'invalid_watch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(107006,1);
  if p_state='remove' then
    delete from mushiverse_market.watch where user_id=actor and species_id=p_species;
  else
    if not exists(select 1 from mushiverse_market.watch where user_id=actor and species_id=p_species)
      and (select count(*) from mushiverse_market.watch where user_id=actor)>=100
      then raise exception 'watch_limit'; end if;
    insert into mushiverse_market.watch(user_id,species_id,wanted)
      values(actor,p_species,p_state='wanted')
      on conflict(user_id,species_id) do update set wanted=excluded.wanted,
        saved_at=case when watch.wanted=excluded.wanted then watch.saved_at else excluded.saved_at end;
  end if;
end;
$$;
revoke all on function public.market_watch(text,text) from public,anon;
grant execute on function public.market_watch(text,text) to authenticated;

create function public.market_snapshot(p_query text default '', p_offset integer default 0,
  p_rarity text default null,p_sort text default 'recent',p_watched boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  search text := left(btrim(coalesce(p_query,'')),80);
  offset_rows integer := least(greatest(coalesce(p_offset,0),0),500);
  active boolean;
begin
  select enabled into active from mushiverse_market.controls where market='game';
  if not mushiverse_market.allowed_member(actor)
    then return jsonb_build_object('allowed',false,'enabled',false); end if;
  return jsonb_build_object(
    'allowed',true,'enabled',active,
    'points',coalesce((select points from mushiverse_market.accounts where user_id=actor),0),
    'owned',coalesce((select jsonb_agg(to_jsonb(c)) from (
      select a.id,a.species_id,s.title,s.rarity,a.edition,a.serial,a.revision,a.issued_at,s.issued,s.max_issued,
        exists(select 1 from mushiverse_market.listings l where l.card_id=a.id and l.closed_at is null) as listed
      from mushiverse_market.cards a join mushiverse_market.species s on s.id=a.species_id
      where owner_id=actor order by a.id limit 100
    ) c),'[]'::jsonb),
    'listings',coalesce((select jsonb_agg(to_jsonb(l)) from (
      select offer.id,s.title,s.rarity,a.edition,a.species_id,a.serial,offer.wanted_species,wanted.title as wanted_title,
        offer.points,offer.opened_at,offer.seller_id=actor as own
      from mushiverse_market.listings offer
      join mushiverse_market.cards a on a.id=offer.card_id
      join mushiverse_market.species s on s.id=a.species_id
      left join mushiverse_market.species wanted on wanted.id=offer.wanted_species
      where offer.closed_at is null
        and (offer.seller_id=actor or (active and mushiverse_market.allowed_member(offer.seller_id)))
        and (search='' or strpos(lower(s.title),lower(search))>0 or lower(a.species_id)=lower(search))
        and (p_rarity is null or s.rarity=p_rarity)
        and (p_watched is not true or exists(select 1 from mushiverse_market.watch w where w.user_id=actor and w.species_id=s.id))
      order by case when p_sort='points' then offer.points end asc nulls last,offer.opened_at desc,offer.id
        offset offset_rows limit 25
    ) l),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(to_jsonb(h)) from (
      select t.listing_id,s.title,c.serial,t.completed_at,l.points,t.buyer_id=actor as received
      from mushiverse_market.trades t join mushiverse_market.listings l on l.id=t.listing_id
      join mushiverse_market.cards c on c.id=l.card_id join mushiverse_market.species s on s.id=c.species_id
      where t.buyer_id=actor or l.seller_id=actor order by t.completed_at desc,t.listing_id limit 25
    ) h),'[]'::jsonb),
    'watch',coalesce((select jsonb_agg(jsonb_build_object('id',w.species_id,'title',s.title,'wanted',w.wanted) order by s.title)
      from mushiverse_market.watch w join mushiverse_market.species s on s.id=w.species_id where w.user_id=actor),'[]'::jsonb),
    'alerts',coalesce((select jsonb_agg(to_jsonb(event) order by event.happened_at desc) from (
      select l.id,s.title,l.opened_at as happened_at,'wanted_listing' as kind
      from mushiverse_market.watch w join mushiverse_market.species s on s.id=w.species_id
      join mushiverse_market.cards c on c.species_id=s.id join mushiverse_market.listings l on l.card_id=c.id
      where w.user_id=actor and w.wanted and active and l.closed_at is null and l.seller_id<>actor
        and l.opened_at>greatest(w.saved_at,now()-interval '14 days') and mushiverse_market.allowed_member(l.seller_id)
      union all
      select l.id,s.title,t.completed_at,'trade'
      from mushiverse_market.trades t join mushiverse_market.listings l on l.id=t.listing_id
      join mushiverse_market.cards c on c.id=l.card_id join mushiverse_market.species s on s.id=c.species_id
      where (l.seller_id=actor or t.buyer_id=actor) and t.completed_at>now()-interval '14 days'
      order by happened_at desc limit 25
    ) event),'[]'::jsonb),
    'popularity',coalesce((select jsonb_agg(to_jsonb(r) order by r.completed desc,r.title) from (
      select s.title,count(*) as completed
      from mushiverse_market.trades t join mushiverse_market.listings l on l.id=t.listing_id
      join mushiverse_market.cards c on c.id=l.card_id join mushiverse_market.species s on s.id=c.species_id
      where t.completed_at>now()-interval '30 days'
        and mushiverse_market.allowed_member(t.buyer_id) and mushiverse_market.allowed_member(l.seller_id)
      group by s.id,s.title having count(distinct t.buyer_id)>=3 and count(distinct l.seller_id)>=3
        and count(distinct l.card_id)>=3
      order by completed desc,s.title limit 15
    ) r),'[]'::jsonb),
    'prices',coalesce((select jsonb_agg(to_jsonb(p)) from (
      select s.id,s.title,count(*) as sales,
        round((percentile_cont(0.5) within group(order by l.points))::numeric,1) as median_points,
        case when count(distinct t.buyer_id) filter(where t.completed_at>now()-interval '7 days')>=3
          and count(distinct l.seller_id) filter(where t.completed_at>now()-interval '7 days')>=3
          and count(distinct l.card_id) filter(where t.completed_at>now()-interval '7 days')>=3
        then round((percentile_cont(0.5) within group(order by l.points)
          filter(where t.completed_at>now()-interval '7 days'))::numeric,1) end as last_week_points
      from mushiverse_market.trades t join mushiverse_market.listings l on l.id=t.listing_id
      join mushiverse_market.cards c on c.id=l.card_id join mushiverse_market.species s on s.id=c.species_id
      where l.points is not null and t.completed_at>now()-interval '30 days'
        and (search='' or strpos(lower(s.title),lower(search))>0 or lower(c.species_id)=lower(search))
        and mushiverse_market.allowed_member(t.buyer_id) and mushiverse_market.allowed_member(l.seller_id)
      group by s.id,s.title
      having count(distinct t.buyer_id)>=3 and count(distinct l.seller_id)>=3
        and count(distinct l.card_id)>=3
      order by sales desc,s.id limit 25
    ) p),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.market_snapshot(text,integer,text,text,boolean) from public, anon;
grant execute on function public.market_snapshot(text,integer,text,text,boolean) to authenticated;

create function public.market_verify_certificate(p_id uuid, p_revision integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid(); response jsonb;
begin
  if not mushiverse_market.allowed_member(actor) then raise exception 'market_access_denied'; end if;
  select jsonb_build_object('species',s.title,'serial',c.serial,'issued',s.issued,'maximum',s.max_issued,
    'current',c.revision=p_revision,'your_card',c.owner_id=actor,'edition',c.edition,'rarity',s.rarity,'issued_at',c.issued_at)
  into response from mushiverse_market.cards c join mushiverse_market.species s on s.id=c.species_id
  where c.id=p_id;
  return coalesce(response,'{"current":false,"your_card":false}'::jsonb);
end;
$$;
revoke all on function public.market_verify_certificate(uuid,integer) from public, anon;
grant execute on function public.market_verify_certificate(uuid,integer) to authenticated;

-- No API enables any market. Pause requires allowlisted staff and session MFA.
create function public.market_admin(p_pause text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if auth.jwt()->>'aal' is distinct from 'aal2' or not exists
    (select 1 from mushiverse_market.operators where user_id=actor)
    then raise exception 'market_operator_required'; end if;
  if p_pause is not null then
    perform pg_catalog.pg_advisory_xact_lock(107006,1);
    update mushiverse_market.controls set enabled=false where market=p_pause and enabled;
    if found then insert into mushiverse_market.audit(actor,action,subject) values(actor,'paused',p_pause); end if;
  end if;
  return jsonb_build_object(
    'controls',(select jsonb_object_agg(market,enabled) from mushiverse_market.controls),
    'open_listings',(select count(*) from mushiverse_market.listings where closed_at is null),
    'trades_24h',(select count(*) from mushiverse_market.trades where completed_at>now()-interval '1 day'),
    'suspended_members',(select count(*) from mushiverse_market.members where suspended),
    'repeated_pairs_24h',(select count(*) from (
      select least(l.seller_id,t.buyer_id),greatest(l.seller_id,t.buyer_id)
      from mushiverse_market.trades t join mushiverse_market.listings l on l.id=t.listing_id
      where t.completed_at>now()-interval '1 day'
      group by 1,2 having count(*)>=3
    ) pairs),
    'audit',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from
      (select action,subject,at from mushiverse_market.audit order by id desc limit 100) a)
  );
end;
$$;
revoke all on function public.market_admin(text) from public, anon;
grant execute on function public.market_admin(text) to authenticated;

create table mushiverse_market.point_grants (
  id uuid primary key,
  user_id uuid not null references mushiverse_market.members(user_id),
  points integer not null check (points between 1 and 100),
  source text not null check (source in ('free_activity','pilot_grant')),
  granted_at timestamptz not null default now()
);
alter table mushiverse_market.point_grants enable row level security;
create index market_point_grants_user on mushiverse_market.point_grants(user_id,granted_at desc);

create function public.market_grant_free_points(p_id uuid,p_user uuid,p_points integer,p_source text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare previous mushiverse_market.point_grants;
begin
  if p_id is null or p_points is null or p_points not between 1 and 100 or p_source is null
    or p_source not in ('free_activity','pilot_grant') or not mushiverse_market.allowed_member(p_user)
    then raise exception 'invalid_free_grant'; end if;
  perform pg_catalog.pg_advisory_xact_lock(107006,1);
  select * into previous from mushiverse_market.point_grants where id=p_id;
  if found then
    if previous.user_id=p_user and previous.points=p_points and previous.source=p_source then return false; end if;
    raise exception 'grant_conflict';
  end if;
  if coalesce((select sum(points) from mushiverse_market.point_grants
    where user_id=p_user and granted_at>now()-interval '1 day'),0)+p_points>100
    then raise exception 'daily_grant_limit'; end if;
  insert into mushiverse_market.point_grants(id,user_id,points,source) values(p_id,p_user,p_points,p_source);
  insert into mushiverse_market.accounts(user_id,points) values(p_user,p_points)
    on conflict(user_id) do update set points=accounts.points+excluded.points;
  return true;
end;
$$;
revoke all on function public.market_grant_free_points(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.market_grant_free_points(uuid,uuid,integer,text) to service_role;
