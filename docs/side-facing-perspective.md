# Experimental side-facing passenger perspective

**Historical implementation record.** Side-facing is now permanent, Forward is
retired, Clean 3D is the default, and scenery has explicit event contrast. See
[current behavior, measurements and recovery instructions](permanent-side-speed.md).

The actual root `index.html` now has **Perspective: Forward / Side-facing** in
the header and Settings. Forward remains the reload default. Selection lasts
through retries and route changes without a new localStorage key. The existing
handless Retro 3D and Clean 3D cups and Angle Retention are available in both views.
Open `index.html` directly, or use Live Server as before.

The subsequent [distance-driven scenery refinement](distance-scenery-playtest.md)
replaces the event-based scrolling gain with actual travel-distance increments,
adds road-only parallax where supported, blends side-view loop boundaries and
ties engine pitch to velocity. The original implementation/checks below describe
the perspective pass; the linked follow-up records current scenery behavior.

Side-facing places the player on the **left passenger bench looking directly
across to the opposite windows**. The jeepney's front is to the player's left,
with a small FRONT arrow for orientation. The entire exterior scrolls coherently
to the right as the jeepney travels forward; the view no longer splits the
panorama into oppositely moving halves. Panorama files, colors, scale, looping
blend and route mapping remain unchanged.

| Vehicle event | Side-view inertial liquid movement | Countertilt |
| --- | --- | --- |
| Full throttle | Right, toward the vehicle's rear | A / left |
| Braking | Left, toward the vehicle's front | D / right |
| Right turn | Toward the player / near rim | W / away |
| Left turn | Away from the player / far rim | S / toward you |

Inputs combine for overlapping events. W/S and the up/down arrows mean **away
from / toward the player** in Side-facing mode. Hold a direction to adjust;
release to retain the angle. Space / Center cup smoothly returns upright.
Switching perspective preserves the retained physical pose, wave, coffee,
vehicle, events and particles. It clears held keyboard/pointer inputs and a
pending Center action so an ongoing press cannot change meaning across views.
The cup can appear to rotate on a switch because the camera now sees the same
physical pose from a different direction.

## Existing art and the experimental cabin

Before implementation, `interior.png`, `interior-2.webp`, `interior-5.webp` and
`interior-6.webp` were inspected. They share a forward-facing composition: a
driver/windshield ahead, a dark painted ceiling and lamp, weathered metal window
frames and reddish worn bench upholstery. There is no dedicated side-view asset.

`js/side-interior.js` constructs a cached canvas from each route's own interior.
It projectively flattens the existing **right wall and bench** into the opposite
wall, reuses the original roof/lamp, and retains the window transparency. It
does not generate, overwrite, recolor or replace any artwork, add a new texture,
or load a hand layer. Caching occurs once per loaded interior; no per-frame
texture mesh construction is needed. Native canvas drawing keeps file:// working.

This is an experimental reconstruction: the source painting does not contain
every surface visible from the requested seat. Its ceiling is compressed and
some wall/bench brushwork stretches. A purpose-painted side illustration would
improve those areas. The experiment is playable without that new asset.

Measured in the logical canvas band y=74..336, Route 01's original alpha openings
expose 65,226 pixels; the side reconstruction exposes 124,536 (about **1.91×**).
This measures cabin-window transparency before the foreground cup/HUD occlude
it, rather than claiming that every landmark is simultaneously visible.

## Exact artwork brief for a finished side interior

Prepare an RGBA PNG at **1672 × 941**, matching the existing interiors' resolution
and approximately 16:9 canvas. Suggested base filename: `assets/interior-side.png`.
Matching transparent variants can be named `interior-side-2.webp`,
`interior-side-5.webp` and `interior-side-6.webp` for City, Highway and Campus;
these proposed files are not runtime dependencies yet. Use lossless alpha for
WebP. Provide the layered source separately if available.

- Camera at seated eye level on the left longitudinal bench, square to the
  opposite right wall. Vehicle front is left; rear is right. No forward tunnel
  vanishing point, central driver, dashboard or windshield composition.
- Match the supplied cabin's rough oil-brush strokes, warm earth tones, chipped
  brown/black steel, weathered metal rails, reddish worn upholstery, old ceiling
  and warm lamp. Use the inspected route interiors as the material/color guide.
- Broad opposite windows span most of the width. In 900 × 506 logical canvas
  coordinates, target the main clear openings around **y=85..310**, roof around
  **y=0..74**, sill around **y=310..337**, and bench/lower wall **y=337..506**.
  Keep mullions narrow and the central view unobstructed. Preserve plausible
  window rails and a seated, straight-on bench perspective.
