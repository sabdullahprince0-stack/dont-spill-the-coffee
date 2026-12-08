# Predictive preparation and Clean 3D: root playtest

Open the actual root `index.html` offline or through Live Server. Retro 3D remains the default. **Cup Style** in the header or Settings switches to Clean 3D. This candidate awaits manual approval; nothing has been committed, pushed or merged.

## Recoverable baseline

The complete pre-change implementation was copied and SHA-256 verified before editing:

`.local-review/checkpoints/stable-guidance-before-prediction-clean-cup/`

Its 103 files include the prior runnable game, original assets, docs and tools. `checkpoint.json`, Git diff/status and `RECOVER.txt` describe recovery. Open `files/index.html` for comparison, or copy `files/` into an empty folder for an independent recovery. Preserve newer work before restoring selected files into the repository. Earlier checkpoints and the supplied standalone prototype remain untouched.

```text
node tools/checkpoint.mjs --verify .local-review/checkpoints/stable-guidance-before-prediction-clean-cup
```

## Preparation begins with the warning

Previously the guidance imposed a 700 ms eligibility window, a 20 Hz check and confirmation before displaying a preparation direction. More importantly, the solid ghost intentionally showed only current force equilibrium. The incoming HUD could therefore appear while the useful upcoming orientation was still absent.

The existing guidance system now synchronizes preparation with the already-revealed event/turn/road schedules, both during the fixed update and immediately before guide rendering. The first warning frame draws the dashed preparation cup at full preparation opacity, independently of the settled-coffee fade. No new physics, input commands or event generation are involved.

| Cue | Meaning |
| --- | --- |
| Solid colored ghost, circle/diamond tracks, current arrows | Required angle for the forces acting now |
| Dashed pale-blue ghost and PREPARE ONLY box | Scheduled upcoming orientation; plan the correction, wait for the next force change |
| At force onset | Preparation outline fades out over 200 ms; the solid target follows the real entering force using the existing smoothing |

Current arrows and alignment colors never grade the future pose or encourage moving to it early. Standard assistance retains the numerical preparation angles and compact current feedback without ghosts. Immersive hides artificial guidance. Motion, audio and assistance preferences remain independent of cup style.

Preparation integrates the existing known vehicle envelopes on the 120 Hz grid, including speed changes and overlapping signed lateral/longitudinal acceleration. The reference pose is force equilibrium **250 ms after the upcoming phase begins**, clipped near route end. It is an early-force reference, not a claim that one angle balances an entire evolving turn. Active guidance continues to track the actual forces afterward.

Closely spaced, overlapping warnings are grouped: their combined preparation pose appears immediately and remains available through the last incoming start in that group. This fixes a case where an earlier turn warning delayed the already-visible braking warning's pose. The solid target handles the first force entry while the dashed target continues preparing the combined phase. Separate non-overlapping phases remain sequential; there is only one preparation outline. Changed/revealed schedules refresh the forecast, cancelled warnings clear it, and unrevealed random chains are not guessed.

Preparation targets are cached from schedules and never read liquid oscillation or player angular velocity. The existing active dead zone, exponential smoothing, bounded momentum hints, alignment tolerance/hysteresis and quiet fade are unchanged. The warning text stays concise, explicitly says to wait and follow the current target, and reserves enough height for wrapping without shifting the cup.

## Warning-window evaluation

The control limit/rate remains the approved Angle Retention model: 48 degrees/s, normalized diagonal adjustment and the same combined limit. A 250 ms reaction interval is an explicit study assumption, not a measured human result. For context, a straight 30-degree correction takes 625 ms of angular movement alone; a 30-degree change on each axis takes longer. Existing liquid momentum can still spill, even if the orientation is reachable.

The study records 183 distinct preparation phases across four routes and two seeds. Already-revealed simulation-time notice ranged from about **241 to 720 ms**. The browser's first natural warning and preparation ghost appeared in the **same painted frame**, with no extra guidance frame delay. The recorded desktop probe spent about 0.5 ms between warning-draw entry and preparation-draw dispatch; this is a local measurement, not a device performance guarantee. The prepared target was already available before that paint.

