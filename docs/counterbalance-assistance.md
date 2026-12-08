# Intuitive counterbalance assistance — review candidate

Implemented on `feat/immersive-jeepney-audio`, preserving the previous uncommitted audio work. No commit, push, merge or publication was performed. The normal [game](../index.html) contains the assistance pass with the validated physics. The separate [balance experiment](../experiments/sustained-balance/README.md) intentionally changes tuning only in its generated local playtest copy.

## What changed

The existing `js/counterbalance.js` remains the single guidance system. Its known-event simulation and nine possible input candidates still provide predictive key guidance. It now also exposes a two-axis target, feedback classification, smoothed visual target, opacity and independent assistance mode. There is no automatic balancing or new gameplay input.

For each axis, the current model is q'' = 28(tilt − atan2(1.22a, gy) − q) − 3.2q' + 1.1tilt', where gy = max(2, 9.81 + ay). Inverting that equation for a settling response q'' = −12q − 8q' gives the target:

`atan2(1.22a, gy) + (16/28)q − (4.8/28)q' − (1.1/28)tilt'`

This is a recommended **actual cup angle**, not a held-key command. It includes force direction, wave displacement, returning wave momentum and cup rotational momentum. The two target axes share the player's combined maximum tilt radius: 1.05 radians in the validated physics; 0.82 in the separate tuning experiment. The display eases with a 35 ms time constant (about 105 ms to reach 95%). Feedback uses the current unsmoothed physical target, with a combined tolerance of 0.085 radians, approximately five degrees.

The ghost is an outline only, projected with the same origin, lateral rotation, longitudinal affine pitch and vertical bump as the existing cup. The artwork, real cup geometry, liquid mask, droplet spawn coordinates and cabin motion are unchanged. The cabin's presentation sway is not applied a second time to the guide. No images or fonts were replaced or added.

Feedback uses green ALIGNED, yellow MORE TILT, orange EASE BACK and red WRONG WAY. Circle/diamond markers on two alignment tracks, text labels and current/target angle numbers supplement color. Beginner shows the full outline and tracks; Standard shows predictive keys and compact tracks; Immersive hides the assistance. Existing HUD/monitor data remain available. The feedback space stays reserved while hidden so appearance/fading does not shift the cup vertically.

`coffee-assistance-v01` stores `beginner`, `standard` or `immersive`, independently of `coffee-motion-v03`. Old `coffee-counterbalance-v01=off` migrates to Immersive; other existing players default to Beginner. Mode changes keep the legacy on/off key compatible. Storage failures remain harmless. Start, Continue and campaign saves are unaffected.

The existing preview confirmation and approximately **650 ms visible warning** remain intact when events are scheduled early enough. A dashed ghost and UPCOMING label mean preparation; the solid outline is the current target. The renderer prioritizes present correction, so upcoming opposite keys do not compete with a current balancing demand. Cancelled schedules clear their preview. Unrevealed chained events are not invented; their genuinely shorter scheduler warning remains a limitation.

## Validation actually run

