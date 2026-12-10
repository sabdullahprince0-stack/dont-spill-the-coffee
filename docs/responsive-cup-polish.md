# Responsive cup polish — manual-playtest candidate

This records the initial fixed-rate control trial. Its 115.2°/s rate is now
the 150% default of [adjustable Cup Sensitivity](cup-sensitivity.md).

Current branch: `feat/final-polish`. Runtime changes are limited to
`js/cup-controls.js` and the held-input handling in `js/ui.js`. This is the
requested initial **50% speed trial**, ready for manual playtesting; no commit
or publication has been made.

The complete pre-trial build, including all approved UI and campus cinematic
work, is preserved at `.local-review/checkpoints/before-responsive-cup-polish/`
(224 files). The presentation ZIP and stable branches remain unchanged.

## Audit and implementation

Manual tilt previously ran at **76.8°/s**, immediately applying the full rate on
the first processed 120 Hz step after input. It had no directional acceleration
ramp, smoothing filter, spring, reversal easing or debounce to remove. Browser
frame scheduling and hardware/display latency still affect when movement becomes
visible; the simulation-step measurements below do not measure physical-device
end-to-end latency.

The solid guidance target uses a **75 ms presentation smoothing time constant**
and bounded momentum hints. That smoothing does not delay the player's actual
cup. It is unchanged, as are the warning schedules and the approved indicator
appearance. Predictions already use the shared cup-control integrator, so they
now use the new rate without duplicating a control model.

An avoidable delay existed during rolling reversals: while opposite keys or
fingers overlapped, their directions canceled. Releasing the older press was
necessary before the new direction moved the cup. The input layer now gives
the **newest still-held press priority on each axis**. Releasing it resumes an
older press on that axis if still held; releasing all presses retains the angle.
Keyboard repeat does not count as a new press. Keyboard, arrows and pointer IDs
share the same ordering, including mixed keyboard/touch input. Two perpendicular
directions still form a normalized diagonal.

The manual rate is now **115.2°/s**. Position advances gradually at that bounded
rate with no snapping to a target, recentering on release or automatic balancing.
The radial maximum remains **1.05 rad / 60.16°**. Center cup remains an explicit
manual action with its existing 112.5 ms exponential finish near upright; only
its speed-limited portion benefits from the faster shared rate. Directional
input interrupts centering immediately.

## Measured response

Times are quantized to the real 1/120 s integrator and exclude human reaction.
Single-axis travel stops on the first step reaching/passing the target.

| Measurement | Before | Trial |
| --- | ---: | ---: |
| Combined tilt rate | 76.8°/s | 115.2°/s |
| First-step adjustment | 0.64° | 0.96° |
| Upright to 30° | 391.7 ms | 266.7 ms |
| +30° to −30° | 783.3 ms | 525.0 ms |
| Full-limit reversal | 1575.0 ms | 1050.0 ms |
| Movement during 50 ms opposite-input overlap | 0° | 5.76° toward newer press |
| Explicit Center cup: `(0.7, −0.6)` to within 0.01 rad | 883.3 ms | 700.0 ms |

Small adjustments remain available. One processed step moves 0.96°; two move
1.92°; a three-step/25 ms simulated hold moves 2.88°. A six-step/50 ms hold moves
5.76°, versus 3.84° before. Players should use shorter taps. These are discrete
simulation increments, not a claim that every physical touchscreen can reliably
produce an 8.33 ms tap.

## Strongest event demands across four routes

The physical zero-slosh equilibrium is determined separately on the two axes by
`atan2(1.22 × acceleration, max(2, 9.81 + vertical acceleration))`.
The combined angle is subject to the existing radial cap. The liquid remains
underdamped: its coefficients 28, 3.2 and the 1.1 angular-velocity coupling are
unchanged. Faster cup movement can therefore excite the liquid as well as
counter its current inertial slope.

The flat-road maximum throttle/brake force uses the unchanged configured upper
envelope `route intensity × 1.08 × 1.2`, with no bump or simultaneous turn.
Turn measurements use the strongest lateral-force sample across six complete
driving tapes per route. They are sampled maxima, not universal force limits.

| Route | Max flat-road throttle/brake angle | Travel before → trial | Strongest sampled turn-axis angle | Travel before → trial |
| --- | ---: | ---: | ---: | ---: |
| The Neighborhood | 24.29° | 317 → 217 ms | 15.89° | 208 → 142 ms |
| City Traffic | 34.10° | 450 → 300 ms | 24.40° | 325 → 217 ms |
| Highway Madness | 48.45° | 633 → 425 ms | 21.48° | 283 → 192 ms |
| The Final Delivery | 52.89° | 692 → 467 ms | 50.09° | 658 → 442 ms |

The turn configuration's `maxA` is a radius-selection budget, not an acceleration
clamp. Later acceleration can exceed the speed forecast used when that radius
was revealed. The strongest sampled Route 04 lateral force was 9.614 m/s²,
with simultaneous longitudinal acceleration. No radius, force, speed integration
or turn program was changed to compensate for this.

Real combined demands are more difficult than either isolated axis. Using actual
eight-direction input from upright to within 0.014 rad of each fixed peak pose:

