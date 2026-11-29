# Liquid direction readability

This pass changes presentation only. Physics, route/acceleration configuration, state initialization, scoring, controls and spill thresholds retain the same implementation as the start of the visual task. All artwork files, cup perspective and the physical `cupPoint()` projection remain unchanged.

The previous surface was a shifted/sheared ellipse. It gave forward/backward motion similar silhouettes and obscured the opposite wall. The new boundary traces the projected opening using the actual X/Z slosh slopes. A bounded visual gain exaggerates the rise toward the high rim and withdraws the opposite edge, revealing the existing painted inner wall. Diagonals use the combined vector. This is a qualitative visibility cue, not a second fluid model or a change to the simulation's volume/capacity calculation.

Every liquid fill, ripple and highlight stays within the existing cavity clipping path. A second surface clip keeps ripple strokes off the exposed walls. The approved coffee texture and original hand/cup bitmaps are reused. Warm, broken wave fronts and a direction-weighted meniscus reinforce the high side. Decorative phase is stopped in Still; actual liquid inclination remains visible as essential gameplay feedback.

Recent real spills can bring the visible crest to the rim. There are no decorative spill particles. The renderer reads the existing particles without changing their position, velocity, life, size, spawn frequency or amount of coffee lost. A render-only WeakMap records far/near layering from the first observed liquid direction so far-side spills pass behind the cup and near/side spills remain in front. This is still a 2D visual approximation. The rim contact cue is suppressed if the liquid reverses away from the last observed spill direction.

The former Slosh guide compass has been replaced with the default-on Counterbalance guide: recommended input keys beside the cup rather than an arrow showing coffee displacement. It supports diagonals, hides near balance, remembers opt-out and reads the actual cup/liquid state. See [counterbalance behavior and validation](counterbalance-review.md). Forward still means the far rim/windshield; backward means toward the passenger.

## Review artifacts

`node tools/turning-review.mjs` creates a temporary offline demo and an eight-direction side-by-side capture sheet. Coffee forward/back/left/right and all four diagonals have independent presets. These reset the cup and apply matched test forces through the existing event integrator, without setting liquid displacement directly. Ordinary drive/turn buttons use route settings; Natural events restores the normal generators. The distinction is labeled in the review page.

With `--baseline previous-render.js`, each direction is frozen after actual gameplay and rendered twice from exactly the same state. `before-after.html` compares a selectable direction; `directions.html` and `directions-side-by-side.png` show all eight new captures together. The counterbalance cue hides while paused; separate `counterbalance-*.png` captures show the eight active input recommendations. No screenshots, demo copies or browser profiles are added to the repository.

## Verification

- A saved pre-change renderer and physical-source hash manifest were used for this pass. The physical engine, configuration, routes, transient state, initialization, audio and endings were byte-identical.
- Twelve paired full-route replays (six routes, two seeds) produced 62,652 identical paired simulation steps, including coffee amount, spill particles, random calls, route completion and progression. Liquid drawing and guide toggles were exercised during the runs.
- Geometry tests check all liquid direction signs, finite coordinates, opposite-wall exposure and read-only drawing. The separate counterbalance suite checks recommended input effectiveness.
- The turning suite continues to cover force directions, diagonal circular-rim spilling, deterministic replay, numerical stability, old driving/pothole formulas and 20–144 FPS plus irregular timing.
- Browser review exercises native keyboard and multi-touch controls, all six routes on desktop and mobile, the optional guide's accessible toggle, directional captures, mask clipping, monitor, panning/looping and Still mode. The mask comparison uses sprite-only versus liquid-painted captures, allowing a two-pixel border for antialiasing.
- Visible startup and active gameplay were checked over both offline `file://` and localhost with no console errors or failed resources. These automated results supplement the user's completed manual playtest and approval. See [release validation](release-validation.md) for the final checks.
