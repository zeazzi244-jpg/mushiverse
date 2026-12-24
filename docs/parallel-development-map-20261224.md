# MUSHIVERSE parallel development map
Private branch: dev/rikuto2-solo-3d-foundation-20261224.
Reference branch: dev/battle-rebuild-v2-20261222.
Keep production user assets and IAP unchanged. No public deployment, charges
or signing on this private branch. Compare the latest shared head before merging.

| Area | Entry / main files | Verification |
|---|---|---|
| Formal 1v1 battle | js/card-battle.js, js/battle-v1-preview.mjs, js/solo-battle.mjs | battle-solo-entry-runtime, battle-solo-rules |
| Optional 3D | js/solo-3d-stage.mjs, js/solo-insect-geometry.mjs, css/solo-3d-stage.css | solo-3d-stage, solo-3d-mobile.py |
| Battle BGM | js/solo-battle-track.mjs, assets/audio/battle-mindgame-heavy-bass.mp3 | solo-battle-track, solo-battle-track-mobile.py |
| Friends (compatibility) | js/friend-home.js, css/friend-home.css, index.html profile integration | friend-home, follow-lists-mobile.py |
| Home announcements | js/home-news.js (edit the announcements list), css/friend-home.css | follow-lists-mobile.py |
| Chappy-owned reserved files | battle-v2.html, battle-3d-prototype.html, js/battle-sfx.mjs | Do not edit here; coordinate with Chappy |

## Friend transition
Existing owner-scoped my_follow_list_v1 and user_follows edges are reused.
Reciprocal connections are friends; one-sided connections are pending, never
automatically approved. Existing data is not migrated/deleted in bulk.
Only an explicit signed-in user's request/accept/cancel/remove action writes
that user's own edge. Public search is limited to voluntarily published ranking
display names; no email or login ID is shown. Guest, anonymous, blocked, and
child-mode access is excluded in the client. Existing RLS remains in force.
Removing one edge ends reciprocal friendship; the peer's old directed edge
may remain pending until the peer cancels it. This compatibility method does
not claim server-side decline or block synchronization; these need a dedicated
backend design if required. Do not ship to production until a two-account
test verifies permissions, removal behavior, and privacy. No backend settings
or production rows were changed during development.

## News
One collapsible Home panel, not a fifth navigation tab. Edit the translated
announcements array in js/home-news.js, for example for real maintenance/updates.
Initially it explains the new friend flow and shows the authenticated owner's
pending connections when known. Do not invent maintenance, rewards, or
unverified release dates. No push notifications are sent.

## Release
npm run test:release; npm run ios:check; isolated browser workflow; then real
iPhone 12 Pro Max owner-only testing after explicit integration/signing approval.
