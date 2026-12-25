# Prototype visual composition audit

The live browser audit observes real WebGL submitted geometry and uniforms. It does not replace the shader, game state, or claim physical iPhone performance.

Each screenshot (both left/right orientations, idle, windup, contact, recoil, special, KO) has adjacent JSON measurements:
* Projected bounding widths, height, margins, inter-model signed gap (negative means horizontal bounding-box overlap, not necessarily mesh collision); CSS-pixel values account for contain-fit letterboxing.
* Actual shader's orthographic scale, camera elevation coefficients and ground offset, not fixed values. A changed unsupported shader projection stops measurement explicitly.
* Minimum/maximum model world height, central longitudinal half's mean vertex height (a trunk-height proxy, not actual body segmentation), and KO-to-idle trunk height ratio. Lowest vertex checks grounding; not proof of six feet or an entire fallen trunk contacting soil.
* Horizontal and vertical clipping, real game KO roll and upright winner. A stable identity's longitudinal mesh dimension multiplied by actual scale, with both orientations, allows size comparison. No assumption that rarer insects should be larger.
* Accept physical bounds (horizontal NDC <= .941, vertical <= 1.001; no soil penetration < -.005; idle and final KO min height within .025), not aesthetic approval. Width and inter-insect gap are reported and compared, with only broad anti-overlap/usable-width regression gates. Human review decides best framing.

A high width percentage alone is not art quality, and projected bounding boxes include horns and legs. A realistic knockout can have an elevated abdomen; verify it has credible weight/contact rather than assuming roll alone. Capture is from the real battle dialog in desktop Chromium's iPhone-sized viewport; no signed build or production assets. 400/400 catalogue render coverage, two authored candidates, zero owner-approved models.
