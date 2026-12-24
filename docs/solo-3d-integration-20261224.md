# Formal solo 3D quality gate (private development branch)

Base: d3fe71ae9c75f72314467448a41a276ea6049d4f.
Branch: dev/rikuto2-solo-3d-foundation-20261224.
The existing battle rules and catalogue remain authoritative. This branch
does not edit battle-v2.html, battle-3d-prototype.html, or js/battle-sfx.mjs.
No production release, purchase or migrated user state.

## Test the 3D path
Choose one owned card → opponent comparison → 3D（試作） → battle start.
Card art remains the default until visual quality is accepted; unsupported
WebGL/context loss fall back during the same turn. The prototype is not copied
into the signed client. The new renderer is part of the official solo route.
The 400 models are generated from existing anatomical families with smooth
surface normals and distinct identity proportions; this is a first model pass,
not 400 individually sculpted photoreal models. No new paid assets.

The existing ALBA SERAPH assist can appear at reduced size outside the combat
slots; its eligibility and passive effects are unchanged. It alone gets the
platinum stage accent. The six planned support cards require approved art and
shared support mechanics before integration.

## Integration & signing
1. Compare this branch with the current shared branch; do not replace the
   parallel team's three reserved files. Recheck the official solo entry,
   model module, and conflict-free CSS. Retest the full suite.
2. In the private branch run npm run test:release and the dedicated
   Solo 3D regression workflow. It checks 428×926 and 320×568 browser viewports,
   real WebGL, fallback/context loss, and no wallet mutation. Device testing
   is still required; screenshots are not iPhone hardware performance evidence.
3. Only after the user approves visual readiness and the merged source passes,
   use the existing owner-only TestFlight workflow on the authorized shared
   branch. Do not widen the signing workflow's branch/audience guard or submit
   to public App Store review. Keep all user data and IAP untouched.

## Verified baseline and remaining gates
The shared base had 722 passes and 27 failures (749 tests); the private
branch adds six passing tests (728/755, the same 27 failures). The failures
include existing sound-event compatibility and legacy simulated-DOM tests
against the parallel team's reserved files. They must be resolved by the
parallel owner, not by editing the reserved files here. The dedicated WebGL
and mobile browser suite passed (including context loss, KO and LR assist).
A browser screenshot is not proof of real-device performance or visual
quality; the initial procedural geometry is deliberately optional.

## Owner-selected soundtrack (2026-12-24)
The formal solo battle uses the owner's saved
MUSHIVERSE_Battle_Mindgame_Heavy_Bass.mp3 (38.448 seconds), packaged unchanged
as assets/audio/battle-mindgame-heavy-bass.mp3, SHA-256
4a2856fa2b2977695278657feda3e4932ce6a52a7725df877965a14503a1b4cc.
It loops from the battle-start gesture, does not start during selection, and
pauses on mute/background; result/close/account switch reset playback.
Existing battle sound effects and gacha Bubble Pop remain separate. No changes
to the parallel team's reserved files, any purchase settings, or production
data. Verify actual sound on the owner's iPhone after the approved integration
and internal build; Chromium playback can verify decode/state only.

## Anatomical model revision
All 400 catalogue identities generate finite and individually distinct mesh
data. The new formal renderer has 381 using a recognizable family-specific
anatomical generator; 19 use the generic fallback for ambiguous fantasy
identities. Counts: stag 37, rhino 29, mantis 25, dragonfly 33, butterfly 52,
moth 19, bee 14, cicada 19, grasshopper 37, longhorn 19, ladybird 15, beetle 66,
waterstrider 14, waterbug 2, generic 19. These are model-generation counts, not
400 individually sculpted or production-quality verified models.
The new geometry adds layered shell cases, articulated grounded legs, joint
taper, mandible/horn curvature, wings/veins, and surface-grain shading.
Moving projected ground shadows follow takeoff/impact/landing. KO maintains
fallen pose rather than snapping back. Only a verified LR companion sees the
mythic platinum burst on its player's special. Reduced motion is respected.
Real-user visual acceptance and hardware frame-time/thermal checks remain gates.

## Archived portrait review and final family counts
The 19 ambiguous archived fantasy portraits were visually reviewed from
their existing bundled card images (no new art or data replacement). Exact
identity overrides now select appropriate anatomy and colors. New total:
400/400 distinct procedural meshes on specific family templates; 0 generic
fallbacks in the catalogue. Family counts: stag 41, rhino 30, mantis 26,
dragonfly 34, butterfly 56, moth 21, bee 14, cicada 19, grasshopper 37,
longhorn 22, ladybird 15, beetle 69, waterstrider 14, waterbug 2.
This is not evidence that 400 individually authored semi-realistic models
are complete. It is an automated generation/identity coverage result.
