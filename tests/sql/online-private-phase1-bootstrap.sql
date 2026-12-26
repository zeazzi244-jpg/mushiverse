\set ON_ERROR_STOP on
\ir friend-duel-bootstrap.sql
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{"is_anonymous":false}'::jsonb$$;
\ir ../../supabase/migrations/20261224183000_pvp_schema_foundation.sql
\ir ../../supabase/migrations/20261224184500_pvp_atomic_lobby.sql
\ir ../../supabase/migrations/20261224190000_pvp_friend_and_private_moves.sql
\ir ../../supabase/candidates/online_private_phase1_v2.sql
