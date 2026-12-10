# Map-driven turning and Highway lane maneuvers

Status: root-game implementation on `feat/functional-minimap`, prepared for
the user-authorized GitHub presentation checkpoint. Manual assessment of the
new turn schedule remains outstanding. Open the root `index.html` normally;
no server, packages or build step are required to play.

## Shared maneuver model

`js/turn-programs.js` compiles the approved normalized paths into deterministic
programs before physics starts. Aspect-corrected segment headings determine
left/right; nearly straight export edges are coalesced to avoid false tiny
counterturns. An existing roundabout landmark is identified in image coordinates,
not through route-time magic or a conversion from Blender units to metres.

Corners use finite smooth windows centered on their mapped location. Gradual
polygon bends overlap into continuous profiles. Closely spaced opposing corners
and roundabout entry/circulation/exit share one parent program and one initial
warning sound. A sine-squared angular-rate kernel has zero rate and derivative
at its ends. The icon uses its integral; physical curvature uses the same signed
profile normalized by the parent's peak and calibrated with the existing route
radius/intensity parameters.

Radius selection retains the existing mean radius range and `v²*intensity/maxA`
relationship, conservatively considering already-selected longitudinal forces.
Long road bends also consider the physical 23 m/s maximum so later throttle
does not turn a gentle early bend into an excessive sustained force. These are
radius-selection references, not a new hard clamp on lateral acceleration.

The existing force equations remain:

```text
ax = speed² × curvature
yawRate = speed × curvature
```

The map remains schematic: road heading angles are not asserted to equal
integrated physical yaw angles. No image/Blender distance becomes gameplay
metres. Marker journey progress and all route durations are unchanged.

Live physics and private forecast clones use the same `physics.updateVehicle`
and curvature sampler. Longitudinal integration, gravity, effective-gravity
gain, cup orientation integrator, slosh equations, circular capacity, overflow,
spill rate and droplets retain their prior algorithms. The extracted vehicle
update also preserves its old arithmetic order.

Cabin sway and panorama pan still respond to actual acceleration/yaw fields;
they do not read the icon or feed back into physics. Cups, lighting, artwork,
audio engine and recorded ambience, controls, grades and progression are unchanged.
Turning runs with Minimap Off, either cup and every motion/assistance mode.

## Highway exception

The road path stays straight. Four reserved lane-change slots begin at 6.5,
17, 28.5 and 40 seconds: move left, return, move left, return. Each lane change
contains a steer-in and an opposing straighten phase. The intervening hold in
the passing lane is an overtake; each return ends at the original lane.

The physical lateral path is a quintic transition:

```text
x(u) = from + displacement × (10u³ - 15u⁴ + 6u⁵)
```

Its lateral velocity and acceleration are zero at either end. Distance is at
most 3 m; duration is calibrated from the existing Highway radius/force budget
and lies between 3 and 5.2 seconds. At lower speeds it can become a smaller
within-road adjustment rather than an aggressive full-width move.

Heading is `asin(x'/speed)` and curvature is its time derivative divided by
speed. The derivative includes actual tangential acceleration, including
braking, and respects the existing physical speed clamps. This gives coherent
paired normal forces even when the throttle changes; equal arbitrary left/right
kicks would not. Physical distance/speed integration is unchanged.

The minimap shows a small lateral displacement and this same heading. The
camera stays on the road center; displacement is reduced to zero where the
rotated icon leaves insufficient room inside the original road corridor.
There is no artwork modification or new road bend. The initial warning names
both steering phases (for example, **LANE LEFT THEN RIGHT!**); active cues use
**LANE CHANGE**, **STRAIGHTEN**, and **RETURN LANE** directions. The initial
sequence provides notice of the opposing correction before its phase cue.

## Warnings, prediction and reaction time

Parent warning leads are 1.15 / 1.65 / 1.65 / 1.8 seconds. The opening Final
Delivery bend is announced from the beginning because it starts at 0.9 seconds.
Only one signed lateral sample is applied; old random road turns are removed.

The predictive queue detects the next meaningful force phase using the shared
sampler and already-revealed longitudinal event. It uses a phase-bounded early
reference or earlier local peak rather than sampling beyond a rapid reversal.
Current solid ghosts continue following current force; preparation never moves
the cup. Quiet export seams do not repeatedly announce fresh turns. New phase
warnings do not add repeated audio chirps to the parent maneuver.

Original throttle/brake/pothole/rough-road selection, chains, warning intervals,
brake eligibility and recovery are unchanged. No candidates are deferred or
rerolled to accommodate turns. Consequently a newly revealed short-notice
longitudinal event can still revise a combined preparation pose late; this
inherited longitudinal challenge is not presented as a guaranteed full-pose
reaction budget. Standalone turn notices are earlier, lane notices describe the
opposing sequence, and roundabout rotation is widened to avoid rapid full-strength
opposing instructions. Manual reaction-time assessment remains part of approval.

## Difficulty comparison

Six fixed longitudinal tapes per route were replayed through both the preserved
build and this build, under immediate correction, 250 ms delay, 400 ms delay and
no-input policies. There are 96 paired coffee trials and 24 paired drive-only
trials. These scripted policies react to current forces, not predictive ghosts;
they are not human playtests or a promise of equal subjective difficulty.

Mean coffee remaining for the 250 ms policy:

