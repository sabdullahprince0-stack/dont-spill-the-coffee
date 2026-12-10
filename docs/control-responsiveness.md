# Control responsiveness playtest

Historical presentation-build measurements (76.8°/s). The current
`feat/final-polish` trial and its validation are documented in
[Responsive cup polish](responsive-cup-polish.md).

Approved for the presentation checkpoint on `feat/story-mode` on 2026-12-09.
See [final checks and recovery](story-presentation-checkpoint.md).
The pre-change working tree, including the uncommitted story, fullscreen and
route artwork work, is preserved in the verified 180-file checkpoint:

`.local-review/checkpoints/before-control-responsiveness/`

Open its `files/index.html` to compare the old controls. Open the root
`index.html` to play the approved controls. Both support `file://`.

## Change and inspection

Only `js/cup-controls.js` changes game behavior:

| Property | Before | Approved |
| --- | ---: | ---: |
| Combined adjustment speed | 48 degrees/s | 76.8 degrees/s (+60%) |
| Adjustment per 120 Hz step | 0.40 degrees | 0.64 degrees |
| 30-degree adjustment | 625 ms | 391 ms |
| +30 to -30 degree reversal | 1,250 ms | 781 ms |
| Centering exponential time constant | 180 ms | 112.5 ms |
| Combined maximum angle | 1.05 radians | 1.05 radians |

Input listeners already update the held directions synchronously. The next
120 Hz physics step applies the full angular rate, including opposite-direction
input. There was no input debounce, cup spring, angular damping, reversal delay
or extra cup-pose interpolation to remove. Visible response still waits for the
next rendered frame. Guidance has its own presentation smoothing; that does not
delay the real cup.

The faster shared integrator improves directional changes and reversals without
adding inertia. Two directions remain normalized to the same combined speed.
Opposing keys cancel their axis, the passenger camera basis stays unchanged,
and release retains the exact angle. Both keyboard and mobile buttons use the
same integrator. Directional input interrupts centering on the next step.

Space and Center cup use the faster rate and a proportionally faster exponential
finish. Returning from `(0.7, -0.6)` radians to within 0.01 radians of upright
took 1.417 s before and 0.883 s after. Centering remains bounded, gradual and
subject to existing liquid motion; it does not instantly clear a slosh wave.

No liquid equations or coefficients changed. Actual cup angular velocity still
enters the existing liquid equation, so moving faster can excite the coffee.
Forces, route tuning, warnings, maximum angles, saves, story, fullscreen,
lighting, audio, minimap, renderers, artwork and launch workflow are unchanged.
The predictor automatically shares the new rate and centering integrator.

## Identical driving sequence comparison

The study uses six seeds (`123, 731291, 42, 2026, 81, 904`) on every route,
testing 48, 67.2, 72 and 76.8 degrees/s. Five input policies per speed produce
480 complete route runs. Initial state is identical for each comparison.

Driving event tapes are recorded before replay. This is necessary because spill
particles consume gameplay random numbers: using the same seed alone could
otherwise change later driving events as control speed changes spill behavior.
Every replay asserts identical time, vehicle speed, distance, all three
accelerations, curvature, yaw rate, effective turn radius, visual speed and
scroll on every step. Both longitudinal events and the map-driven turn programs
therefore receive the same driving conditions.

Mean coffee delivered by a script following the current equilibrium target
with 250 ms input delay (six sequences per cell):

| Route | 48 degrees/s | +40% | +50% | +60% |
| --- | ---: | ---: | ---: | ---: |
| The Neighborhood | 96.42% | 98.17% | 98.42% | 98.65% |
| City Traffic | 84.51% | 88.49% | 89.23% | 89.85% |
| Highway Madness | 52.30% | 60.59% | 62.44% | 64.35% |
| The Final Delivery | 33.32% | 41.76% | 44.48% | 47.22% |

Final Delivery passes increased from **1/6** to **3/6**, **5/6** and **6/6**,
respectively. The other three routes passed all six sequences at every speed
with this policy. This supports selecting +60% within the requested range.

The policy observes current forces, not future warnings. With zero input delay,
Final Delivery improved from 52.28% to 83.65%. With 400 ms delay, it improved
from 26.18% to 29.98% and still failed all six sequences. These are scripted
measurements, not human playtests or a claim that difficulty is resolved.

