-- Isolated candidate only; no wallet writes, no reward handling.
begin;
create schema mushiverse_friend_duel;
revoke all on schema mushiverse_friend_duel from public,anon,authenticated,service_role;
create table mushiverse_friend_duel.matches(
 id uuid primary key default gen_random_uuid(), relationship uuid not null,
 a uuid not null references auth.users(id) on delete cascade,
 b uuid not null references auth.users(id) on delete cascade,
 a_card jsonb not null,b_card jsonb,
 phase text not null default 'invited' check(phase in('invited','init','playing','finished','expired','declined','cancelled')),
 turn integer not null default 0, revision integer not null default 0,
 deadline timestamptz not null default(now()+interval '5 minutes'), game jsonb,
 a_hand text,b_hand text,a_special boolean,b_special boolean,
 created_at timestamptz not null default now(),
 check(a<>b),check(a_hand is null or a_hand in('rock','scissors','paper')),
 check(b_hand is null or b_hand in('rock','scissors','paper'))
);
create index friend_duel_a on mushiverse_friend_duel.matches(a,created_at desc);
create index friend_duel_b on mushiverse_friend_duel.matches(b,created_at desc);
alter table mushiverse_friend_duel.matches enable row level security;
revoke all on mushiverse_friend_duel.matches from public,anon,authenticated,service_role;
-- One common, server-only ownership source. A first-partner receipt is a card,
-- not a purchased/earned draw: never fabricate a zero-cost wallet transaction.
-- The starter candidate may not be installed yet; existing installations behave
-- exactly as before. The private helper is callable only by its owning server RPC.
create function mushiverse_friend_duel.owned_receipt_items(p_uid uuid) returns setof jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
 return query select item
 from (select results from public.gacha_earned_draws where user_id=p_uid union all
       select results from public.gacha_paid_draws where user_id=p_uid) receipts
 cross join lateral jsonb_array_elements(receipts.results) item;
 if pg_catalog.to_regclass('mushiverse_onboarding.partners') is not null then
  return query select jsonb_build_object('card_id',pg_catalog.substring(partner.card_id,12)::integer,'rarity','N')
  from mushiverse_onboarding.partners partner
  where partner.owner=p_uid and partner.card_id ~ '^mv-classic-(00[1-9]|0[1-3][0-9]|040)$';
 end if;
end;
$$;
revoke all on function mushiverse_friend_duel.owned_receipt_items(uuid) from public,anon,authenticated,service_role;
create function mushiverse_friend_duel.owned(p_uid uuid,p_id integer) returns jsonb
language sql stable security invoker set search_path='' as $$
 select case when count(*)>0 then jsonb_build_object('card_id',p_id,'copies',least(count(*),100),
  'rarity',(array_agg(c->>'rarity' order by array_position(array['N','R','SR','SSR'],c->>'rarity') desc))[1]) end
 from mushiverse_friend_duel.owned_receipt_items(p_uid) c
 where p_id between 1 and 100 and c->'card_id'=to_jsonb(p_id) and c->>'rarity' in ('N','R','SR','SSR')
