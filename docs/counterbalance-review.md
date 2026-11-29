# Predictive counterbalance guide

The guide displays upright W/A/S/D keys beside the cup, including diagonal pairs. Faded keys labeled **PREPARE ONLY** mean recognize the keys and wait. Bright keys labeled **TAP TO BALANCE** mean make a brief correction, then release. The same lettering, warm backing and underline are retained; anticipation uses 0.42 opacity and active input uses 0.95. All art, liquid rendering, scenery behavior and controls remain unchanged.

The guide still defaults on. Settings and the gameplay button share the existing `coffee-counterbalance-v01` (`on`/`off`) preference; progress, sound and motion keys are untouched. Menus, pause and endings hide both phases. Equilibrium stays hidden unless a known scheduled disturbance warrants preparation. Disabling or restarting clears both phases, and pause freezes guide timing.

## Forecast and activation

`js/counterbalance.js` copies current liquid displacement/velocity, cup orientation/angular velocity, hold state, speed and acceleration. Its local forecast mirrors the already scheduled longitudinal force envelope and acceleration smoothing, speed clamp, signed turning curvature and independent bump overlay from `physics.step()`. The same angular equations, diagonal normalization, sustained-tilt response and radial slosh clamp are applied at 120 Hz. It calls the existing pure rim-capacity calculation to estimate coffee loss on the copy. It never calls event generators, generates particles, consumes randomness, applies player inputs or writes simulation/scenery state.

At each 20 Hz guide update, it compares neutral input with eight 150 ms taps followed by release over a 450 ms horizon. A displacement/velocity energy proxy ranks candidates; it is not energy in joules. Candidates that predict more spill than neutral are excluded (1e-9 fraction tolerance). A bright cue requires present liquid activity plus a predicted improvement of at least 5%. A retained cue must still improve by 2%, remain close to the best candidate and pass the spill gate. Recommendations continue to change with scheduled forces, current cup orientation, rebound velocity and recovery.

Preparation projects neutral input into the known disturbance, then evaluates which future tap helps that future liquid/cup state. Direction is derived from those forecasts, not from a key lookup for an event label. Overlapping braking/throttle, turns and bumps are integrated together. Faded keys do not populate the active `recommendation` property, preventing simulated followers from treating them as tap instructions. The renderer uses `keys` and `phase` to display either phase.

The existing Schmitt deadband is preserved: displacement magnitude plus 0.15 times angular speed enters at 0.075 and exits at 0.04. New directions and previews normally require 100 ms confirmation. A matching, confirmed preview can brighten as soon as the current-state benefit and spill gates pass, without a second confirmation delay. Obsolete cues clear on the next guide evaluation; noisy alternatives must settle before appearing. Gentle, Minimal and Still use identical recommendations.

## Measured notice and limits

The preparation window opens 700 ms before known force onset. After confirmation and the 50 ms sampling interval, it targets roughly 600 ms of visible notice. Eleven controlled scheduled cases measured **650 ms before force onset**, with **850–1,100 ms between first preview and first active cue**. These included acceleration, braking, both turns, all four diagonal combinations, overlapping drive/turn/bump, potholes and rough road.

Across the current six routes, the scheduler reveals ordinary driving events 345–720 ms before onset, with naturally generated chains shortened to approximately 242–452 ms. The configured absolute floors of 280 ms (ordinary) and 200 ms (chained) are not reached by these route parameters. Turn notices are 500–700 ms. The guide cannot truthfully provide 500–700 ms of warning for every event without changing scheduling or guessing random future events. Controlled short-notice measurements, including stress cases shorter than natural current-route notices, were:

| Notice available when scheduled | Visible faded lead before force onset |
| ---: | ---: |
| 200 ms | 100 ms |
| 280 ms | 180 ms |
| 400 ms | 300 ms |
| 570 ms | 470 ms |
| 720 ms | 620 ms |

An existing useful correction can take priority over preparing for another disturbance. Preview keys can also change as the cup moves; they are an estimate assuming release while waiting. Unknown future random events are not modeled until their scheduled objects exist. Actual input, new schedules and changing forces are reconsidered every 50 ms. The spill gate establishes benefit within the known short forecast, not a guarantee of no spill under every future action or unknown event. The user's manual playtest approved the latest predictive implementation.

## Automated verification

- `node tools/predictive-guide-check.mjs`: 1,206 forecasts match actual scheduled `physics.step()` integration for forces, speed, tilt, slosh, hold and spill within 1e-11. Cases include speed bounds, deep slosh, orientation, sustained input, turn speed dependence and overlapping vertical bumps.
- The same suite checks 247 active recommendations against real scheduled rollouts. Every checked tap reduces oscillation by more than the retained-cue threshold without extra predicted spill; 101 checks use diagonals. Balanced initial cups never receive bright instructions before force onset. It measures both warning phases, shorter available notice, cancellation, no invented random events, equilibrium jitter, pause, restart, disabling and read-only operation.
- `node tools/counterbalance-check.mjs --baseline <pre-upgrade-snapshot-directory>` retains 1,152 isolated angular comparisons, stable cue/preference tests, simulated brief-tap play on six seeded routes and 12 paired route replays. Physics, configuration, state, routes, audio and endings remain byte-identical to the approved baseline; the replays compare guide/renderer/UI/main snapshots and the same gameplay random stream.
- `node tools/turning-check.mjs` covers combined forces, controls, sustained-tilt risk, six-route replay, 20–144 FPS/jitter, extreme stability, artwork checksums, grades and save compatibility.
- `node tools/turning-review.mjs` exercises native desktop keyboard and mobile multitouch, all six routes, eight faded/bright cue pairs, liquid masking, monitor, looping and Still mode. It produces screenshots and a temporary offline review demo.
- `node tools/render-smoke-check.mjs` verifies visible menu/start/gameplay via offline `file://` and localhost, with no console errors or failed resources.

## Temporary manual demo

Run `node tools/turning-review.mjs`; it prints the temporary `demo/index.html` path. Double-click that file. The test panel has route selection, adjustable notice, throttle/brake/turn/bump combinations, and measured first-preview/first-active timing. Reset the cup between isolated trials; successive event buttons can also test overlaps and recovery. The default 1100 ms notice makes both phases easy to see. Select shorter notice to inspect scheduler limits, or use **Natural events** for the unchanged production scheduler. These controls exist only in the temporary copy.

The predictive upgrade changes the guide, its faded/bright rendering, button help text, checks, temporary demo generator and documentation. It preserves the approved two-axis physics, event generation/random order, difficulty, artwork, scenery, controls, scoring and endings. [Release validation](release-validation.md) includes natural-event regressions and the final browser/accessibility checks. Generated demos, screenshots, profiles and measurement files remain outside the repository.