- Window holes must be genuinely transparent, including antialiased edges.
  Paint no exterior buildings, glass reflections or moving scenery into them;
  the existing panoramas supply the exterior. Preserve the route lighting on
  cabin materials without baking a tint into the window holes.
- Omit hands, cups, liquid, characters, UI and lettering. The handless cup and
  guidance are separate runtime layers. Allow small camera overscan at edges.

## Coordinate and physics boundary

Vehicle state remains **X right, Y up, Z forward**. For Side-facing, the camera
basis is `viewX = -vehicleZ`, `viewZ = vehicleX`; its inverse maps view inputs
back to the existing cup-control integrator. Only this signed permutation and
its inverse are used. The authoritative `physics.js`, cup-control `advance()`,
cup mesh/volume implementation, route tuning, fixed 120 Hz loop, saves and RNG
streams are unchanged. The Physics Monitor continues to report vehicle axes.

The bridge transforms cup tilt and relative slosh together. Ghosts receive the
same transformation, projection, pivot and bounce. Guidance computes equilibrium
and forecasts in vehicle space, with key labels and displayed angles mapped to
the passenger view. Cached preparation warnings relabel on the next render.
No target or forecast rotates the physical state.

Spill particles keep their original authoritative state and random calls. The
bridge projects the lip, ejection direction and near/far draw order in the new
view. A zero original lateral ejection hides its random horizontal multiplier;
the side presentation uses the multiplier's midpoint (110 px/s) in that case,
without changing the spill calculation or amount. In-flight particles are
reprojected at their existing age when perspective changes. Camera vibration,
suspension and sway remain presentation only, with force responses in the new
basis. Gentle/Minimal retain their scales; Still disables cabin motion.

## Validation and local comparison

The complete pre-change working tree is hash-verified at
`.local-review/checkpoints/before-side-facing-passenger/`. Open its
`files/index.html` to play the previous game. This checkpoint preserves earlier
uncommitted work and does not create a Git commit.

Files changed for this experiment: `index.html`, `css/styles.css`,
`js/cup-controls.js`, `js/cup3d-bridge.js`, `js/counterbalance.js`,
`js/immersion.js`, `js/render.js`, `js/ui.js` and `README.md`. New files are
`js/perspective.js`, `js/side-interior.js`, this document, and the three
`tools/perspective-*.mjs` regression scripts. Other pre-existing uncommitted
changes were preserved.

Run `node tools/perspective-check.mjs` for physics/control/forecast/checksum
regression and `node tools/perspective-review.mjs` for real Chrome file:// and
localhost checks, native input, rendered comparison and screenshots. The browser
script uses an isolated temporary profile. Run `node tools/release-check.mjs`
for existing progression, endings, monitor, save and natural-event checks, and
`node tools/retro-cup-review.mjs` for the existing cup/fallback browser checks.
`node tools/perspective-motion-check.mjs` checks camera-relative force responses,
engine vibration, suspension, reduced-motion scaling and pause isolation.

Generated evidence lives in `.local-review/side-facing/index.html`,
`observations.json` and `physics.json`. Deterministic visual fixtures are clearly
separate from native-loop input checks. Automated checks are not a human
playtest; final comfort/readability and any purpose-painted replacement still
need visual approval.

Validation performed for this implementation:

- 96 complete pre-change/current replay pairs, **498,336 identical 120 Hz steps**,
  across both views, all routes, two seeds, all motion settings and neutral/
  corrective inputs; includes style switching and preserved random call counts.
- 39 protected source/asset hashes, the unchanged Angle Retention integrator,
  144 liquid/control/spill forecasts and 3,264 shared cup/ghost projection calls.
- Throttle, braking, both turn signs and combined warnings; cached-warning
  relabeling; no premature tilt commands; sustained maximum tilt still spills.
- Frame-rate checks at 20/30/60/120/144 FPS and jitter in both views; 30 cabin
  motion/force fixtures with vibration, bounce, sway, pause, Minimal and Still.
- Real Chrome offline file:// and localhost; native keyboard/arrows/Space,
  retained angles, live comparison, pause/retry, settings and 390px mobile touch.
- Forward canvas pixels exactly match the checkpoint in all four routes/both
  styles. Side preparation/current ghosts, signed spill trajectories and both
  offline software cup styles render successfully. No console/resource errors.
- Existing release checks pass: asset paths, grades, all four successful ending
  dialogues, save migration/Continue/Start, failed-best preservation, monitor,
  and eight natural-event pairs with 41,528 identical steps. Existing Retro cup
  browser regression passes, including its software fallback and mobile checks.
- Script syntax and `git diff --check` pass. Original artwork, unrelated earlier
  work and Git HEAD are unchanged. No commit, push, merge or publishing occurred.
