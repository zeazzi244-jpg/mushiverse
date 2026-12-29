"""Actual disposable PostgreSQL RPC, concurrent calls and protected rows."""
import concurrent.futures
import json
import os
import subprocess

assert os.environ.get("PGDATABASE") == "fixture" and os.environ.get("PGUSER") == "fixture"

def query(sql, expected_failure=False):
    result = subprocess.run(["psql", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql], text=True, capture_output=True, timeout=15)
    if expected_failure:
        assert result.returncode != 0, result.stdout
        return result.stderr
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()

def uid(n):
    return f"00000000-0000-4000-8000-{n:012d}"

def call(n, action="claim"):
    raw = query(f"set role authenticated; set request.jwt.claim.sub='{uid(n) if n else ''}'; select public.welcome_reward_v1('{action}');")
    result = json.loads(raw)
    assert result["version"] == "welcome100-v1"
    assert result["amount"] == 100
    if n and action in ('status','claim'):
        assert result["owner"] == uid(n)
    return result["state"]

def balance(n):
    return query(f"select balance from public.gacha_earned_wallets where user_id='{uid(n)}'")

def rights():
    return query("""
    select count(*) from (values ('anon'),('authenticated'),('service_role')) x(role)
    where has_function_privilege(role,'public.welcome_reward_v1(text)','execute')
       or has_function_privilege(role,'mushiverse_welcome.reward(text)','execute')
       or has_table_privilege(role,'mushiverse_welcome.receipts','SELECT,INSERT,UPDATE,DELETE')
       or has_table_privilege(role,'mushiverse_welcome.config','SELECT,INSERT,UPDATE,DELETE');
    """)

assert rights() == "0"
assert query("select count(*) from mushiverse_welcome.config where not enabled and starts_at is null") == "1"
assert query("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='mushiverse_welcome' and c.relkind='r' and c.relrowsecurity") == "2"
assert "permission denied" in query("set role authenticated; select public.welcome_reward_v1('claim');", True)

# Authorization grants only in this local fixture. Still OFF.
query("""
grant usage on schema mushiverse_welcome to authenticated;
grant execute on function mushiverse_welcome.reward(text) to authenticated;
grant execute on function public.welcome_reward_v1(text) to authenticated;
""")
assert call(1) == "off"
assert balance(1) == "987"

# Use one explicit activation timestamp, no retroactive start.
query("update mushiverse_welcome.config set enabled=true,starts_at=clock_timestamp() where singleton")
query("""
insert into auth.users(id,email,created_at,email_confirmed_at,is_anonymous,banned_until,deleted_at)
select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 case when i=9 then '  NEW2@EXAMPLE.INVALID ' else 'new'||i||'@example.invalid' end,
 clock_timestamp(),case when i=4 then null else clock_timestamp() end,
 i=5,case when i=6 then now()+interval '1 day' end,case when i=7 then now() end
from generate_series(2,11)i;
insert into public.gacha_earned_wallets values
 ('00000000-0000-4000-8000-000000000003',75,8,5,date '2026-12-22'),
 ('00000000-0000-4000-8000-000000000010',9223372036854775807,2,2,null);
create table fixture_audit.snapshot as select fixture_audit.protected() fingerprints;
""")
assert call(None) == "unavailable"
assert call(1,"status") == "ineligible"
assert call(1) == "ineligible"
for n in (4,5,6,7,999):
    assert call(n) == "ineligible", n
assert call(2, "status") == "ready"
assert balance(2) == "" and query("select count(*) from mushiverse_welcome.receipts") == "0"
assert "permission denied" in query(f"set role anon; set request.jwt.claim.sub='{uid(2)}'; select public.welcome_reward_v1('claim');", True)
assert "permission denied" in query(f"set role authenticated; select * from mushiverse_welcome.receipts;", True)
assert "permission denied" in query(f"set role authenticated; update mushiverse_welcome.config set enabled=true;", True)
assert call(2,"forged") == "unavailable"

# Concurrent independent sessions, all see one receipt; wallet exactly 100.
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
    results = list(pool.map(lambda _: call(2), range(12)))
assert results == ["received"]*12, results
assert balance(2) == "100"
assert query(f"select count(*) from mushiverse_welcome.receipts where user_id='{uid(2)}'") == "1"
assert call(2, "status") == "received"
assert call(2) == "received" and balance(2) == "100"
# Server-side recreated normalized-email duplicate, separate UID.
assert call(9) == "ineligible" and balance(9) == ""
# Existing earned balance and login-bonus fields preserved.
assert call(3) == "received" and balance(3) == "175"
assert query(f"select bonus_day||','||streak||','||last_claim from public.gacha_earned_wallets where user_id='{uid(3)}'") == "8,5,2026-12-22"

# Overflow proves the receipt and credit are atomic: no partial receipt.
assert "bigint out of range" in query(f"set role authenticated; set request.jwt.claim.sub='{uid(10)}'; select public.welcome_reward_v1('claim');", True)
assert query(f"select count(*) from mushiverse_welcome.receipts where user_id='{uid(10)}'") == "0"
assert balance(10) == "9223372036854775807"
# Budget off, retry next day / when capacity is available, no claim consumed.
query("update mushiverse_welcome.config set daily_limit=2 where singleton")
assert call(8,"status") == "deferred" and call(8)=="deferred" and balance(8)==""
query("update mushiverse_welcome.config set daily_limit=3 where singleton")
assert call(8) == "received" and balance(8) == "100"
assert query("select sum(amount) from mushiverse_welcome.receipts") == "300"
# Explicit emergency stop, existing balances always preserved.
query("update mushiverse_welcome.config set enabled=false where singleton")
assert call(11) == "off" and balance(11) == ""
assert call(2) == "off" and balance(2) == "100"
query("revoke all on function public.welcome_reward_v1(text),mushiverse_welcome.reward(text) from public,anon,authenticated,service_role; revoke all on schema mushiverse_welcome from public,anon,authenticated,service_role")
assert rights() == "0"
assert query("select fixture_audit.protected()=(select fingerprints from fixture_audit.snapshot)") == "t"
assert query("select enabled from mushiverse_welcome.config") == "f"
print("PASS: OFF + ACL, old/invalid accounts, fresh confirmed account, 12 concurrent exact-once calls, normalized email dedup, existing bonus fields, atomic overflow rollback, daily cap, stop, protected assets unchanged.")
