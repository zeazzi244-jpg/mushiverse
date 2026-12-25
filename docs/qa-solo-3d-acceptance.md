# Pilot art / motion acceptance gate — prototype only

This is independent QA for the isolated 3D draft. No public or internal distribution
is authorized merely by passing tests. All browser tests use fixture-only local data.
An actual iPhone and explicit owner acceptance remain mandatory for final art quality.

Metrics must never be conflated:
- Catalogue/render coverage: distinct catalogue IDs with real WebGL and software
  drawing, currently 400/400 on parent CI. Procedural variations are not sculpted,
  independently art-approved, or performance-certified models.
- Individually authored high-detail candidates: 神威クワガタ and 嵐峰角ヴォルネ (2/400).
- Owner-approved production art: 0/400 pending explicit approval; no authorized
  rollout to the other 398. Do not sign, merge or mark the 400 as finished.

Automated prototype gate:
- exact source SHA, full existing regression suite from that candidate, both real
  renderers across the entire catalogue, device-size layout, no external network;
- both pilot high and lower-detail LODs must preserve shape, intended size and
  model-specific proportions, finite vertex/index data, and projected soil
  clearance across both facing directions and wind-up/impact/landing/KO;
- actual game dialog in normal-motion mode, READY→BATTLE→10s choice, private CPU
  choice until settlement, immediate result, 3 successive victories incl. special
  attacks, local fixture +3 per win, no card changes, close and retry, no stale RAF;
- mid-strike background/resume holds both phase and already-settled HP; native
  close emits cleanup event, every tracked buffer/texture/program is explicitly
  released, mesh allocation proxy ≤ 4 MiB plus shadow allocation; this is not
  operating-system memory or actual iPhone FPS;
- both authored beetles switch left/right and capture idle, wind-up, impact,
  recoil, special and KO at actual UI timestamps. Opposite-facing oblique views
  are evidence, not unrestricted camera orbit or a guarantee of anatomy. The live
  WebGL vertex submission audit enforces horizontal NDC ≤ 0.941, actual KO roll
  1.30–1.58 rad for the loser and upright winner, and pilot impact timings
  860/1200ms versus generic 480/720ms.

Human gate for each candidate:
- compare against the owning card/reference proportions (head/thorax/abdomen, horn
  and mandible silhouette, six articulated legs, primary color and highlight
  intent; no plastic/noisy baked light; readable scale and different silhouettes);
- inspect reference, left/right screenshots, motion clips, ground contact,
  foot-slide, bent/overlapping anatomy, occlusion and silhouettes; document
  deviations rather than accepting mere triangles or a passing render;
- owner must explicitly approve both pilot art candidates before wider rollout.
  Test on the actual iPhone 12 Pro Max after authorized private build only:
  multiple 5–10min bouts; app background/resume, repeated rematch, low battery,
  thermal and responsiveness, touch targets, audio, fallback, crash/freezes and
  memory behavior. Record actual frame-time and device condition where available.

Each future individually authored card earns acceptance only with its own card-ID
asset mapping and human/device evidence. Automated rendering cannot establish
art naturalness, exact real device memory/heat, or user acceptance.
