# Distance-driven scenery and manual playtesting

**Historical distance-only pass.** Manual feedback found its visual contrast too
weak. It is superseded by [permanent Side-facing and perceived-speed tuning](permanent-side-speed.md),
which retains the physical integration but adds a presentation-only event gain.

Implemented directly in the root game on `feat/side-facing-passenger`. The full
approved side-facing working tree was preserved before editing at
`.local-review/checkpoints/before-distance-scenery/` (112 files). This checkpoint
includes earlier uncommitted work and does not create a commit.

## What changed

The previous renderer multiplied speed by an eased gain: 1.9 during throttle,
0.45 during braking and 1 after each event. That made event names affect visual
speed independently of velocity, including a slowdown after throttle ended.

`js/render.js` now consumes the increase in **actual `state.dist`**, which the
existing 120 Hz vehicle simulation already integrates using velocity. Each
distance increment is consumed once. The texture phase accumulates continuously;
it is never rescaled by a new velocity, event name, motion setting or cup style.
The final physical step before arrival/failure is included before scenery freezes.

| Setting | Logical panorama travel | Maximum base rate at 23 m/s |
| --- | --- | --- |
| Gentle | 4.2 × 0.58 = 2.436 px per simulated metre | 56.028 px/s |
| Minimal | 1.5 × 0.58 = 0.87 px per simulated metre | 20.01 px/s |
| Still | Phase frozen; passed distance consumed without catch-up | 0 |

Rates precede the existing 1.017 camera scale and responsive canvas scaling.
These are game presentation scales, not a calibrated real-world viewing distance.
Minimal retains velocity response while reducing cabin motion. Still retains
its established freeze behavior. Sound is independent of these comfort settings.

Velocity already changes smoothly because the approved physical acceleration
is filtered and integrated. Extra horizontal smoothing would lag travelled
distance, so the renderer does not introduce a second velocity model. Throttle
and braking affect scrolling only through their actual velocity/distance changes.
Residual acceleration after a force envelope ends continues to be respected.
Warnings alone cannot change the scrolling rate. At the physical maximum/minimum,
the renderer follows the clamped velocity rather than inventing further change.

In Side-facing, positive travel moves the panorama from **left to right**, with
the vehicle's front on the left. Additional horizontal yaw panning is excluded
from this view because its return toward center could reverse texture motion
at low speed. Existing passenger sway, engine vibration, suspension bounce and
camera responses remain intact. The cabin, cup, guidance and HUD never receive
the panorama's translation or parallax phase. Forward retains its two-window
layout and turn panning, using the same new distance-driven phase.

## Artwork, parallax and loop continuity

All original artwork files and route mappings are unchanged. Each side-view
street image uses a cached repeating canvas with a narrow 16%-of-image-height
end/head crossfade, extending the existing custom-PNG seam treatment to the
original JPEG side views. Pattern fills cover the full viewport with subpixel
translation; wrapping the phase does not reposition a separate visible tile.
Custom panorama colors/scales and existing JPEG route tints remain intact.

The inspected `route01-custom.png` and `route02-custom.png` each have a clear
asphalt strip below all buildings/curbs. Only this strip receives parallax: its
phase advances **3.5% faster** than the main painting. A transparent-to-opaque
mask fades in between 89.5% and 91.5% of source height, wholly within the road.
Buildings, windows, lettering, poles and the skyline remain one coherent layer.
The foreground shares the main layer's starting origin and loop treatment.

Highway/Campus and loading-fallback paintings contain interwoven structures and
traffic at different depths; they remain one coherent layer. No replacement art,
invented foreground objects, mirrored signs or distorted building rows were
introduced. These flat paintings cannot supply full scene-depth parallax.

`js/audio.js` now targets engine pitch at `29 + 1.25 × max(0, speed)` Hz, with
the existing 150 ms AudioParam smoothing. The old acceleration-driven pitch jump
is removed. Moving/stopped ambience and road intensity use that same velocity.
Existing load-dependent timbre/gain, event SFX, traffic horns, fades, loop counts,
decode fallback, audio assets and private audio randomness remain intact.
Stationary means diesel idle and stopped ambience, rather than silence.

## Physics and scope boundary

The approved vehicle/liquid equations, speed clamp **3–23 m/s**, route event
parameters, controls, Angle Retention, both cup styles, guidance and save formats
are unchanged. Normal gameplay therefore does **not** brake to zero. Zero and
negative-velocity handling are verified with explicitly controlled presentation
fixtures; changing the minimum driving speed would be a separate physics decision.

Runtime edits are limited to `js/render.js` and `js/audio.js`. Documentation edits
are `README.md`, `docs/side-facing-perspective.md` and this document. New checks:
`tools/distance-scenery-check.mjs` and `tools/distance-scenery-review.mjs`.
`tools/perspective-review.mjs` also normalizes JPEG decode size for deterministic
comparisons and reports exact PNG mismatches without dumping large buffers.
The rest of the pre-existing working tree remains protected against the checkpoint.
Earlier feature scripts that freeze the previous audio/renderer source hashes
are historical boundaries; this pass's checkpoint check protects the current one.

## Automated checks and review artifacts

Run from the repository root:

```text
node tools/distance-scenery-check.mjs
node tools/distance-scenery-review.mjs
node tools/perspective-motion-check.mjs
node tools/release-check.mjs
node tools/immersive-audio-review.mjs
node tools/perspective-review.mjs
```

