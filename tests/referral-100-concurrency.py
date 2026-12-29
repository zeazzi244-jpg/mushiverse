"""Real disposable PostgreSQL concurrency; fixture-only identity."""
import json, subprocess
from concurrent.futures import ThreadPoolExecutor

def sql(q, check=True):
    r=subprocess.run(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-c',q],capture_output=True,text=True)
    if check and r.returncode: raise AssertionError(r.stderr)
    return r.stdout.strip() if check else r
assert sql("select current_database()||':'||current_user")=='fixture:fixture'
def call(i,action='claim',code=None):
    c=f"'{code}'" if code else 'NULL'
    return json.loads(sql(f"select public.referral_rewards_100(fixture_user({i}),'{action}',{c},now()-interval '3 days',fixture_subject({i}))"))
code=call(1,'get_code')['code']
with ThreadPoolExecutor(max_workers=12) as pool:
    results=list(pool.map(lambda _:call(5,code=code),range(12)))
assert len([r for r in results if r.get('reward')==100 and r.get('replayed') is False])==1,results
assert len([r for r in results if r.get('reward')==100 and r.get('replayed') is True])==11,results
own=call(14,'get_code')['code']
assert call(14,code=own)['reason']=='self_referral'
with ThreadPoolExecutor(max_workers=8) as pool:
    results=list(pool.map(lambda i:call(i,code=code),range(6,14)))
assert len([r for r in results if r.get('reward')==100 and r.get('replayed') is False])==7,results
assert len([r for r in results if r.get('reason')=='inviter_monthly_limit'])==1,results
for i in range(8): assert call(15,code='MV-'+'0'*20)['reason']=='invalid_code'
assert call(15,code='MV-'+'0'*20)['reason']=='rate_limited'
overflow=call(19,'get_code')['code']
res=sql(f"select public.referral_rewards_100(fixture_user(18),'claim','{overflow}',now()-interval '3 days',fixture_subject(18))",False)
assert res.returncode != 0 and 'out of range' in res.stderr,res.stderr
assert sql('select count(*) from mushiverse_referral.claims where invitee_user_id=fixture_user(18)')=='0'
assert sql('select count(*) from public.gacha_earned_wallets where user_id=fixture_user(18)')=='0'
assert sql('select count(*) from mushiverse_referral.ledger where amount=100')=='18'
assert sql('select count(*) from mushiverse_referral.ledger where amount=50')=='2'
assert sql('select count(*) from mushiverse_referral.claims')=='10'
assert sql('select balance from public.gacha_earned_wallets where user_id=fixture_user(1)')=='1450'
assert sql('select balance from public.gacha_earned_wallets where user_id=fixture_user(5)')=='100'
assert sql('select count(*) from (select receipt from referral_fixture.historical except select to_jsonb(l) from mushiverse_referral.ledger l) x')=='0'
assert sql('select count(*) from (select receipt from referral_fixture.old_claims except select to_jsonb(c) from mushiverse_referral.claims c) x')=='0'
assert sql('select referral_fixture.protected()=(select fingerprint from referral_fixture.audit)')=='t'
sql('update mushiverse_referral.rollout_100 set enabled=false where singleton')
assert call(16,code=code)['reason']=='unavailable'
assert json.loads(sql("select public.referral_rewards_v1(fixture_user(16),'claim',NULL,now()-interval '3 days',fixture_subject(16))"))['reason']=='unavailable'
print('PASS: 12 duplicate requests, 8 simultaneous near cap, self / rate limits, atomic overflow rollback, 50 receipts preserved, 18 new 100 entries, 10 protected fingerprints unchanged, rollback remains OFF')