The study evaluates hypothetical 650/1,000/1,200 ms notice using both a straight-line angular lower bound and a scripted policy using the actual control integrator and existing two-axis alignment tolerance. Detailed records and counts are in `.local-review/predictive-clean/validation.json`. Longer notice improves the modeled preparation budget, but it does not make every correction reachable or make pre-tilting safe.

| Hypothetical notice | Scripted orientation alignment + 250 ms reaction, within notice |
| --- | ---: |
| 650 ms | 70 / 183 phases (38.3%) |
| 1,000 ms | 126 / 183 phases (68.9%) |
| 1,200 ms | 152 / 183 phases (83.1%) |

With the actual revealed notice, the same modeled policy fits in 55/183 phases (30.1%). It uses copied orientations, real eight-direction adjustment/limits at 120 Hz and the existing 6°/8° alignment-entry tolerance. It is not installed as an automatic controller. The separate straight-line exact-angle calculation is an optimistic kinematic lower bound and does not account for directional-input quantization. Neither model includes the safety of liquid motion while changing angle: these are capacity comparisons, not instructions to tilt before force onset or predictions of human spill rates.

**The route/event scheduler was not extended.** It often reveals the next event less than one second before its approved onset. Guaranteeing 1.0–1.2 seconds would require earlier event revelation or a scheduler change; generating or guessing unrevealed random forces would violate this pass's constraints. The implemented improvement uses all currently available notice immediately and also supports already-known 1.0/1.2-second warnings in fixtures. No force start, duration, magnitude, chain probability or random-call order changed.

## Two presentation styles, one game

| | Retro 3D | Clean 3D |
| --- | --- | --- |
| Body | Existing 12-sided cup | Refined 48-sided silhouette |
| Finish | Existing grain/stamp, faceted shading and color quantization | Warm matte ivory paper, kraft sleeve/cafe emblem, smoother vertex shading and restrained coffee reflection |
| WebGL resolution | 450 × 253 | 900 × 506, antialiasing and filtered texture sampling |
| Software fallback | Existing 450 × 253 | 450 × 253 with the refined mesh and full-color shading |
| Ghost | Existing retro outline | Smooth outline following the same transform and guidance angles |
| Physics, controls, spill thresholds, liquid state | Shared and unchanged | Shared and unchanged |

Both styles come from the same reusable model factory and share exact anchor/camera/proportions, visible-fill mapping, liquid-height solver, actual tilt/slosh/amount inputs, danger cues and spill-particle data. Clean adapts the prototype's rounded geometry/visual clarity without importing its separate forces, damping, control limits or spill model. Both remain handless; original artwork is untouched.

Retro's mesh output remains byte-identical across 144 matched poses, including fill, diagonal slosh and danger/spill cues. The styles' projected points, liquid plane height and fill mapping match exactly. Their different tessellation/shading are presentation only. Style switching does not clear held inputs, reset the route or guide, change coffee, write a save preference or reset audio. The selection lasts through pause/retry/routes; reload defaults to Retro. At most two renderer instances are cached, so repeated comparisons do not create unbounded contexts.

Three matched WebGL cup layers (upright/full, diagonal/partial and near-rim) were also compared with the checkpoint and produced identical Retro PNG pixels. Browser checks cover eight native desktop/touch style toggles and 816 shared cup/ghost projection calls across both styles and all motion settings. Worst-case warning wrapping at widths 320, 390, 844 and 1280 pixels preserves the canvas position and warning-row height.

All shaders/textures are local/procedural. Ordered classic scripts, `file://`, WebGL/software fallback and safe pause if rendering is unavailable remain supported. No dependency, build step, runtime fetch or server requirement was added. The painterly cabin and custom panoramas are unchanged.

## Validation and review boundaries

