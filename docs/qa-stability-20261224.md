# MUSHIVERSE QA checkpoint — 2026-12-24
Private branch only. Reference snapshot beb4c27c3faa94c2847a29ebdfa70e9d7a76a349,
merged privately from the earlier shared a6eac8cd. The protected battle-v2.html
and battle-sfx.mjs are exact shared-source blobs; battle-3d-prototype.html
unchanged. No direct protected edits. No real accounts, purchases, server data,
wallets, catalogues, payment settings, signing or public deployment were used.

## Issue register (24 repair groups, 1 unresolved major gap)
| ID | Severity | Reproduction/evidence and repair |
|---|---|---|
| B01 | high | Shared retained training HTML imports battle-webgl-model.mjs that was excluded from the native bundle, preventing all imports from evaluating. Package exact local dependencies; validate transitive literal module references, while excluding standalone prototype page. |
| B02 | medium | Retained renderer scheduled RAF continuously at rest; fixed camera and finite action-only RAF. |
| B03 | high | Failed shader compilation leaked partial resources; context loss/draw exceptions could leave a blank model. Idempotent cleanup and fallback signalling. |
| B04 | high | Hidden/suspended stage present returned failure on a normal background re-render, discarding 3D mode. Distinguish suspension from real loss; pause/resume same action. |
| B05 | high | Delayed media play completion could revive playback after close/mute. Stop stale completion; verify fake delayed promise. |
| B06 | medium | A zero-volume element could still play if iOS ignores volume setter. Do not call play at zero. |
| B07 | high | Formal solo path emitted unsupported 'hit' effect; use existing directional hit, reveal, timeout, countdown and selection cues; align hit/KO/verdict timing. |
| B08 | high | Entry error changed a hidden collection button only, leaving Home silent; failed render could leave dialog open. Toast, reset label, cleanup and retry. |
| B09 | high | Ownership adapter exceptions could block match completion; validate data and fail closed while keeping battle playable. |
| B10 | medium | Single manual round followed by automatic rounds could earn ordinary coin reward, unlike XP/story requirements. Align reward threshold with half manual turns; runtime test. |
| B11 | medium | Read-only XP fallback treated unreadable data as empty when awarding. Validate saved progression before write. |
| B12 | medium | Malformed existing story clear/settled state could be overwritten by reward. Reject malformed state without modifying coins/cards. |
| W01 | high | Invalid/unreadable old-device wallet could be treated as new empty ledger; fail closed, preserve unknown fields. |
| W02 | high | Same-account stale cached local wallet could overwrite fresher writes; raw snapshot comparison, reread and owner validation; close old account result. |
| W03 | high | Invalid pending purchase/draw ID could be discarded, or unavailable storage/auth/SDK could permit a paid request without durable recovery. Fail closed and preserve pending ID. |
| W04 | high | Account and device gacha shared one pity label though server account draws lack pity. Label device-only guarantee and account gap honestly in eight languages. |
| U01 | medium | Friend search made two directional RPCs per result (up to 40); one shared snapshot. |
| U02 | medium | Simultaneous refresh repeated authentication; coalesce. |
| U03 | medium | Action errors in search results were invisible; insert status element. |
| U04 | high | Stale asynchronous responses/modal could survive account, query or child-mode changes; generation guards, modal close, owner/peer locking. |
| U05 | medium | Search action labels did not update after locale switch; rerender eight locales. |
| U06 | medium | Legacy pseudo-English navigation labels overlapped translated labels; remove pseudo duplicate. |
| U07 | medium | DOM order did not match visual 4-tab order; align reading/keyboard order. |
| U08 | medium | Missing active-page/dialog semantics and compact tap target; aria-current, aria-haspopup and 44px target. |
| OPEN-01 | high / release gate | Account unified and paid gacha server transactions have independent draws but no SR30/SSR100 counter. Device-local pity already works. Frontend disclosure repaired W04; implementing server counters/backfill/atomic receipt replay requires a separate verified migration and two-account test. No DB or probability changes here. Do not claim account guarantee is implemented. |

