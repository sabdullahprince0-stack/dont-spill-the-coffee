# Angle Retention controls: root playtest

Angle Retention and the handless Retro 3D cup have now been manually approved. The comparison selectors and active 2D renderer were subsequently retired; see [the current stable-guidance revision](stable-counterbalance-guidance.md). The behavior and measurements below record this earlier comparison pass and remain recoverable in its checkpoint.

The actual root `index.html` defaults to handless Retro 3D with **Angle Retention** controls. This is a control experiment awaiting manual playtesting, not a force/difficulty tuning pass. No commit, push or merge was performed.

## Recover the approved checkpoint

Before changing gameplay, all 97 existing tracked and non-ignored untracked implementation files were copied and SHA-256 verified into:

`.local-review/checkpoints/handless-approved-before-angle-retention/`

This contains `files/` (the runnable game, artwork, audio, tools, docs and experiments), `checkpoint.json` (file hashes and branch/HEAD), `working-tree.patch`, `status.txt` and `RECOVER.txt`. HEAD is `2c4cb68`; the snapshot additionally preserves the uncommitted approved implementation. Ignored local-review inputs and browser saves are outside the checkpoint and remain untouched.

Open `files/index.html` to play the previous game, or copy `files/` into an empty folder for an independent recovery. To restore selected repository files, first preserve newer work, then copy those files back to their matching relative paths. The checkpoint tool does not overwrite or delete working files. Verify it with:

```text
node tools/checkpoint.mjs --verify .local-review/checkpoints/handless-approved-before-angle-retention
```

## Behavior and boundaries

| Action | Angle Retention | Original |
| --- | --- | --- |
| Hold WASD/arrows/touch | Adjust at 48 degrees/s | Existing spring/damping response toward held tilt |
| Release | Keep the exact current angle | Return toward upright |
| Opposite direction | Gradually correct the held angle | Existing opposite target response |
| Two directions | Simultaneous pitch/roll; normalized adjustment speed | Existing diagonal response |
| Space / Center cup | Return smoothly upright | Space has no new behavior; Center cup is hidden |

The 48 degrees/s keyboard rate is taken from the standalone prototype. Unlike its separate per-axis 35-degree caps, the game retains its nominal combined maximum of 1.05 radians (about 60 degrees). Diagonal input does not increase adjustment speed or combined reach. A 50 ms press adjusts about 2.4 degrees. Opposing simultaneous keys cancel their axis.

Centering is an explicit player action: a maximum 48 degrees/s return with a 0.18 s exponential finish and a tiny near-zero snap. It follows the vector back to upright without reversing direction. Directional input interrupts it. Pause/blur clears inputs and cancels centering; the angle remains frozen while paused. Retry and route start reset upright. Centering is not an anti-spill assist: returning upright while a vehicle force is active can still spill coffee.

**Controls: Original / Angle Retention** appears in both the gameplay header and Settings. It is independent of motion, assistance and 2D/3D view. Switching clears active inputs and pending center, preserves the current angle, and resets angular velocity/held-duration bookkeeping and guidance confirmation. It does not reset coffee, liquid momentum or route progress. Reload starts in Angle Retention; no new save key is written. Mobile uses the existing multi-touch directional pad plus a tap-activated Center cup button.

`js/cup-controls.js` owns only cup orientation. The real physics and the existing guidance predictor call its shared integrator. Original's equations and constants are preserved exactly. Retention reports actual per-step angular velocity to the existing liquid equation; on release this becomes zero while liquid momentum continues normally. The forecaster's 150 ms adjustment/release test now correctly holds the resulting angle in retention and recenters in Original. It also models an in-progress upright return. The analytic momentum-aware target, balance colors/shapes, dashed upcoming/solid current ghosts and warning scheduler remain in the existing guidance system.

The rest of `js/physics.js` is unchanged, including every vehicle-force envelope, random call, speed bound, liquid coefficient, capacity/spill threshold and particle equation. Config, routes, saves, main loop, rendering, 3D adapter, artwork, audio and cabin-motion files match the checkpoint exactly. No prototype slosh model, auto-countertilt or route retuning was imported.

Review boundaries: `js/cup-controls.js` is the new orientation integrator; `js/physics.js` delegates its previous input block; `js/counterbalance.js` shares that integrator; `js/ui.js`, root `index.html` and CSS add settings, centering and instructions. The remaining changes are checkpoint/regression tools and documentation. Existing replay tools explicitly select Original when asserting equality with earlier Git baselines; retention is measured separately.

## Intentional gameplay differences

One seeded automated comparison (seed 123), coffee delivered:

