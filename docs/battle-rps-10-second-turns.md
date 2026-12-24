# MUSHIVERSE official solo battle — 10-second rock-paper-scissors

Status: official gameplay contract; implementation exists on this development branch, but CI and real-device acceptance are not established by this document.

## Official rules
- Exactly one owned combat insect versus one opponent insect. No two-/three-/five-insect team requirement, reserve, or substitution in the official mode.
- One 10-second decision window per round; player and opponent choose rock, scissors, or paper independently. Keep the opponent's choice hidden until resolution. Lock a submitted hand; resolve the hands together.
- A tie causes no damage. Continue rounds until either insect reaches 0 HP; the first KO ends the battle.
- Display current/max HP for both sides, a readable countdown, the selected hands, and clear damage numbers. Place the three hand controls within easy one-handed reach.
- A passive support insect may appear beside the main fighter but is not a second combatant or replacement.
- Keep existing owned cards, coin balances, purchases, rarity odds, and legacy saved decks unchanged. Cosmetic changes must not silently change combat stats.

## Implementation and validation references
- `js/solo-battle.mjs` defines `SOLO_TURN_MS = 10_000`, solo fighter rules, and KO resolution.
- `js/battle-v1-preview.mjs` provides the player-facing solo battle flow.
- `tests/battle-solo-entry-runtime.test.mjs` exercises selection, tutorial, READY/BATTLE flow, timer, and round interactions in a simulated DOM.
- `tests/battle-official-solo-contract.test.mjs` checks one combatant per side, KO termination, and harmless ties.
- `npm run test:release` and the battle GitHub Actions workflow are regression gates; confirm actual results before claiming a fix.
- Verify TestFlight on the owner's iPhone for the reported Battle-button startup error, legibility, responsiveness, audio, and battery/heat. Simulated tests are not device proof.

## Scope and release safety
- The procedural 3D experiment is not the current player-facing duel. Do not claim that 400 production-quality 3D models are finished.
- Preserve the existing production app, inventory, account data, and IAP. No production deployment, new charges, or public App Store release without separate authorization.
- If the human player times out, use the behavior actually implemented and tested; do not introduce an unapproved paid action or invented automatic attack.