The unchanged neutral-input policy gives exactly equal old/new results on all
four routes. An identical pre-recorded timed button pattern performs worse at
the faster rate (Final Delivery 26.85% to 24.98%): the same hold duration now
moves farther and can spill more. Faster control does not supply automatic
balance, and players may need shorter taps.

For Final Delivery, time-weighted mean angle error under the 250 ms policy fell
from 17.95 to 14.70 degrees in sustained bends, 30.95 to 24.68 degrees in
roundabouts, and 30.93 to 24.07 degrees during simultaneous braking and turning.
City roundabout error fell from 13.38 to 10.74 degrees. Highway lane maneuver
error fell from 18.47 to 14.48 degrees. These categories can overlap.

## Ghost target reachability: remaining limitation

A separate check runs guidance at its real 120 Hz cadence, taking the cup angle
when each preparation target first appears or changes. It measures a real
eight-direction input path using the shared control integrator, arrival within
0.014 radians, and an assumed 250 ms reaction before adjustment. It checks both
event onset and the target's forecast sample time, usually later than onset.
The starting angles come from the delayed current-force policy above, not a
player already preparing for the next event.

| Route | Cues | Reach sample, old | Reach sample, approved |
| --- | ---: | ---: | ---: |
| The Neighborhood | 97 | 93 | 94 |
| City Traffic | 143 | 108 | 125 |
| Highway Madness | 191 | 82 | 108 |
| The Final Delivery | 198 | 48 | 68 |

**All predictive targets cannot be certified reachable within their current
reaction windows.** For Final Delivery, only 30/198 proposed-control targets
were reachable by force onset under this test. Even allowing an ideal straight
path at full speed and the arrival tolerance, 127/198 could not be reached by
the sample deadline after the assumed reaction delay. Some also remain too far
away with immediate reaction.

For example, Final Delivery seed 123 at 41.467 s has about 0.242 s until the
new force starts and 0.492 s until its target sample. Reaching the displayed
target from that held angle takes about 1.283 s with the proposed controls,
before adding reaction time. Enlarging the control speed by 40–60% cannot
fully bridge this gap. No driving-force reduction, warning extension or ghost
target redesign was included in this focused change. Cue timing remains a
separate finding for review after manual playtesting.

## Verification and reproduction

Commands actually run:

```text
node tools/checkpoint.mjs before-control-responsiveness
node tools/control-responsiveness-check.mjs --study
node tools/control-responsiveness-check.mjs --reachability
node tools/control-responsiveness-check.mjs --report
node tools/control-responsiveness-check.mjs
node tools/control-responsiveness-review.mjs
```

The focused checks passed instant first-step response and reversal, all eight
input directions, normalization, exact release retention, keyboard/pointer
parity, pointer cancellation, Space/Center, centering interruption, pause/blur,
radial bounds, finite liquid state, and 18 exact forecast/live comparisons.
There are 24 main-loop/direct-step comparisons across all routes at
20/30/60/120/144 FPS and jitter, including reversal, release and centering.
Production replays match the selected candidate, and neutral outcomes match
the old controls. SHA-256 comparisons protect all 179 other pre-existing files.

Actual Chrome checks passed offline `file://` and HTTP startup, asset loading,
native keyboard/arrows, first-step response/reversal, diagonals, release,
Space, pause/resume, mobile multitouch, independent finger release and Center
cup. Sixteen fixed-state scenes across all routes, both cup styles and lighting
on/off are pixel-identical to the checkpoint. Native animation, opening story,
audio readiness and pause were also checked. No console or resource errors
were recorded. Desktop and mobile screenshots were inspected. Mobile coverage
uses browser emulation; physical-device coverage is still limited to emulation. The user granted
manual approval for this control change; automated results are not a new human playtest.

Detailed evidence is kept under `.local-review/control-responsiveness/`:
`study.json`, `summary.json`, `reachability.json`, `reachability-summary.json`,
`report.json`, `browser.json` and three screenshots. The reachability check
records timing failures as findings; it does not assert that every warning
is feasible. Historical exact-old-control tests were not rewritten to accept
the intentional speed change.
