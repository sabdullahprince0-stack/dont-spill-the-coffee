# Permanent 3D/retention and stable counterbalance guidance

Historical timing baseline: the later [predictive preparation and Clean 3D revision](predictive-guidance-clean-cup.md) preserves this active guide's stabilization parameters while adding a dashed pose at warning onset and an optional second 3D style. The 650 ms confirmation-based warning behavior below describes this earlier revision, not the current root game.

Play the actual root `index.html` offline or through Live Server. Handless Retro 3D and Angle Retention are approved and permanent. This assistance revision is ready for manual playtesting. Nothing has been committed, pushed or merged.

## Recovery and cleanup

Before cleanup, the entire then-existing tracked and non-ignored untracked implementation was copied and SHA-256 verified at:

`.local-review/checkpoints/approved-retro3d-angle-retention-before-guidance/`

It contains 100 files in `files/`, a hash manifest with branch/HEAD, Git diff/status and `RECOVER.txt`. Open `files/index.html` to run the approved pre-cleanup game. Copy `files/` into an empty folder for independent recovery, or preserve newer work before copying selected files back to their matching paths. Older checkpoints and supplied local prototypes are untouched. Verify with:

```text
node tools/checkpoint.mjs --verify .local-review/checkpoints/approved-retro3d-angle-retention-before-guidance
```

The runtime no longer contains the Original spring-control branch, control comparison setting, 2D cup/liquid/ghost/particle renderer, view switch or 2D URL mode. Original artwork remains unchanged on disk and in the checkpoint. Existing particle spawn-coordinate math is retained because it is part of authoritative particle physics; it does not draw a 2D cup. The adapter maps those particles to the 3D rim as before.

WebGL still falls back to the existing software **3D** renderer, including after context loss. If neither backend can draw the cup, the game pauses and shows a renderer error instead of continuing with an invisible cup or reviving the retired 2D system. No dependencies, imports or local JSON fetches were added.

## Diagnosis: prototype versus game

The supplied prototype draws its ghost with `rot(p, tx, ty)`. `tx`/`ty` are the scenario's force-defined angles; its ghost does not chase the simulated liquid's oscillations. Its scenario uses a 750 ms smooth force entry. The game has different, unchanged vehicle forces and more abrupt/overlapping events; copying that scenario ramp would change gameplay and was not done.

The game's former target inverted the liquid equation:

```text
target = atan2(acceleration * 1.22, max(2, G + ay))
       + (1 - 12/28) * slosh
       + (3.2 - 8)/28 * sloshVelocity
       - 1.1/28 * cupAngularVelocity
```

That turns each wave and player adjustment into another moving target. Its 35 ms smoothing followed those corrections quickly. A matched fixed-force/wave stress test measured about **36.82° lateral / 24.57° longitudinal** peak-to-peak target travel. This happened with no force-direction change.

The display also reused one ghost for the current target and predicted target. Forecast changes could therefore move the ghost to a different future pose. The compact feedback panel followed a point on the old illustrated cup, so player movement moved that panel too. The ghost's extra pixel rounding added small projection steps.

Cabin motion was not feeding into the target-angle calculation. Cup and ghost already shared the 3D projection and suspension bump; adding cabin transforms again would create drift. That shared foreground transform is preserved and explicitly tested in all three motion settings. The cup mesh, camera, textures, liquid rendering and physical motion are unchanged.

## Revised assistance

The current target starts with the two-axis force equilibrium already implied by the liquid model:

```text
equilibriumX = atan2(ax * 1.22, max(2, 9.81 + ay))
equilibriumZ = atan2(az * 1.22, max(2, 9.81 + ay))
```

The combined target respects the existing 1.05 radian control limit. The equilibrium is independent of liquid waves and player angular velocity. A small display-only momentum hint remains: `0.04 * slosh - 0.012 * sloshVelocity`, radially bounded and low-pass filtered. These are guidance parameters, not changes to the liquid equation.

