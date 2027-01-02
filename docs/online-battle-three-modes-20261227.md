# MUSHIVERSE online battle implementation contract (2026-12-27)

Status: development specification only; not shipped or wired to UI.

## Modes
- CPU: existing local AI, no online dependency.
- Ranked: authenticated automatic matchmaking, server-authoritative rating, global leaderboard.
- Friend: private room with user-selected passphrase (Unicode Japanese and ASCII accepted), no rating change. Never require six digits.

## Shared gameplay
One owned insect card per player; simultaneous secret rock/paper/scissors selection with 10-second server deadline. Resolve immediately after both choices are committed. HP reaches zero => KO. Damage, special move, HP and outcome are computed by server from validated card snapshots, never trusted from client.

## Friend room protocol
- create(passphrase): normalize Unicode NFC, 1–64 Unicode code points, reject control characters and excessive byte size; return random opaque roomId and separate short shareable room code.
- join(roomId, passphrase): exact match after normalization; rate limit attempts, no plaintext passphrase in logs or analytics, store only keyed verifier, expiry and capacity 2.
- Collision-safe: passphrase is not a unique room identifier; roomId identifies the room. Multiple rooms may use the same passphrase.
- Private room not listed in public matchmaking; only authenticated participants may read events.
- Host can cancel; expired/abandoned rooms cleaned up.

## Ranked protocol
- Authenticated queue join/leave; one active queue or match per user; match skill and region gradually with bounded expansion.
- Server checks card ownership, match participant IDs, round sequencing, one action per player per round, monotonic deadline, idempotent submission.
- Never transmit an opponent's hand before both committed or timeout. Do not reveal hidden hands via realtime subscriptions.
- Rating updates exactly once for finalized eligible ranked matches, never for CPU/friend.
- Disconnect grace and deterministic timeout/forfeit; reconnection snapshot, anti-replay tokens, audited outcomes.

## Safe integration checklist
1. Inspect existing battle UI, server WebSocket and Supabase auth/RLS; reuse infrastructure, do not create a new app.
2. Add three mode choices to battle screen, preserve existing CPU flow.
3. Implement isolated server room lifecycle and authoritative round resolution with tests.
4. Implement friend UI create/join/reconnect and two-device tests.
5. Implement ranked queue, ratings and leaderboard with concurrency and fraud tests.
6. Run complete CI and owner-only TestFlight before any public rollout.

No production migrations, wallet/IAP changes, free-to-paid infrastructure, or public deployment without separate verification. Keep all current user cards, balances and purchase records untouched.
