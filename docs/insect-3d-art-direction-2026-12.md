# MUSHIVERSE insect 3D art direction (2026-12-22)

Status: development specification, not an implemented asset or shipped feature.

## Core visual target
- All regular insects: semi-realistic, medium-to-high-quality 3D, recognizable species silhouettes, natural proportions, heavy body mass, six grounded legs, segmented joints, anatomically differentiated horns, mandibles, elytra and wings.
- Materials: restrained roughness variation and natural chitin specular highlights; avoid uniform plastic gloss. Preserve readable silhouettes on black battle backgrounds.
- Stage: ground contact, soft contact shadows, depth cues and believable forest soil. Feet must not visibly float or clip into the floor.
- Animation: readable anticipation, attack lunge, hit reaction, knockback, recovery, KO and replacement. Wings open only where appropriate to the species. Align damage numbers and HP changes to the actual hit event.
- Species variation: data-driven body proportions, horn and mandible geometry, elytra color, leg stance, movement speed and attack style; avoid simply recoloring one generic model for 400 cards.

## Legendary Albaceraph
- Mythic platinum-white chitin with controlled gold accents, layered rim lighting, particles and unique special-attack VFX. '5D' is the project's label for premium presentation, not a literal spatial dimension.
- Effects must not obscure HP, the 10-second input countdown or rock-paper-scissors controls. Provide reduced-motion and low-effects fallbacks.
- Never change LR issuance caps, odds, coin balances, inventory or IAP behavior as part of visual work.

## Mobile quality gates
- Use LOD and pooled particles; limit transparency overdraw, shadow cost and draw calls; avoid long shader compilation during battle entry.
- Verify real-device frame pacing, memory, thermal behavior and battery impact on iPhone 12 Pro Max; do not claim targets passed without measurements.
- Verify both battle participants, individual HP, damage values, selectable hands and accessible contrast remain visible at mobile size.
- Confirm the current team-size requirement before changing battle logic: earlier builds use three cards; a newer owner request specifies two selectable insect cards with optional future support.
- Preserve all existing regression tests; add rendering smoke tests and performance checks before merging or internal TestFlight distribution.

## Implementation checklist
- [ ] Inspect current mesh renderer, model data and asset pipeline.
- [ ] Replace generic proportions with species-specific silhouette presets.
- [ ] Tune shell PBR roughness/specular and lighting.
- [ ] Add grounded contact shadows and forest-floor depth.
- [ ] Integrate attack/hit/KO animation with actual battle events.
- [ ] Implement Albaceraph-specific platinum VFX with reduced-effects mode.
- [ ] Run regression, mobile visual and performance tests.
- [ ] Integrate to owner-only TestFlight only after verification; no general release.
