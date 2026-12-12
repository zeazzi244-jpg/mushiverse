-- Private OAuth state only. No changes to game, billing or authentication rows.
create schema mv_connect;
revoke all on schema mv_connect from public, anon, authenticated, service_role;
create table mv_connect.grants (
  digest bytea primary key, actor uuid not null, session_id uuid not null,
  challenge text, expires timestamptz not null, bucket timestamptz, calls int not null default 0
);
alter table mv_connect.grants enable row level security;
revoke all on table mv_connect.grants from public, anon, authenticated, service_role;

create function mv_connect.eligible(actor uuid, sid uuid) returns boolean
language sql stable set search_path='' as $$
 select exists (
   select from public.apple_refund_operators o
   join public.moderator_accounts m using(user_id)
   join auth.users u on u.id=o.user_id
   join auth.sessions s on s.user_id=u.id and s.id=sid
   join auth.mfa_factors f on f.user_id=u.id and f.id=s.factor_id and f.status='verified'
   where u.id=actor and u.deleted_at is null and coalesce(u.banned_until,'-infinity')<=now()
   and s.aal='aal2' and s.oauth_client_id is null and coalesce(s.not_after,'infinity')>now()
 ) and (select count(*) from public.apple_refund_operators)=1
$$;

create function public.mv_connect_approve(p_challenge text) returns text
language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  sid uuid := (auth.jwt()->>'session_id')::uuid;
  code text := replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 if auth.jwt()->>'aal' is distinct from 'aal2' or not mv_connect.eligible(who,sid)
    or p_challenge is null or p_challenge !~ '^[A-Za-z0-9_-]{43}$'
 then raise insufficient_privilege; end if;
 delete from mv_connect.grants where expires<=now() or actor=who;
 insert into mv_connect.grants(digest,actor,session_id,challenge,expires)
 values(sha256(convert_to(code,'UTF8')),who,sid,p_challenge,now()+interval '90 seconds');
 return code;
end $$;
revoke all on function public.mv_connect_approve(text) from public,anon,authenticated,service_role;
grant execute on function public.mv_connect_approve(text) to authenticated;

create function public.mv_connect_exchange(p_code text,p_challenge text,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then return false; end if;
 update mv_connect.grants set digest=decode(p_digest,'hex'),challenge=null,expires=now()+interval '15 minutes'
 where digest=sha256(convert_to(p_code,'UTF8')) and challenge=p_challenge and expires>now()
 and mv_connect.eligible(actor,session_id);
 return found;
end $$;
revoke all on function public.mv_connect_exchange(text,text,text) from public,anon,authenticated;
grant execute on function public.mv_connect_exchange(text,text,text) to service_role;

create function mv_connect.snapshot() returns jsonb language sql stable set search_path='' as $report$
-- REPORT_SQL
$report$;

create function public.mv_connect_read(p_digest text,p_snapshot boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then return null; end if;
 update mv_connect.grants set bucket=date_trunc('minute',now()),
 calls=case when bucket=date_trunc('minute',now()) then least(calls+1,61) else 1 end
 where digest=decode(p_digest,'hex') and challenge is null and expires>now()
 and mv_connect.eligible(actor,session_id) returning calls into n;
 if not found then return null; end if;
 if n>60 then return jsonb_build_object('limited',true); end if;
 return jsonb_build_object('authorized',true,'snapshot',case when p_snapshot then mv_connect.snapshot() end);
end $$;
revoke all on function public.mv_connect_read(text,boolean) from public,anon,authenticated;
grant execute on function public.mv_connect_read(text,boolean) to service_role;
revoke all on all functions in schema mv_connect from public,anon,authenticated,service_role;
