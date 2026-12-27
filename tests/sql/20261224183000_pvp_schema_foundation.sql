-- MUSHIVERSE PvP v1: schema foundation only. NOT applied to production by this commit.
-- Matchmaking/settlement must be implemented as authenticated server transactions.
create table if not exists public.pvp_matches (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('friend','random')),
  room_code text unique check (room_code is null or room_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  player_one uuid not null references auth.users(id),
  player_two uuid references auth.users(id),
  status text not null default 'waiting' check (status in ('waiting','ready','playing','completed','cancelled')),
  round_number integer not null default 0 check (round_number >= 0),
  player_one_hp integer,
  player_two_hp integer,
  winner uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  constraint pvp_distinct_players check (player_two is null or player_two <> player_one),
  constraint pvp_winner_participant check (winner is null or winner = player_one or winner = player_two),
  constraint pvp_hp_nonnegative check ((player_one_hp is null or player_one_hp >= 0) and (player_two_hp is null or player_two_hp >= 0)),
  constraint pvp_room_mode check (mode = 'friend' or room_code is null)
);
create index if not exists pvp_matches_waiting_idx on public.pvp_matches(mode, created_at) where status = 'waiting';
create index if not exists pvp_matches_p1_idx on public.pvp_matches(player_one, created_at desc);
create index if not exists pvp_matches_p2_idx on public.pvp_matches(player_two, created_at desc);

create table if not exists public.pvp_rounds (
  match_id uuid not null references public.pvp_matches(id) on delete cascade,
  round_number integer not null check (round_number >= 1),
  player_one_move text check (player_one_move in ('rock','paper','scissors')),
  player_two_move text check (player_two_move in ('rock','paper','scissors')),
  deadline_at timestamptz not null,
  resolved_at timestamptz,
  primary key(match_id,round_number)
);
-- Never expose pending moves to a client through the Data API.
alter table public.pvp_matches enable row level security;
alter table public.pvp_rounds enable row level security;
revoke all on public.pvp_matches from anon, authenticated;
revoke all on public.pvp_rounds from anon, authenticated;
-- Server-side API must check auth.uid(), eligibility, cooldown, locking and replay.
-- No permissive RLS policies, client writes, or settlement grants are added here.