| Presentation parameter | Value / purpose |
| --- | --- |
| Combined momentum correction limit | 0.020 rad, about 1.15°; only 0.009 rad (0.52°) near zero force |
| Momentum filter time constant | 250 ms |
| Current-target smoothing | Exponential `1 - exp(-dt / 0.075)` |
| Motion dead zone / hysteresis | Start following above 0.014 rad (0.80°); settle below 0.006 rad (0.34°) |
| Aligned entry tolerance | Each axis within 0.105 rad (6.0°), combined error at most 0.14 rad (8.0°) |
| Aligned exit tolerance | Each axis beyond 0.14 rad or combined error beyond 0.18 rad (10.3°) exits green |
| Current-key hysteresis | Enter an axis correction beyond 0.06 rad; release below 0.035 rad |

The solid ghost **always** shows the current smoothed target. Its current arrows, circle/diamond tracks and feedback use that same target. The panel has a fixed screen position. Both axes participate in alignment; excessive tilt on an otherwise unnecessary second axis is labelled EASE BACK. Colors retain text and shape cues. Stable coffee still fades the guide.

Upcoming guidance appears in a separate dashed **UPCOMING** box below the canvas. It forecasts only already-known vehicle envelopes, caches a force-based future direction, and never moves the current ghost. A newly revealed or changed overlapping schedule invalidates the warning forecast. Warnings clear at onset/cancellation, and unrevealed chains are not guessed. The existing 700 ms eligibility window plus confirmation still gives 650 ms displayed warning in the scheduled fixtures; late events keep their available shorter notice. The polite live region changes its text only when the warning changes.

Beginner retains the full current ghost, warnings and feedback. Standard retains warnings and compact feedback. Immersive hides all artificial balance indicators. Assistance/motion preferences, storage compatibility, fade behavior and pause/retry/reset handling remain independent. Guidance never writes player inputs or moves the cup.

## Measured stability, response and accuracy

Matched 120 Hz presentation fixtures use identical force/wave inputs for the approved checkpoint and this revision. Full traces and summary are saved in `.local-review/stable-guidance/` by `guidance-stability-study.mjs`.

| Measurement | Approved previous guide | Revised guide |
| --- | ---: | ---: |
| Fixed-force wave stress: lateral peak-to-peak | 36.82° | 0.66° |
| Fixed-force wave stress: longitudinal peak-to-peak | 24.57° | 0.65° |
| Fixed-force wave stress: travel per second | 72.10°/s | 1.03°/s |
| Fixed-force wave stress: RMS equilibrium error | 14.78° | 0.32° |
| Small-noise stress: travel per second | 10.41°/s | 0.00°/s |
| Sustained-force settled error | 0.00° | 0.33° |
| Force step, zero to `ax=3, az=-2`: 90% response | 75 ms | 167 ms |
| Combined force/vertical rough-road stress: travel per second | 74.02°/s | 46.08°/s |

Wave-driven travel drops about **98.6%**. The revised guide accepts a sub-degree settled offset and about 92 ms additional step-response time to avoid chasing waves. Rough-road movement is reduced less because changing vertical acceleration genuinely changes effective equilibrium; that force response is not hidden or fed back into physics. The noise/wave fixtures are controlled presentation stress tests, not claims about every natural route or physical phone.

The revised target prioritizes an angle the player can maintain. It deliberately does not try to cancel every oscillation. Existing residual liquid momentum can still spill coffee while cup alignment is green; ALIGNED reports cup-angle tolerance, not zero wave energy or guaranteed spill prevention. No physics/difficulty tuning or automatic correction was introduced.

## Regression evidence