$$;
revoke all on function mushiverse_friend_duel.owned(uuid,integer) from public,anon,authenticated,service_role;
create function mushiverse_friend_duel.allowed(p_rel uuid,p_a uuid,p_b uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select mushiverse_friends.eligible(p_a) and mushiverse_friends.eligible(p_b)
  and exists(select 1 from mushiverse_friends.pairs where id=p_rel and lo=least(p_a,p_b) and hi=greatest(p_a,p_b) and state='accepted')
  and exists(select 1 from mushiverse_friends.members where uid=p_a and active)
  and exists(select 1 from mushiverse_friends.members where uid=p_b and active)
  and not exists(select 1 from mushiverse_friends.blocks where (blocker=p_a and blocked=p_b) or(blocker=p_b and blocked=p_a))
$$;
revoke all on function mushiverse_friend_duel.allowed(uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Service role only. All mutations serialized with the friendship/block lock;
-- production scaling requires profiling and replacing global lock after review.
-- Raw internal match is returned to trusted service only, NEVER browser.
create function public.friend_duel_v1(p_uid uuid,p_action text,p_match uuid default null,p_rel uuid default null,p_card integer default null,
 p_turn integer default null,p_hand text default null,p_special boolean default null,p_revision integer default null,p_game jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m mushiverse_friend_duel.matches%rowtype; p mushiverse_friends.pairs%rowtype; peer uuid;c jsonb;
 ts timestamptz; bad jsonb:='{"ok":false,"reason":"unavailable"}'; invalid jsonb:='{"ok":false,"reason":"invalid"}';
begin
 if p_uid is null or p_action not in('list','cards','invite','accept','decline','cancel','status','hand','initialize','settle') then return bad; end if;
 if not mushiverse_friends.eligible(p_uid) then return bad; end if;
 perform pg_advisory_xact_lock(726061,1);
 ts:=clock_timestamp();
 if p_action='cards' then
  return jsonb_build_object('ok',true,'cards',coalesce((select jsonb_agg(s order by (s->>'card_id')::integer) from
   (select jsonb_build_object('card_id',(item->>'card_id')::integer,'copies',least(count(*),100),
      'rarity',(array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]) s
    from mushiverse_friend_duel.owned_receipt_items(p_uid) item
    where item->>'card_id' in (select generate_series(1,100)::text) and jsonb_typeof(item->'card_id')='number' and item->>'rarity' in ('N','R','SR','SSR')
    group by item->>'card_id') cards),'[]'::jsonb),'server_now',clock_timestamp());
 elsif p_action='list' then
  -- Only participant rows; filter revoked connections, no card IDs/choices here.
  return jsonb_build_object('ok',true,'items',coalesce((select jsonb_agg(to_jsonb(x)) from
    (select id,relationship,case when a=p_uid then 'outgoing' else 'incoming' end direction,phase,deadline
     from mushiverse_friend_duel.matches where p_uid in(a,b) and phase in('invited','init','playing') and
     mushiverse_friend_duel.allowed(relationship,a,b) and (phase<>'invited' or deadline>ts) order by created_at desc limit 20)x),'[]'::jsonb),'server_now',clock_timestamp());
 elsif p_action='invite' then
  select * into p from mushiverse_friends.pairs where id=p_rel and p_uid in(lo,hi);
  if not found then return invalid; end if;
  peer:=case when p.lo=p_uid then p.hi else p.lo end;
  if not mushiverse_friend_duel.allowed(p_rel,p_uid,peer) then return invalid; end if;
  c:=mushiverse_friend_duel.owned(p_uid,p_card);if c is null then return '{"ok":false,"reason":"not_owned"}'; end if;
  -- Expire stale invited/playing-without-both-locks rows before admission.
  update mushiverse_friend_duel.matches set phase='expired',a_hand=null,b_hand=null,
    a_special=null,b_special=null,revision=revision+1
   where (p_uid in(a,b) or peer in(a,b)) and phase in('invited','playing') and deadline<=ts
     and (phase='invited' or a_hand is null or b_hand is null);
  select * into m from mushiverse_friend_duel.matches where relationship=p_rel and a=p_uid and b=peer and phase='invited' and deadline>ts;
  if found then return jsonb_build_object('ok',true,'match',to_jsonb(m),'server_now',clock_timestamp());end if;
  if exists(select 1 from mushiverse_friend_duel.matches where phase in('invited','init','playing') and (p_uid in(a,b) or peer in(a,b))) then return '{"ok":false,"reason":"busy"}'; end if;
  if (select count(*) from mushiverse_friend_duel.matches where a=p_uid and created_at>ts-interval '1 hour')>=10 then return '{"ok":false,"reason":"rate_limited"}'; end if;
  insert into mushiverse_friend_duel.matches(relationship,a,b,a_card,deadline) values(p_rel,p_uid,peer,c,ts+interval '5 minutes') returning * into m;
 else
  select * into m from mushiverse_friend_duel.matches where id=p_match and p_uid in(a,b) for update;
  if not found then return invalid; end if;
  if not mushiverse_friend_duel.allowed(m.relationship,m.a,m.b) then
   if m.phase in('invited','init','playing') then
    update mushiverse_friend_duel.matches set phase='cancelled',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id;
   end if;
   -- do not return any data after block/remove/eligibility loss.
   return '{"ok":false,"reason":"ended"}';
  end if;
  if m.phase in('invited','playing') and m.deadline<=ts and (m.phase='invited' or m.a_hand is null or m.b_hand is null) then
   update mushiverse_friend_duel.matches set phase='expired',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id returning * into m;
  end if;
  if p_action='status' then null;
  elsif p_action='accept' then
   if p_uid<>m.b then return invalid;end if;
   if m.phase='init' or m.phase='playing' then return jsonb_build_object('ok',true,'match',to_jsonb(m),'server_now',clock_timestamp());end if;
   if m.phase<>'invited' then return invalid;end if;
   c:=mushiverse_friend_duel.owned(p_uid,p_card);if c is null then return '{"ok":false,"reason":"not_owned"}';end if;
   -- Revalidate inviter ownership before beginning.
   if mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::integer) is null then return invalid;end if;
   update mushiverse_friend_duel.matches set phase='init',b_card=c,revision=revision+1 where id=m.id returning * into m;
  elsif p_action='decline' and m.phase='invited' and p_uid=m.b then
   update mushiverse_friend_duel.matches set phase='declined',revision=revision+1 where id=m.id returning * into m;
  elsif p_action='cancel' and m.phase in('invited','init','playing') then
   update mushiverse_friend_duel.matches set phase='cancelled',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id returning * into m;
  elsif p_action='hand' then
   if m.phase='playing' and p_turn=m.turn and ts<m.deadline and p_hand in('rock','scissors','paper') and p_special is not null then
    if p_uid=m.a and m.a_hand is null then
      update mushiverse_friend_duel.matches set a_hand=p_hand,a_special=p_special,revision=revision+1 where id=m.id returning * into m;
    elsif p_uid=m.b and m.b_hand is null then
      update mushiverse_friend_duel.matches set b_hand=p_hand,b_special=p_special,revision=revision+1 where id=m.id returning * into m;
    end if;
   end if;
  elsif p_action='initialize' then
   if m.phase='init' and p_revision=m.revision and jsonb_typeof(p_game)='object' and p_game->>'turn'='0' then
    update mushiverse_friend_duel.matches set phase='playing',game=p_game,deadline=ts+interval '10 seconds',revision=revision+1 where id=m.id returning * into m;
   end if;
  elsif p_action='settle' then
   if m.phase='playing' and p_revision=m.revision and m.a_hand is not null and m.b_hand is not null
      and jsonb_typeof(p_game)='object' and p_game->>'turn'=(m.turn+1)::text then
    if p_game->>'winner' is not null and not((p_game->>'winner'='player' and p_game->'cpu'->0->>'hp'='0') or(p_game->>'winner'='cpu' and p_game->'player'->0->>'hp'='0')) then return invalid;end if;
    update mushiverse_friend_duel.matches set phase=case when p_game->>'winner' is null then 'playing' else 'finished' end,game=p_game,
    turn=turn+1,deadline=ts+interval '10 seconds',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id returning * into m;
   end if;
  else return invalid;
  end if;
 end if;
 return jsonb_build_object('ok',true,'match',to_jsonb(m),'server_now',clock_timestamp());
end$$;
revoke all on function public.friend_duel_v1(uuid,text,uuid,uuid,integer,integer,text,boolean,integer,jsonb) from public,anon,authenticated;
grant execute on function public.friend_duel_v1(uuid,text,uuid,uuid,integer,integer,text,boolean,integer,jsonb) to service_role;
commit;