| Route | Previous | Current | Successful trials |
| --- | ---: | ---: | ---: |
| Neighborhood | 96.41% | 96.42% | 6/6 → 6/6 |
| City | 85.38% | 84.51% | 6/6 → 6/6 |
| Highway | 52.96% | 52.30% | 6/6 → 6/6 |
| Final Delivery | 32.74% | 33.32% | 1/6 → 1/6 |

Pass counts matched in all 24 route/policy groups. Under the drive-only tapes,
peak lateral acceleration across the six seeds changed as follows:

| Route | Previous peak | Current peak | Mean integral of absolute lateral acceleration |
| --- | ---: | ---: | ---: |
| Neighborhood | 2.15 | 2.29 | 5.20 → 6.61 |
| City | 4.77 | 3.65 | 12.47 → 13.37 |
| Highway | 3.17 | 3.16 | 9.89 → 13.89 |
| Final Delivery | 11.00 | 9.61 | 47.04 → 27.74 |

Peaks are m/s²; the last column is m/s and describes exposure, not an energy or
momentum-conservation claim. Neighborhood/City have more mapped corrections.
Highway has more opposing phases with comparable peak force. Final Delivery
has less total lateral exposure and a much longer opening bend. The score
comparison does not hide those changed force patterns; they require manual review.

Normal seeded gameplay still uses the existing shared gameplay random stream.
New spills can therefore change subsequent random longitudinal samples relative
to the old build. Same-build seeded replays remain deterministic. The fixed-tape
comparison isolates lateral difficulty without silently changing the RNG design.

## Validation and evidence

```powershell
node tools/map-turn-check.mjs
node tools/map-turn-study.mjs
node tools/release-check.mjs
node tools/map-turn-review.mjs
node tools/map-turn-report.mjs
```

These comparative checks require a full Git clone and Node (current Node with
built-in WebSocket for browser tools). Without the original ignored local
snapshot, the comparison tools read approved lighting commit `70507613` from
Git history, whose vehicle/liquid model is the same pre-map-turn baseline.
Browser tools currently use the standard Windows Chrome installation path.
The portable presentation hash check also works in an extracted ZIP; playing
requires neither Git nor Node. See [presentation instructions](presentation-checkpoint.md).

- The new regression replays original turn/longitudinal force tapes through
  both integrators and checks exact liquid/vehicle results. It also checks the
  original `newEvent`, liquid solver and capacity function bodies are unchanged.
- Twelve paired route/motion runs cover 62,292 steps with Clean/Retro cups and
  map On/Off; full physical/program state and RNG are identical. Thousands of
  sign checks link map rotation to forces. Lane checks verify world lateral
  acceleration, bounded offset and final zero heading/original lane position.
- Forecast targets match private shared-sampler projections. An additional
  live audit compares predictions with later actual force targets when the
  intervening schedule remains unchanged; revisions are explicitly excluded.
- The release suite covers four completion flows, grade thresholds/dialogues,
  campaign score, failed-attempt preservation, old saves, Start/Continue,
  monitor, natural driving overlaps and guidance/audio RNG isolation.
- Browser checks include 16 pixel-identical fixed-state scene fixtures across
  all routes, both cups and lighting On/Off, 32 gameplay/layout captures,
  software cup rendering, all four completion panels and uninstrumented root
  file:// play. Pixel comparisons use localhost only for secure readback.
- Instrumented Chrome frame workloads include two physics/guidance steps plus
  a full draw. Current measured desktop/mobile-emulation medians were about
  6–7 ms, with final release-run 95th percentiles around 16–17 ms. This is headless software-GPU
  evidence, not a physical-phone or universal FPS guarantee.

Open ignored `.local-review/map-driven-turns/index.html` for timelines, paired
screenshots, difficulty tables and motion clips. Clips composite the actual
scene/minimap canvas surfaces at normal simulation time; DOM controls and text
outside those canvases are excluded. Still captures show the full root layout.
Raw measurements are `difficulty.json`, `summary.json`, `traces.json`,
`regression.json`, `warnings.json` and `browser.json`. Older physics-equality
minimap checks describe the pre-turning phase; the commands above are the
current feature checks. No human or physical-phone playtest is claimed.

## Files and recovery

Runtime changes: new `js/turn-programs.js`; earlier classic-script loading of
`js/minimap-data.js` in `index.html`; `js/physics.js` shared vehicle sampler and
scheduled program adapter; `js/main.js` reset; `js/counterbalance.js` phase-aware
forecast queue; `js/minimap.js` shared heading and Highway displacement. The
liquid-equation functions are unchanged. No cup renderer, lighting, cabin-art,
audio, control or progression files changed.
Authoring metadata and documentation point to the new shared-turn behavior.

The verified **151-file** recovery baseline remains untouched at
`.local-review/checkpoints/before-map-driven-turns/`. Verify it with:

```powershell
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-map-driven-turns
```

Open its `files/index.html` to play the previous build. To recover independently,
copy `files/` to an empty directory; preserve newer work before selectively
restoring root files. Do not use a destructive Git reset. These local snapshots
also preserve intermediate minimap work that was never committed. Baseline
recovery notes and `working-tree.patch` are retained alongside its hash manifest.
A separate review-ready copy is saved at
`.local-review/checkpoints/map-driven-turns-review-ready/`; its own `files/index.html`
can be played independently and its manifest verified with the same checkpoint tool.
Temporary reviews, clips and traces stay ignored. Existing experiments and the
unrelated old exporter remain untouched. GitHub publication is now authorized;
the safe Git recovery procedure is in [presentation checkpoint](presentation-checkpoint.md).