The new browser check uses isolated saves and tests the actual root scripts over
offline `file://` and a temporary localhost server. Pixel fixtures are separate
from its unmodified native-loop startup/input check. It captures an actual
root-canvas/Web Audio clip with explicitly scheduled throttle/braking forces;
the underlying force integration remains the production implementation.

Generated evidence is in `.local-review/distance-scenery/`: `index.html`,
`throttle-braking.webm`, `observations.json`, `physics.json` and route screenshots.
The gallery links to the actual root game. The clip is a controlled visual/audio
fixture, not a human playtest or a recording of natural random event schedules.

## Manual playtest checklist

1. Open the actual root `index.html` directly in Chrome/Edge. Start a journey,
   choose **Perspective: Side-facing**, **Motion: Gentle**, and sound on. Enable
   the Physics Monitor if useful. Confirm scenery travels right, while the cabin
   remains at the passenger position with only subtle vibration/sway/bounce.
2. Watch a natural **Full Throttle** event and the following cruise. A painted
   landmark should progressively move faster as the speed readout rises. It
   should keep its earned speed after the event; it must not snap back to a
   cruising multiplier. At 23 m/s no further visual acceleration is expected.
3. Watch natural **braking**. Track the same kind of landmark as the readout
   decreases. Motion and engine pitch should progressively decrease together,
   without a texture jump, reversal, or a surge when the event ends. Normal
   driving bottoms out at 3 m/s. Use the labelled browser fixture/report to review
   zero-speed handling; do not change production physics to force a stop.
4. Watch a combined turn/brake or turn/throttle event. Confirm the cabin still
   sways subtly while the main side panorama continues rightward. A/D should
   still counter throttle/braking; W/S should counter turns. Solid and dashed
   guidance and spill direction must remain consistent with the cup.
5. On Neighborhood/City, watch lower road markings against the curb/buildings:
   only the road should creep slightly faster. Look for doubled curbs, torn
   lettering, split poles or a visible horizontal mask boundary. Check each
   route long enough to cross a complete loop; report any conspicuous seam or
   abrupt lighting change with the route and approximate time/distance.
6. Switch to **Minimal** during motion. Scenery should remain responsive and
   continuous at its gentler travel scale, while camera motion reduces. Engine
   pitch must not change merely because of the comfort setting. **Still** should
   freeze the view; returning to Gentle must resume from the held texture phase
   without catching up all the distance travelled while frozen.
7. Try both **Retro 3D** and **Clean 3D**, both perspectives, keyboard/arrows and
   two-finger controls at desktop and narrow mobile widths. Release to retain
   the angle; Space/Center returns smoothly. Check preparation/current ghosts.
8. Pause/resume, blur the window, mute/unmute, retry, switch routes and return to
   the menu. Confirm phase freezes on pause, audio fades cleanly, loops do not
   stack, and retry starts a fresh route with a full cup and reset scenery.

Human confirmation is still needed for comfort, perceived acceleration strength,
parallax subtlety and audio balance on real speakers/headphones. Browser checks
verify behavior and captured output, not subjective listening/playtest approval.

## Validation results

- **48 full approved-checkpoint replay pairs / 249,168 identical physics steps**:
  all four routes, both perspectives, three motion settings and two seeds. All
  authoritative state, input, liquid, spills/particles, events/RNG, completion,
  best scores, current guidance and predictive guidance matched on every step.
- Actual main-loop scenery/physics checks at 20, 30, 60, 120 and 144 FPS plus
  jitter passed for both views/all motion settings. Distance increments, warning
  neutrality, continuous event transitions, zero/reverse guards, pause/restart,
  motion changes, style changes and the final arrival step passed.
- Thirty existing cabin fixtures passed: engine vibration, suspension bounce,
  camera-relative sway, Minimal scaling, Still and pause/physics/RNG isolation.
- Chrome root-game checks passed over offline file:// and localhost: native
  startup and Minimal, real audio unlock, four street images, cabin-source/pixel/
  transform independence, no side-view yaw reversal, road-mask bounds and loop
  continuity. Mean per-channel change across a 0.04 px loop-boundary step was
  0.12–0.53 on a 0–255 channel scale across the four routes; no hard tile gap.
- The root canvas and mixed Web Audio were captured as a VP8/Opus WebM. Exported
  bytes and WebM header were verified; Chrome decoded and played the exported
  contents at 900 × 506 without a media error. Recorded scenery and engine pitch
  increased/decreased together through the labelled throttle/brake fixtures.
- Existing audio browser checks passed: desktop/touch unlock, stereo decode,
  decode fallback, actual engine AudioParam response, fades, mute/pause/resume,
  retry/routes/endings, stable loop counts, motion modes and attribution.
- Existing release checks passed: asset paths/checksums, grades, four ending
  dialogues, migration/Continue/Start, failed-best preservation, monitor and eight
  natural-event pairs / 41,528 identical steps. Script syntax and diff whitespace
  checks passed. No console/resource errors occurred in the completed browser
  scenery/audio runs.
- The existing perspective browser regression passed: native keyboard/arrows,
  Space/Center, Angle Retention, pause/retry, mobile touch, both cup styles,
  combined preparation/current guidance, spill directions, software fallback,
  file:// and localhost. All four Forward views/both styles match the pre-change
  pixels after identical decoded-JPEG preparation; source artwork is unchanged.
- Final scope audit protects all other pre-existing files and confirms unchanged
  Git HEAD on `feat/side-facing-passenger`. No commit, push, merge or publishing
  occurred. Manual comfort and listening approval remain outstanding.
