# Unified LR draw rollout (staged)

Owner decision: preserve all legacy device balances and cards. Only new server-earned coins and verified purchased coins qualify for the same 0.01% base LR chance. Old client-held currencies cannot be securely migrated and remain spendable in the original non-LR game. Authenticated non-anonymous users claim new server rewards once per Tokyo date; the new server login-bonus day counter starts at 1. Guest/legacy and kids-mode gameplay remains unchanged. No modification to Apple purchase settlement, refund ledgers, historical ownership or the LR inventory flag.

The UI uses one new common draw action for earned and available purchased coins, preferring earned coins. Internally the ledgers remain separate for audit and recovery. This first safe release does not mix partial balances to pay for a single draw; complete 50/450 coin cost must be payable from one source. A failed/unavailable payment gate does not permit a fallback to fabricated currency.

## Deployment gate
- Staged SQL: `supabase/staged/unified_gacha_earned_v1.sql`. Do not run on production before a disposable Postgres/Supabase integration environment passes the fixture, concurrency checks, role/grant and refund-hold regressions.
- Run `node --test tests/unified-earned-gacha.test.mjs` and the full repo regression CI.
- Test daily claim twice and concurrency/retry across two authenticated test sessions, deterministic LR allocation for both sources including simultaneous draws at stock=2 and stock=3. Assert exact stock cap, serial uniqueness, one debit per receipt, no free-to-paid bypass, paid refund hold, receipt-only recovery, account switch and no stale data. Test offline state, old app compatibility, device account migration and old balances.
- Generate the deployment migration through the supported Supabase migration workflow only after validation; the staged SQL deliberately is outside the auto-applied migrations directory. Record the actual migration ID in Git.
- Deploy the backward-compatible Edge Function before new clients, read-only check stock, then release the client only after native/Web QA, keeping existing IAP gates unchanged. Old clients use their previous actions. No real production test draw, no forced LR, no balance adjustment.
- MUSHIVERSE Connect's inventory read remains authoritative for all LR issuance. Extend its aggregate draw reporting to include new server-earned receipts before exposing combined draw-count metrics; historical offline draws cannot be reconstructed.