| Route | Strongest sampled raw combined demand | Travel before → trial |
| --- | ---: | ---: |
| The Neighborhood | 25.75° | 358 → 242 ms |
| City Traffic | 39.35° | 533 → 358 ms |
| Highway Madness | 52.71° | 733 → 492 ms |
| The Final Delivery | 70.99°, beyond the 60.16° cap | 808 → 542 ms to the capped pose |

Route 04's 70.99° raw demand cannot be fully balanced at the unchanged tilt
limit. The 542 ms measurement reaches its capped guidance pose, not the raw
equilibrium. This sample occurs during a pothole plus a bend, at about 9.467 s
in seed 123. Regular event warnings span approximately 0.345–0.720 s across the
routes; chained warnings can be shorter. Add player reaction time and any
initial wrong-way tilt to these travel times. Faster controls improve reach,
but cannot guarantee every transient target within every existing warning window.
Existing warnings remain the opportunity to prepare rather than waiting for
the liquid's largest swing.

## Matched-driving study

Six seeds (`123, 731291, 42, 2026, 81, 904`), four routes, two rates and five
input policies produce **240 complete runs / 1,245,840 simulated fixed steps**.
The policies are neutral, a fixed timed button pattern, and current-equilibrium
tracking with 0/150/250 ms delays. They exist only in the development tool.

Vehicle event tapes are recorded independently of spill particles. Replays check
time, speed, distance, all accelerations, curvature, yaw, turn radius and visual
travel against the same tape on every step. This prevents changed spill RNG
consumption from accidentally changing the driving difficulty between trials.

Mean coffee delivered with a scripted 250 ms input delay:

| Route | Before | Trial | Passes before → trial |
| --- | ---: | ---: | ---: |
| The Neighborhood | 98.65% | 99.45% | 6/6 → 6/6 |
| City Traffic | 89.85% | 93.28% | 6/6 → 6/6 |
| Highway Madness | 64.35% | 73.61% | 6/6 → 6/6 |
| The Final Delivery | 47.22% | 62.41% | 6/6 → 6/6 |

Neutral-input delivery outcomes match. An identical timed button pattern performs
worse at the higher rate because its holds now move farther; Route 04 averages
24.98% before and 23.11% after. That is useful evidence for shortening taps,
not proof that higher speed helps every input. These results support keeping
the initial 50% trial for manual testing; they are not human-playtest results.
The tracker reads force equilibrium with the stated delay; it does not visually
interpret the smoothed ghost or model physical touchscreen/display latency.
Eight additional sustained-left/right trials across the four routes all fail
the delivery threshold (about 18–24% remaining), so holding maximum tilt still
does not provide an easy winning strategy.

## Preservation and browser checks

All **83 protected runtime/style/asset files** match the pre-trial checkpoint,
including physics, vehicle/event/turn code, scoring, persistence, guidance,
paintings, menu/story/UI animation and the campus cinematic. Only the two
identified gameplay files changed. The rate change still feeds the original
angular velocity into the untouched slosh and spill calculations.

The isolated Chrome review passed **13 native-input/visual checks**:

- Keyboard and offline mobile touch both move 0.96° on their first processed
  step, retain the released angle, and reverse immediately during overlapping
  opposite presses. At the old rate both modalities show the canceled overlap.
- Key repeat does not steal priority. Finger release, pointer cancellation,
  mixed keyboard/touch and normalized diagonals work consistently.
- Explicit centering stays gradual and can be interrupted; blur clears held
  sources and pauses play.
- Sixteen fixed-state pixel fixtures match: all four routes, both cup styles,
  environmental lighting on/off.
- The approved arrival reveal/title and frozen-state transition to results work.
- No runtime exceptions or unexpected asset failures. The approved optional
  missing menu-backing probe is recorded separately.

Mobile checks use emulation, not a physical phone. The prior full arrival review
remains the visual reference; its exact-source assertions describe the arrival
revision before this controller trial.

## Manual playtest and reproduction

Open [the measured comparison/playtest page](../.local-review/responsive-cup-polish/index.html)
for candidate and before-build launch links, tables, tap increments and evidence.
Play the root `index.html` normally over `file://` or Live Server.

Compare short taps and rolling A/D or W/S reversals, then city roundabout turns,
highway lane reversals and Route 04 throttle/brake/bump combinations. Repeat
with two fingers on a physical phone. Check comfortable fine adjustment, release
retention, manual Center cup, pause/blur and the final campus sequence. Note
overshoot as well as whether timely correct input now reaches the needed pose.

```text
node tools/responsive-cup-study.mjs
node tools/responsive-cup-study.mjs --holds
node tools/responsive-cup-browser-review.mjs
node tools/responsive-cup-report.mjs
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-responsive-cup-polish
```

Generated measurements are in `.local-review/responsive-cup-polish/`. No new
packages, asset downloads, saved settings or server requirement were introduced.
The stable presentation ZIP remains SHA-256
`e74922e5d771e1e81fe8e5695b97b99477f7448e40d356acfd42d67f5b791fa9`.