- `assistance-check --main-replay`: five feedback conditions tested with the actual liquid integrator; matching the target produced the smallest initial disturbance. Also covers opposite wave momentum, shared diagonal limits, stable fade, blocked storage, legacy preference migration, all nine assistance/motion combinations, visible warning timing, dashed preview, cancellation and unknown chains.
- **Eight complete deterministic pairs against main `2c4cb68`, 41,528 identical fixed steps**, including both tilt/slosh axes, wave velocities, spills/particles, event generation, gameplay RNG, time, scores and unlocks, while assistance, audio and rendering run.
- Existing `predictive-guide-check`: 1,206 real/predicted comparisons, 247 beneficial active recommendations, 101 diagonal cases, known-event notice and late-notice/cancellation checks.
- Existing `turning-check`, `counterbalance-check`, `release-check`, `scenery-event-check`, `slosh-readability-check` and `four-route-check` passed. The campaign check retains its 48 baseline pairs / 249,168 exact steps. Tests expecting a binary guide toggle were updated for the requested three-mode setting; presentation-source checks allow only explicit guide/button/feedback additions.
- `assistance-review`: real offline Chromium desktop/mobile layouts, all five feedback conditions, dashed upcoming target, dot/diamond alignment, actual mouse/touch mode cycling and no horizontal overflow or console/resource errors. Images were inspected at desktop and mobile sizes.
- Existing `four-route-review`: actual offline desktop/mobile gameplay across all routes, keyboard and multitouch, pause/retry, settings/monitor, save migration/reload and all four ending fixtures. It also passes against the separate tuning candidate.
- Existing `immersive-audio-check` also passes its 24 main replay pairs / 124,584 exact steps, including audio/camera lifecycle checks and predictive key equality. `turning-review` passes its native controls, accessibility, liquid/guide captures, scenery continuity and approximately 650 ms demo notice after adapting its button expectations to the three assistance modes. `render-smoke-check` passes offline file access and localhost with no missing resources or console errors.
- Audio, ambience, passenger motion, state/persistence, endings and main-loop sources match their pre-assistance SHA-256 hashes. Existing art remains unchanged. JavaScript syntax and diff checks are run before delivery.

Browser emulation is not a real-device or human comfort test. The explanatory angle target is derived from the game's approximate model, not calibrated fluid dynamics. No human playtest is claimed for these changes.

## Files and separate baselines

Runtime changes for this pass: `js/counterbalance.js`, guide rendering in `js/render.js`, assistance settings in `js/ui.js`, the existing guide button plus feedback paragraph in `index.html`, and feedback layout in `css/styles.css`. Development tools and README/review notes were added or updated.

Local snapshots preserve the preceding uncommitted implementation and a playable assistance-only checkpoint. Each snapshot includes the entire local-file-compatible runtime, assets and SHA-256 manifest. No snapshot operation deletes or overwrites an existing checkpoint.

- `.local-review/counterbalance-assistance/pre-assistance/index.html`: previous immersive-audio implementation.
- `.local-review/counterbalance-assistance/assistance-only/index.html`: first validated assistance checkpoint.
- `.local-review/counterbalance-assistance/assistance-ready/index.html`: final assistance checkpoint with reserved feedback layout and documentation.
- `.local-review/counterbalance-assistance/sustained-ready/index.html`: separate experimental balancing candidate.

The last candidate is generated by `node tools/build-balance-candidate.mjs` from the final assistance snapshot. Its explicit three-file patch and profile are reviewable under `experiments/sustained-balance/`; working-tree `js/physics.js` and `js/routes.js` remain unchanged. This keeps assistance approval separate from gameplay tuning approval.

## Manual comparison

1. Open `index.html` directly in Chrome/Edge. Select Beginner and compare neutral, too little tilt, matching, excessive tilt and wrong direction during braking, acceleration and turns. Check diagonal forces and returning waves. The guide should communicate how far to tilt, then ease back as the target changes.
2. Check the dashed UPCOMING outline before a scheduled event. Wait for the solid target/current correction. In chains and turn/drive overlaps, confirm that current guidance stays readable and never tells you to follow a contradictory future cue.
3. Cycle Beginner → Standard → Immersive from gameplay and Settings. Reload to check persistence. Change Gentle/Minimal/Still independently. Verify no automatic tilt and unchanged keyboard/multitouch behavior, pause/retry, sound and campaign progress.
4. Watch the guide settle and fade. Confirm it follows the cup through both axes and bumps, and that the artwork/cup/controls do not move when the footer appears or disappears. Test narrow portrait and landscape screens.
5. Compare the separate sustained candidate using the [tuning checklist](../experiments/sustained-balance/README.md). Keep feedback on assistance clarity separate from difficulty and input-response feedback. Use separate browser profiles to isolate progress between copies.

Real Android/iOS/Safari playback, human readability, comfort and gameplay preference remain manual approval items. All work is left uncommitted.
