"""Disposable PostgreSQL referral RPC integration, including parallel claims."""
import json, subprocess
from concurrent.futures import ThreadPoolExecutor

def sql(query, *, succeeds=True):
    p=subprocess.run(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-c',query],text=True,capture_output=True)
    if succeeds:
        assert p.returncode==0,p.stderr
        return p.stdout.strip()
    assert p.returncode!=0,query
    return p.stderr

def user(n): return f'00000000-0000-0000-0000-{n:012d}'
def subject(n): return f'{n:064x}'
def rpc(n,action,code=None,*,subj=None,role='service_role'):
    quoted='null' if code is None else "'"+code+"'"
    return json.loads(sql(f"set role {role}; select public.referral_rewards_v1('{user(n)}','{action}',{quoted},'2001-01-01','{subj or subject(n)}')"))
def check(reason,result): assert result=={'ok':False,'reason':reason},result

# Fixture schema is deliberately isolated. No service credentials or project URLs.
sql("""
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users(id uuid primary key, created_at timestamptz not null,
 email_confirmed_at timestamptz, is_anonymous boolean not null default false,
 phone_confirmed_at timestamptz, banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.gacha_earned_wallets(user_id uuid primary key references auth.users(id),balance bigint not null check(balance>=0));
create table public.gacha_coin_wallets(user_id uuid primary key,balance bigint not null);
create table public.purchase_sentinel(user_id uuid primary key,transaction_id text not null);
create table public.card_sentinel(user_id uuid primary key,card_no integer not null);
""")
for n in range(1,28):
    created='2000-01-01' if n in (1,3) else '2002-01-01'
    verified='null' if n==4 else "'2002-01-02'"
    anon='true' if n==5 else 'false'
    sql(f"insert into auth.users(id,created_at,email_confirmed_at,is_anonymous) values('{user(n)}','{created}',{verified},{anon});")
sql(f"""insert into public.gacha_earned_wallets values('{user(1)}',100),('{user(2)}',9);
insert into public.gacha_coin_wallets values('{user(1)}',123),('{user(2)}',456);
insert into public.purchase_sentinel values('{user(1)}','keep-transaction-1');
insert into public.card_sentinel values('{user(2)}',12);""")
subprocess.run(['psql','-X','-q','-v','ON_ERROR_STOP=1','-f','supabase/candidates/first_partner_v1.sql'],check=True)
subprocess.run(['psql','-X','-q','-v','ON_ERROR_STOP=1','-f','supabase/candidates/referral_rewards_v1.sql'],check=True)
subprocess.run(['psql','-X','-q','-v','ON_ERROR_STOP=1','-f','supabase/candidates/referral_monthly_guard_v2.sql'],check=True)
check('unavailable',rpc(1,'status'))
check('unavailable',rpc(2,'claim','MV-0123456789ABCDEF0123'))
assert sql("select count(*) from mushiverse_referral.claims")=='0'
assert sql("select count(*) from mushiverse_referral.identities")=='0'
assert sql("select sum(balance) from public.gacha_earned_wallets")=='109'
assert sql("select has_function_privilege('authenticated','public.referral_rewards_v1(uuid,text,text,timestamptz,text)','execute')")=='f'
assert sql("select has_function_privilege('anon','public.referral_rewards_v1(uuid,text,text,timestamptz,text)','execute')")=='f'
assert sql("select has_table_privilege('service_role','mushiverse_referral.rollout','update')")=='f'
# Explicitly enable only this disposable database after verifying default deny.
sql("update mushiverse_referral.rollout set enabled=true where singleton")
check('verification_required',rpc(4,'status'))
check('verification_required',rpc(5,'status'))
assert rpc(1,'status')=={'ok':True,'code':None,'eligible':False,'claimed':False}
assert rpc(2,'status')=={'ok':True,'code':None,'eligible':False,'claimed':False}
code=rpc(1,'get_code')['code']
# Even with a valid HMAC, banned participants cannot earn or issue a code.
sql(f"update auth.users set banned_until=now()+interval '1 day' where id='{user(6)}'")
check('verification_required',rpc(6,'get_code'))
sql(f"update auth.users set banned_until=null where id='{user(6)}'")
check('tutorial_required',rpc(2,'claim',code))
assert sql("select count(*) from mushiverse_referral.claims")=='0'
assert sql("select sum(balance) from public.gacha_earned_wallets")=='109'
sql("update mushiverse_onboarding.rollout set enabled=true,starts_at='2001-01-01' where singleton")
def proof_rpc(n,call):
    raw=sql(f"set role authenticated;select set_config('request.jwt.claim.sub','{user(n)}',false);select {call}")
    last=raw.splitlines()[-1]
    return json.loads(last) if last.startswith('{') else None
def complete(n):
    assert proof_rpc(n,"public.first_partner_v1('resume')")['stage']=='battle'
    assert proof_rpc(n,"public.first_partner_v1('finish_battle')")['stage']=='battle'
    proof=proof_rpc(n,"public.first_partner_proof_begin_v1()")
    attempt=proof['attempt']
    for i,hand in enumerate(['rock','scissors','paper',proof['finalHand']],1):
        assert proof_rpc(n,f"public.first_partner_proof_step_v1('{attempt}',{i},'{hand}',{str(i==4).lower()})")['accepted']
        if i<4:assert proof_rpc(n,"public.first_partner_v1('finish_battle')")['stage']=='battle'
    assert proof_rpc(n,"public.first_partner_v1('finish_battle')")['stage']=='invite'
for n in [2,*range(6,28)]:complete(n)
assert rpc(2,'status')=={'ok':True,'code':None,'eligible':True,'claimed':False}
assert code.startswith('MV-') and len(code)==23
assert rpc(1,'get_code')['code']==code
check('new_account_only',rpc(3,'claim',code))
selfcode=rpc(2,'get_code')['code']
check('self_referral',rpc(2,'claim',selfcode))
check('invalid_code',rpc(2,'claim','MV-'+'F'*20))
# Concurrent requests and retry after lost acknowledgement: exactly one new receipt.
with ThreadPoolExecutor(max_workers=8) as pool:
    results=list(pool.map(lambda _:rpc(2,'claim',code),range(8)))
assert all(r.get('ok') and r.get('claimed') and r.get('reward')==50 for r in results),results
assert sum(r.get('replayed') is False for r in results)==1,results
assert rpc(2,'claim',code)=={'ok':True,'claimed':True,'replayed':True,'reward':50}
assert rpc(2,'status')['claimed'] and not rpc(2,'status')['eligible']
assert sql("select count(*) from mushiverse_referral.claims")=='1'
assert sql("select count(*) from mushiverse_referral.ledger")=='2'
assert sql("select sum(amount) from mushiverse_referral.ledger")=='100'
assert sql(f"select balance from public.gacha_earned_wallets where user_id='{user(1)}'")=='150'
assert sql(f"select balance from public.gacha_earned_wallets where user_id='{user(2)}'")=='59'
check('already_used_identity',rpc(6,'status',subj=subject(2)))
check('verification_changed',rpc(2,'claim',code,subj=subject(6)))
# Rate limiting commits even failed code tries.
for _ in range(8): check('invalid_code',rpc(7,'claim','MV-'+'F'*20))
check('rate_limited',rpc(7,'claim',code))
# Nine more valid independent users meet inviter cap; tenth is refused.
for n in range(8,17):
    assert rpc(n,'claim',code)['replayed'] is False
check('inviter_monthly_limit',rpc(17,'claim',code))
# On any day after the first, move a receipt to an earlier day of the same month.
# The monthly cap must still block the next claim even when today's total is 9.
if sql("select (extract(day from now() at time zone 'UTC')>1)::text")=='true':
    sql(f"update mushiverse_referral.claims set created_at=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')-interval '1 second' where invitee_user_id='{user(2)}'")
    check('inviter_monthly_limit',rpc(17,'claim',code))
# A prior-month receipt remains a valid idempotent receipt but no longer uses this month's quota.
sql(f"update mushiverse_referral.claims set created_at=(date_trunc('month',now() at time zone 'UTC') at time zone 'UTC')-interval '1 second' where invitee_user_id='{user(2)}'")
assert rpc(2,'claim',code)['replayed'] is True
assert rpc(17,'claim',code)['replayed'] is False
check('inviter_monthly_limit',rpc(19,'claim',code))
assert sql(f"select balance from public.gacha_earned_wallets where user_id='{user(1)}'")=='650'
assert sql("select count(*) from mushiverse_referral.claims")=='11'
assert sql("select count(*) from mushiverse_referral.ledger")=='22'
# A banned inviter cannot receive a further claim; no claim or ledger changes.
sql(f"update auth.users set banned_until=now()+interval '1 day' where id='{user(1)}'")
check('invalid_code',rpc(20,'claim',code))
sql(f"update auth.users set banned_until=null where id='{user(1)}'")
assert sql("select count(*) from mushiverse_referral.claims")=='11'
assert sql("select count(*) from mushiverse_referral.ledger")=='22'
# Recreated identities cannot double claim after account deletion.
sql(f"delete from public.gacha_earned_wallets where user_id='{user(8)}';delete from auth.users where id='{user(8)}'")
check('already_used_identity',rpc(18,'status',subj=subject(8)))
assert sql("select string_agg(balance::text,',' order by balance) from public.gacha_coin_wallets")=='123,456'
assert sql("select transaction_id from public.purchase_sentinel")=='keep-transaction-1'
assert sql("select card_no from public.card_sentinel")=='12'
print('Referral SQL passed: default off, roles, verified owner, self/referral identity, 8 concurrent claims, retry, rate and inviter caps, earned-only wallet and preserved paid/assets.')
