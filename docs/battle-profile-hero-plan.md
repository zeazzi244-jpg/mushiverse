# MUSHIVERSE Battle Profile — implementation brief

Status: design/implementation specification; not yet integrated into app UI.

## Goal
Replace the visually plain profile presentation with an energetic insect-versus-insect battle hero while preserving readable account details.

## Existing code
- Branch: `dev/battle-hud-polish-b2888e4`
- Main UI: `index.html`; existing selectors include `.profileAvatarRow` and `.profileAvatar`.
- Existing assets: `assets/battle-icon-192.png`, `assets/battle-icon-512.png`, and `assets/cards/`.

## Visual treatment
- Dark charcoal / black arena, red lightning, warm sparks, metallic accents.
- Photorealistic-looking rhinoceros beetle and stag beetle facing off, clearly original characters/artwork.
- Keep battle artwork separate from user avatar, username, title, battle record and featured card.
- Responsive hero aspect ratio approximately 16:9; prevent text overlap and layout shift.
- Use existing approved assets as fallback until a new battle scene is produced and approved.

## Implementation checklist
- [ ] Identify actual current profile mount and user data bindings in `index.html`.
- [ ] Add responsive hero container with stable height and accessible alternative text.
- [ ] Use existing asset fallback; never substitute an unrelated image.
- [ ] Add optional lightweight particle/lightning overlay with `prefers-reduced-motion` support.
- [ ] Preserve profile editing, follow navigation, authentication, card data and IAP.
- [ ] Verify Japanese and English labels, contrast and iPhone safe areas.
- [ ] Run `npm run test:release` and iOS release checks.
- [ ] Prepare owner-only TestFlight; no automatic general release.

## Acceptance criteria
A profile displays an obvious battle scene and legible user information without losing functionality; missing art falls back gracefully; reduced-motion mode disables intense animation; regression suite passes.
