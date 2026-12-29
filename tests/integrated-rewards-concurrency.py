"""Disposable fixture only: welcome and referral race on the same earned wallet."""
import json, subprocess
from concurrent.futures import ThreadPoolExecutor

def sql(q):
    r=subprocess.run(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-c',q],capture_output=True,text=True,timeout=25)
    assert r.returncode==0,r.stderr
    return r.stdout.strip()
assert sql("select current_database()||':'||current_user")=="fixture:fixture"
assert sql("select count(*) from mushiverse_welcome.config where not enabled and starts_at is null")=="1"
assert sql("select count(*) from mushiverse_referral.rollout_100 where not enabled and open_at is null")=="1"
sql("grant usage on schema mushiverse_welcome to authenticated; grant execute on function mushiverse_welcome.reward(text),public.welcome_reward_v1(text) to authenticated")
def welcome(i):
    return json.loads(sql(f"set role authenticated; select set_config('request.jwt.claim.sub',('20000000-0000-4000-8000-'||lpad('{i}',12,'0')),false); select public.welcome_reward_v1('claim')").splitlines()[-1])
def referral(i,action='claim',code=None):
    c=f"'{code}'" if code else "NULL"
    return json.loads(sql(f"select public.referral_rewards_100(fixture_user({i}),'{action}',{c},now()-interval '3 days',fixture_subject({i}))"))
assert welcome(1)['state']=='off'
assert referral(4,'status')['reason']=='unavailable'
assert sql("select referral_fixture.protected()=(select fingerprint from referral_fixture.audit)")=='t'
assert sql("select count(*) from ((select * from public.gacha_earned_wallets except select * from referral_fixture.wallet_before) union all (select * from referral_fixture.wallet_before except select * from public.gacha_earned_wallets)) q")=='0'
sql("""
update mushiverse_referral.rollout set enabled=true where singleton;
update mushiverse_referral.rollout_100 set enabled=true,open_at=clock_timestamp() where singleton;
update mushiverse_welcome.config set enabled=true,starts_at=clock_timestamp() where singleton;
insert into auth.users(id,email,created_at,email_confirmed_at,is_anonymous)
values(fixture_user(25),'25@fixture.invalid',clock_timestamp(),clock_timestamp(),false);
insert into mushiverse_onboarding.partners values(fixture_user(25),'invite');
insert into mushiverse_onboarding.lesson_proof values(fixture_user(25),4);
insert into public.gacha_earned_wallets values(fixture_user(25),0,9,3,'2026-01-01');
insert into public.gacha_coin_wallets values(fixture_user(25),71);
create table referral_fixture.integrated_audit as select referral_fixture.protected() fingerprint;
""")
assert welcome(1)['state']=='ineligible'
code=referral(1,'get_code')['code']
with ThreadPoolExecutor(max_workers=16) as pool:
    pending=[pool.submit(welcome,25) if i%2==0 else pool.submit(referral,25,'claim',code) for i in range(24)]
    out=[f.result() for f in pending]
assert all(x['state']=='received' for x in out[::2]),out
assert sum(x.get('reward')==100 and x.get('replayed') is False for x in out[1::2])==1,out
assert sum(x.get('reward')==100 and x.get('replayed') is True for x in out[1::2])==11,out
assert sql("select balance from public.gacha_earned_wallets where user_id=fixture_user(25)")=='200'
assert sql("select balance from public.gacha_earned_wallets where user_id=fixture_user(1)")=='650'
assert sql("select count(*) from mushiverse_welcome.receipts where user_id=fixture_user(25) and amount=100")=='1'
assert sql("select count(*) from mushiverse_referral.claims where invitee_user_id=fixture_user(25)")=='1'
assert sql("select count(*) from mushiverse_referral.ledger where amount=100")=='2'
assert sql("select count(*) from mushiverse_referral.ledger where amount=50")=='2'
assert sql("select bonus_day||':'||streak||':'||last_claim from public.gacha_earned_wallets where user_id=fixture_user(25)")=='9:3:2026-01-01'
assert sql("select referral_fixture.protected()=(select fingerprint from referral_fixture.integrated_audit)")=='t'
assert sql("select count(*) from (select receipt from referral_fixture.historical except select to_jsonb(l) from mushiverse_referral.ledger l) x")=='0'
sql("update mushiverse_welcome.config set enabled=false where singleton; update mushiverse_referral.rollout_100 set enabled=false where singleton")
assert welcome(25)['state']=='off'
assert referral(25,'status')['reason']=='unavailable'
assert sql("select balance from public.gacha_earned_wallets where user_id=fixture_user(25)")=='200'
print('PASS: OFF migrations preserve wallets; 24 concurrent welcome/referral requests, invitee +200, inviter +100 exactly once, existing 50 receipts and protected paid/card/IAP assets unchanged; separate stop gates')