Tests are local/mock only: Apple JWS and claim uniqueness, refund handling,
wallet receipt/draw/stock, local account recovery, auth restore, 400 card
catalogue and LR cap, four-screen navigation, all existing game rules, new
error and lifecycle tests. Actual iPhone hardware heat/frame-time, physical
VoiceOver and real-account friend/privacy and TestFlight install/sound are not
proved by Chromium or mocked tests. Latest backend production data not read.

3D: all 400 identities generate distinct finite family meshes, no generic
fallback in catalog; not 400 individually sculpted/art-approved assets.
Additional six support insects still require art and mechanic approval.
No signing/distribution until owner approves a release candidate and major
server guarantee gap is handled explicitly.

Additional audit risk (not counted as a reproduced bug): old paid and new
unified draw endpoints may not share a single idempotency namespace. Existing
per-table IDs prevent replay within an individual route but do not prove
cross-route protection. No evidence of actual double debits was obtained
because production data was not accessed. See
docs/shared-gacha-guarantee-design-20261224.md for exact history ordering,
backfill limits, atomic counters, LR cap and isolation requirements.

A first integrated run passed all 848 release tests but the new real-browser
background/re-render scenario exposed a stopped countdown. The clock now
schedules before optional DOM/sound, restores a missing timer when foregrounding
and rechecks the timer after hand selection. The VM fixture exercises pause
and continuation. Rerun full CI; do not mark this device-size regression
resolved until it passes. Obsolete 30-second/team compact browser test was
rewritten to the actually shipped 1v1/10-second route with unchanged wallet
after close and reload. Broader browser tests now run independently so one
failure cannot hide results for the other screens.


Second verification: 849/849 local tests passed; local iOS assets checked.
Previous CI showed the foreground test's synthetic window.user disappeared
while the real startup SDK restored a guest session. Browser fixtures now
replace the SDK at its actual initialization point and verify account
continuity; no production auth bypass was introduced. The separate shop
fixture uses one SDK mock and logs exact localized text. These changes
require a fresh browser CI result; local Chromium binary was unavailable.

Shared 0164db5 renderer changes reviewed against common beb4c27. The overlapping
private implementation already releases partial shader/program/buffer resources.
It now also cancels hidden RAF and redraws on foreground, removes the listener
on loss/disposal, and handles attribute/uniform setup failures. Behavior tests
cover each resource failure; shared fallback assertions were preserved. No
protected HTML or sound file modified. Shared branch itself is untouched.

Third verification: d5c659f release suite 851/851 and real Chromium 3D/1v1/MP3/friend checks passed (run 51517853966). The remaining shop fixture required native keychain mock and multiple SDK auth listeners; d4aa86f passed 32 viewport/locale combinations and correct funding/source checks, but the fixture only called the last registered auth listener on sign-out. Model a Set of subscriptions, dispatch sign-out to all listeners and keep real application assertions. Shared 2067602 brings a driver-cleanup catch/finally in retained training view; import its exact protected HTML blob (no direct edit), update obsolete source assertion and include the supplied bundle regression. Full CI pending.


d058a21 exact CI run 51518762103: 855/855 unit/release tests, all iPhone
CSS-width browser cases, WebGL/background/fallback, audio, friends, all
four views, 32 locale/width shop cases and mocked sign-out passed.

Owner instructed at 14:37 JST: prioritize actual owner-only 3D TestFlight
and create an integration PR. The private branch keeps card art as a
fallback and the 3D option at pre-battle. GPU budget: <=8 cached meshes,
<=4 MiB vertex-buffer payload (not total app/GPU memory), 30 rendered
frames/s maximum during short impact only, zero idle RAF, background
pause and disposal, partial GPU allocation recovery. Shared 7cd75ba
bundle-check and validation workflow integrated without overriding protected
source. Exact push QA must pass before manual signing; Apple preflight,
internal-only export and Account Holder-only assignment must still pass.
No signing artifacts or API credentials are published. No public release.
Physical iPhone visual, heat, memory and motion feel remain unverified.

Gacha decision at 14:36 JST: carry over provable history only, LR qualifies
for both guarantees with the existing 0.01% and 3-card limit. Do not guess
unorderable history. Implementation remains isolated/undelivered; production
migration, refund, balances, pricing, and real draws are not authorized.
The newest priority is a no-purchase owner-only 3D device test; this is
not a production release candidate or a claim that account pity is fixed.
