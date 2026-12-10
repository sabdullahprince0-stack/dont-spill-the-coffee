# Handless Retro 3D: root game integration

The root game now uses [permanent Retro 3D/Angle Retention with stable guidance](stable-counterbalance-guidance.md). The Original 2D toggle/fallback described below is historical and remains recoverable in the checkpoint, with all original assets retained.

This presentation was manually approved. Its recoverable checkpoint and the subsequent control experiment are documented in [Angle Retention controls](angle-retention-controls.md). The unchanged-physics/control statements below describe the approved handless pass before that experiment.

Open the repository's **root `index.html`** directly in Chrome/Edge or through Live Server. Retro 3D is the default. No build step, packages, server or internet connection are required. This revision is ready for manual review; it has not been committed, pushed or merged.

## Presentation change

`js/cup3d-bridge.js` now composites only the existing 3D cup canvas. Rear palm/wrist drawing, front fingers/thumb drawing, grip masks, hand attachment calculations and hand contact shadows have been removed from this path. It never requests the hand/cup illustration. The renderer's existing cup pivot stays unchanged so its position and rotations do not shift.

`js/cup3d.js` is byte-identical to the preceding contact/depth candidate (SHA-256 `e920c60a7bb0cc79f51adfd977ff04cb6fc7009d8bb7ff70e74b121be2df3e23`). This preserves the mesh, projection, scale, textures, rim, displayed fill/depth and danger/wall-contact cues. The bridge's state mapping, chunky droplet rendering and 3D current/upcoming ghost rendering are unchanged. There is no new spill rule or automatic countertilt.

Root `index.html` loads the reusable renderer and adapter as ordered classic scripts, and `js/render.js` delegates its cup, ghost and droplet drawing through three optional hooks. Original 2D remains the fallback. The header's **Cup: Retro 3D / Original 2D** button switches presentation without restarting or changing gameplay state. The original hand assets and 2D drawing remain intact. Header styles and the viewport height allowance match the preceding 3D candidate.

Physics, controls/UI, audio, cabin motion, main-loop and guidance files match the pre-task snapshot exactly. Original artwork checksums also match. Earlier uncommitted audio/assistance work is preserved. The earlier isolated 3D candidates remain historical comparisons; the root game is this pass's implementation candidate. Existing regression tools still create temporary test fixtures.

## Manual playtest

1. Open root `index.html`, start a route and confirm the header says **Cup: Retro 3D**. Confirm there is no hand or wrist at neutral, lateral, forward/back or diagonal angles.
2. Try keyboard and touch combinations. Check the cup's position and pivot, liquid wall contact, near-rim danger cues and chunky spill onset.
3. In Beginner assistance, compare the 3D current target with the dashed upcoming ghost. Switch assistance and camera motion independently.
4. Toggle Original 2D and back during an attempt. The 2D hand should return, with coffee amount, route time and inputs continuing normally. Try pause/resume, retry and route changes.
5. For explicit fallback comparison, append `?cupBackend=software` or `?cupView=2d` to the root file URL. With WebGL unavailable the software renderer is used; if neither renderer works, Original 2D is selected and announced in the header/status text.

## Automated validation

All checks below passed against the integrated root game:

| Check | Result |
| --- | --- |
| `retro-cup-check.mjs` | 144 finite mesh/liquid cases; 29 asset hashes; unchanged renderer/protected source/prototype; no hand or mask path; eight exact replay pairs, 41,528 steps against the previous 3D candidate |
| `retro-cup-review.mjs` | Offline Chrome WebGL; zero hand-art reads and exactly one cup-canvas composite; independent axes/diagonals, liquid depths, current/upcoming ghosts and spills; desktop/mobile 2D toggle; software, context-loss and forced 2D fallback; eight exact WebGL replay pairs, 41,528 steps; no resource/console errors |
| `immersive-audio-check.mjs` | 24 exact replay pairs against main `2c4cb68`, 124,584 steps; audio lifecycle/engine/horns and bounded read-only camera |
| `four-route-check.mjs` | 48 exact replay pairs against campaign baseline `3f03310`, 249,168 steps; migration, progression, endings, controls and asset protection |
| `four-route-review.mjs` | Offline desktop/mobile gameplay on all routes; keyboard/multitouch, pause/retry, saves/reload, settings/monitor and four ending fixtures; no browser errors |
| `turning-review.mjs` | Native root controls, accessibility/focus, sound fades, eight displacement directions, 650 ms guide notice, all routes on desktop/mobile, landscape, scenery looping and Still; retained 2D liquid-mask assertions; no browser errors |
| `release-check.mjs` | Natural event/chaining replays, scores/endings, saves and monitor behavior |
| `turning-check.mjs`, `slosh-readability-check.mjs` | Force/control signs, combined disturbances, capacity, stability, frame-rate independence and read-only drawing |
| `counterbalance-check.mjs`, `predictive-guide-check.mjs` | Guidance forecasts, correction benefit, preferences, advance notice and deterministic equivalence |
| `scenery-event-check.mjs` | All routes/seeds/motion modes; visual speed ratios, comfort caps and Still |
| `render-smoke-check.mjs` | Actual root menu/start through both `file://` and localhost; no console/resource errors |

JavaScript syntax and `git diff --check` pass. The browser review's desktop/upright and mobile/diagonal screenshots were also visually inspected. Browser mobile coverage is emulation, not a physical-device or human playtest. Cup feel and appearance still need manual approval.

Evidence: `.local-review/retro-cup/review-handless-root/index.html` and `observations.json`. This is a screenshot gallery, not another playable build. The dedicated cup check uses the preserved `.local-review/retro-cup/contact-depth-ready/` baseline; main/campaign replay checks use the recorded Git revisions.

The legacy turning browser test explicitly selects Original 2D for its sprite/liquid mask assertions, then restores Retro 3D. Those assertions continue protecting the fallback; the dedicated cup browser check protects the 3D path.