The production changes are root markup/styles; `js/counterbalance.js` preparation timing/grouping/handoff; `js/render.js` preparation drawing/text; `js/cup3d.js` shared style factory; `js/cup3d-bridge.js` presentation-only selection/cache/projection; and `js/ui.js` settings/help. The remaining changes are regression tools and documentation. Physics, controls, routes, saves, audio, immersion, main loop, assets and endings match the checkpoint hashes.

Completed automated checks include:

- `predictive-cup-check.mjs`: verified checkpoint/protected sources; 144 byte-identical Retro mesh cases; exact shared fill/depth/projection; renderer reuse and presentation-only toggles; 36 exact single/combined forecast fixtures plus staggered warning grouping; first-frame preparation, wave independence, cancellation/unknown chains, smooth onset handoff and accessibility behavior. Sixteen full approved-game replay pairs match **83,056 steps** while styles change during play, including centering, particles, RNG, audio, scores and progression. Actual main-loop preparation/active/control state matches at **20/30/60/120/144 FPS plus jitter**, both styles/all routes.
- `stable-guidance-check.mjs` and `guidance-stability-study.mjs`: active target parameters and stability remain unchanged, including approximately 0.66°/0.65° wave-driven peak-to-peak travel and a 167 ms force-step response in the established fixtures.
- `predictive-guide-check.mjs`: **1,206** forecast/live integration matches and current-arrow/solid-target direction checks. One-second fixture warnings now use about 992 ms when observed after the first fixed tick; direct warning-frame synchronization has zero added simulation-time latency. Late warnings use their available notice.
- `release-check.mjs`: eight natural full-route pairs / **41,528** identical steps; event/turn types, chains/overlaps, direction cues, score/endings/save compatibility and monitor behavior.
- `four-route-check.mjs`: 48 approved-retention pairs / **249,168** identical steps, campaign migration/progression and original route/art protection.
- `immersive-audio-check.mjs`: 24 approved-retention pairs / **124,584** identical steps; engine/horns, transitions/fallback, camera bounds, original artwork and licensed recording hashes.
- `turning-check.mjs` and `retro-cup-check.mjs`: direction/capacity/stability/frame-rate/save invariants, mesh/liquid geometry, preserved prototype and asset checksums.
- Real Chrome reviews: offline root startup over `file://` and localhost; all four routes, native keyboard/multitouch, pause/retry, settings/saves/endings; both cup styles and native style toggles; preparation/active captures, shared projection, software fallback/context loss and safe unavailable pause. No browser console/resource errors were recorded.

The Node harness records renderer calls rather than rasterizing pixels; real WebGL/software appearance is checked separately in Chrome. Desktop/mobile screenshots were visually inspected. Mobile coverage is emulation; physical-device performance and human approval of Clean and the new preparation timing remain pending.

Evidence lives in `.local-review/retro-cup/review-predictive-clean/` and `.local-review/predictive-clean/`. These are review artifacts, not a separate playable candidate. Use the root game for manual playtesting.

## Manual playtest

1. Open root `index.html`, confirm **Cup Style: Retro 3D**, choose Beginner assistance and start normally. At the first INCOMING warning, check that a dashed pose appears immediately with an angle you can read.
2. Keep following the solid target until the force actually changes. Check that the blue preparation pose stays still while coffee oscillates, and that it fades cleanly as active guidance takes over.
3. Try combined turns/braking/throttle and later-route chains. Check that one coherent combined preparation pose is available when the warnings appear and that current correction keys still refer to current forces.
4. Toggle Clean 3D during a hold, during slosh/spill, while paused and across retry/route changes. Compare the same cup angle, coffee level, wall climb, rim risk, particle behavior and ghost alignment. There should be no reset or gameplay difference.
5. Compare forward/back, lateral and diagonal clarity in both styles. Evaluate Clean's brightness/materials beside the painted cabin, including the night routes. Retro stays the default pending explicit approval.
6. Try Standard/Immersive assistance independently of cup style and camera motion. On a physical phone check two-finger control, Center cup, warning readability, absence of warning-induced layout jumps and performance. For software fallback, append `?cupBackend=software` to the root URL.