| Route | Neutral, either mode | Original old taps | Retention old taps | Retention adjust-and-hold |
| --- | ---: | ---: | ---: | ---: |
| Neighborhood | 90.57% | 97.46% | 97.01% | 100.00% |
| City Traffic | 73.41% | 88.99% | 80.73% | 98.14% |
| Highway Madness | 36.35% | 65.02% | 38.90% | 64.07% |
| Final Delivery | 27.64% | 49.72% | 31.39% | 46.34% |

The old tap policy is the previous force-based short-pulse reference. Adjust-and-hold is a scripted player that follows the current momentum-aware angle target with small directional adjustments; it is not active in the shipped game. All four routes pass with that policy in retention. Neutral outcomes match because the liquid/vehicle model is unchanged. Identical button sequences are intentionally no longer equivalent: repeated taps can accumulate an inappropriate angle, while release no longer supplies an automatic upright correction. Later routes remain demanding; the Final Delivery result is near the pass threshold and needs particular manual attention. These measurements do not establish human difficulty or rule out skill ceilings. Full Original/retention results are in `.local-review/angle-retention/outcomes.json`.

The older guidance test's separate 150 ms tap / 150 ms wait policy also failed its Final Delivery pass assertion when run unchanged in retention. That historical policy now explicitly tests Original controls; its forecast/sign tests still run against the active mode. This records the intended control difference without loosening a delivery threshold or retuning the game.

## Manual playtest

1. Open root `index.html` offline. Check **Cup: Retro 3D** and **Controls: Angle Retention**, then start Neighborhood.
2. Make very short presses; release and verify the angle stays. Try gradual opposite corrections, W+D and S+A, and a long hold to assess reach/precision.
3. Use Space, then the mobile Center cup button. Watch the gradual return and residual coffee motion. Try interrupting the return with a direction.
4. Match the solid current ghost and release to hold. Adjust as forces fade or reverse. Check the dashed upcoming target remains a preparation cue. Try Standard and Immersive assistance independently of camera motion.
5. Compare Original during the same attempt. Test 2D fallback, pause/resume, blur, retry and route changes. Check no stuck inputs after pointer cancellation or a setting change.
6. On a physical phone, use two fingers to combine directions and tap Center cup. Check touch target placement, small corrections and performance. Compare later routes after learning the new controls, especially chained events and Final Delivery.

## Validation

`angle-retention-check.mjs` passed checkpoint/protected-file checks, keyboard/touch parity, opposite/micro/combined controls, speed/radial bounds, smooth return/interruption, mode independence, pause/retry and 288 exact forecast/live comparisons including centering. Sixteen Original replay pairs against the approved checkpoint and main `2c4cb68` matched all 83,056 steps, including particles, random calls, scores and progression. The actual main loop matched at 20/30/60/120/144 FPS and jitter for both modes on all routes, including timed adjustments/releases and centering.

The existing predictive-guide check passed 1,206 scheduled forecasts, 283 beneficial active recommendations (109 diagonal cases), cancellation/chain safety and 650 ms advance notice when scheduling permits. Release checks passed eight natural route pairs (41,528 steps), scoring, saves, endings and monitor behavior. The scenery check passed all routes/seeds/motion modes. Original short-tap and turning regressions are also exercised separately from the intentional new policy.

The immersion check passed 24 Original/main replay pairs (124,584 steps) plus engine/horn/audio transitions and camera bounds. The four-route check passed 48 Original/baseline replay pairs (249,168 steps), saves/migration, progression and endings. The cup check passed 144 geometry cases, 29 artwork/audio asset hashes, the unchanged supplied prototype, and eight Original/previous-renderer replay pairs (41,528 steps). Turning checks passed in both control modes, including the actual main-loop frame rates, extreme-force stability and existing controls/saves. Root startup passed through both `file://` and localhost with no resource/console errors. Checkpoint hashes, script syntax and `git diff --check` passed.

The assistance check passed neutral, insufficient, aligned, excessive and wrong-direction balance feedback, residual momentum, fading and all assistance/motion combinations, plus eight Original/main replay pairs (41,528 steps). The counterbalance check passed 792 forecast/live comparisons in retention, guidance confirmation/reversal/preferences, the explicit Original tap policy and eight identical guidance-on/off replay pairs (41,528 steps).

Real offline Chrome review passed native keyboard/arrows, held/opposite/diagonal/micro inputs, Space, Original comparison, multi-touch release/hold and mobile Center cup. It also passed 3D ghost/spill rendering, hand-free composition, 2D view toggles, software/context-loss and forced 2D fallback, and eight exact WebGL 2D/3D replay pairs (41,528 steps). No browser console/resource errors were recorded. Evidence is in `.local-review/retro-cup/review-angle-retention/`. Mobile browser coverage is emulation; physical-device and human playtests remain pending.