The new current oracle is `stable-guidance-check.mjs`. It checks checkpoint/asset hashes, protected physics/config/routes/audio/cabin/cup sources, unchanged particle spawn coordinates, permanent defaults, removal of legacy APIs, bounded hints, achievable targets, balance cases, hysteresis, read-only assistance, warning/current separation and all accessibility modes. Sixteen complete replay pairs against the approved retention checkpoint match **83,056 fixed steps**, including centering, particles, RNG, scoring and progression. Main-loop physics **and guidance** match at 20/30/60/120/144 FPS plus variable frame timing across all routes.

Other completed checks:

| Tool | Coverage |
| --- | --- |
| `predictive-guide-check.mjs` | 1,206 forecast/live matches; 284 current-arrow/ghost direction checks (152 diagonal); 650 ms warnings, late/overlap notices, cancellation, pause/reset and no RNG writes |
| `release-check.mjs` | Eight natural replay pairs / 41,528 identical steps; all event/turn types, 38 chains, overlaps/recovery, 3,820 target-direction checks, saves/endings/monitor |
| `turning-check.mjs` | Force/control signs, combined overflow, extreme-force stability, motion independence, frame rates and saves; scripted equilibrium adjustments can pass all four seeded routes |
| `four-route-check.mjs` | 48 approved-retention replay pairs / 249,168 identical steps; original route/art protection, migration/progression and ending boundaries |
| `immersive-audio-check.mjs` | 24 approved-retention pairs / 124,584 identical steps; original assets, licensed recording hashes, engine/horns, lifecycle fades and camera bounds |
| `retro-cup-check.mjs` | 144 mesh/liquid cases, 29 asset hashes, unchanged standalone prototype and eight approved-retention pairs / 41,528 steps |
| `scenery-event-check.mjs` | All routes, seeds and motion modes; visual speed ratios, comfort caps and Still |
| `render-smoke-check.mjs` | Actual root menu/start via offline `file://` and localhost; no console/resource errors |
| `four-route-review.mjs` | Offline desktop/mobile gameplay, keyboard/multitouch, pause/retry, saves/reload, settings/monitor and four ending dialogues; no browser errors |
| `retro-cup-review.mjs` | Native retention/micro/diagonal/centering controls, hand-free composition, 192 shared-projection checks across motion modes, current ghost/warning captures, WebGL/software/context-loss handling, safe unavailable pause and eight exact WebGL drawing-on/off replay pairs / 41,528 steps |

The older tests expecting Original controls or wave-minimizing current arrows are historical oracles. Current campaign/audio replays compare with the approved retention checkpoint; they continue protecting physical state while allowing the intentionally changed guidance. Diagnostic prediction still matches the real liquid/control integrator. Earlier main/Original replay evidence remains in the older checkpoints.

Browser evidence is in `.local-review/retro-cup/review-stable-guidance/` and the four-route gallery. Desktop/mobile screenshots were visually inspected. Browser mobile coverage is emulation; physical-device and human approval of the new guide are pending.

## Manual playtest

1. Open root `index.html`. Confirm there are no cup-view or control-mode settings. Hold/release both axes and use Space/Center cup to confirm the approved controls still feel the same.
2. Start Neighborhood with Beginner assistance. Aim toward the solid ghost, then hold the angle. Let the liquid continue sloshing and check that the target stays comfortable to follow.
3. Watch sustained throttle, braking and turns, then reversals, potholes and combined later-route events. Check that real force changes move the target promptly, while small waves do not make it jitter.
4. Before a scheduled event, verify the separate UPCOMING box appears while the solid target still represents the current forces. Check overlapping events do not replace that target with a future pose.
5. Try near-aligned diagonal angles and small corrections; green should be forgiving and stable. Watch the circle/diamond tracks and text cues without relying on color.
6. Cycle Beginner/Standard/Immersive independently of Gentle/Minimal/Still; try pause/resume, blur, retry and route changes. On a physical phone, check text/touch readability, two-finger input and performance.
7. For offline software comparison, append `?cupBackend=software`. The retired `?cupView=2d` no longer changes the renderer.
