# 400-card model quality inventory (development only)

Run `node scripts/audit-solo-model-quality.mjs` in the repo. The report reads the existing 400-card catalogue, stable-ID resolver, art paths, family templates, model scale and actual shipped CPU/GPU vertex streams; writes only `test-artifacts/solo3d-quality/catalogue-model-quality.json` and a UTF-8 CSV (Excel-readable BOM). To verify the CLI, run `node --test tests/solo-3d-quality-audit.test.mjs`.

The current two authored pilots (AI-093 神威クワガタ, mv-classic-094 嵐峰角ヴォルネ) remain candidates, **not approved**. All other 398 rows must say procedural-family / individual production pending. LR ALBA SERAPH is a separate noncombat assist, not a normal card in the 400 report. Do not let this report trigger rollout or model edits.

Columns:
- canonical ID, display name, catalogue rarity, species metadata, chosen family, existing portrait path;
- source-model definition and per-family source-code morphology descriptions (body, horn/mandibles, wings, legs) + review tasks;
- actual vertex/triangle counts and CPU/GPU data payload, idle geometry axis extents x = width, y = model length toward head, z = height; stylized scaled extents, minimum local z (not actual foot contact in animated world coordinates);
- position-only hash; groups of exact duplicate positions and pose-change flags (no proof of distinct artistic quality);
- explicit review and adoption status; remaining quality gaps. E.g. bee and cicada templates approximate two pairs as one apparent wing pair; waterbug wing covers are approximate. These are source-based review needs, not a species-specific scientific assessment.

The automated test checks the actual CLI and ensures the catalogue, model, combat and wallet source files were not changed. The artefacts are not shipped and not production data. Mechanical geometry availability does not establish accurate biology, matching art, photorealism, real iPhone frame rate, heat or memory. All 400 rows remain unapproved; quality evaluation is a manual gate. 
