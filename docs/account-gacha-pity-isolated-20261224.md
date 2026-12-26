# Account gacha pity candidate – disposable database only
Owner selected: carry forward provable stored draws only. LR retains original conditional base lottery
(80% N × 0.000125 = 0.01% before stock depletion); LR satisfies both streak guarantees.
The device's historical coins, starter gifts, and unverifiable history are excluded.

This candidate is not under supabase/migrations and must not be deployed. CI uses a disposable PostgreSQL 15 database named fixture. It replaces the three test RPCs **only there**, makes no production calls, and uses synthetic receipts and accounts.
The server-recorded order inside each receipt is trusted; timestamps/IDs aren't chronological proof across receipts. If no stored receipt includes a qualifying rarity, all such known draws count. Otherwise the minimum trailing misses in any qualifying receipt is a provable lower bound across every possible ordering. Counters cap at 29/99 on migration. Actual historic data integrity and whether all historical receipts are present still need read-only review; conflicting/invalid history fails closed, no retroactive rewards or asset edits.

Candidate: user and receipt-ID transaction locks; check both receipt ledgers before funding, normalize UUIDs; source preference unchanged, no partial debit. Base odds and LR are sampled first; pity changes only non-LR rarity. Each committed card increments or resets both counters (one or ten); receipt-only, replays, failures and refund-held paid draws do not update. Private schema, RLS defense, revoked client privileges. The original protected 3D branch and signature run are not modified.

Before any production migration: independently review exact production schema/grants, historical completeness, legacy paid receipt lookup/account binding and cross-route ID policy, starter exclusion, status/client translations and truthful odds; verify equivalent real backend paths in same-version isolated DB, refund concurrency and forced rollback. The fixture is a functional prototype, not deployment approval. No Apple IAP price or other production settings changed.
