# Lateral turning and two-axis coffee model

The two-axis model extends the V0.7 baseline and the approved scenery checkpoint with independent longitudinal/lateral slosh, turning events and four-directional controls. The implementation, liquid rendering and predictive counterbalance guide have been manually playtested and approved. Final release checks are recorded in [release validation](release-validation.md).

## Coordinates and state

X points right, Y up and Z forward. `ax` is signed lateral acceleration, `ay` the vertical road acceleration and `az` longitudinal acceleration, all in m/s². Throttle/braking retain the previous speed-integration formula, now on Z. Gravity is 9.81 m/s²; speed still starts at 8 and is clamped to 3–23 m/s.

`sloshX` / `sloshZ` are independent angular displacement states in radians, with `sloshVX` / `sloshVZ` in rad/s. Positive means the surface rises/displaces toward the right or forward. They describe surface inclination, not a calibrated liquid center of mass. Cup lean has independent `tiltX` / `tiltZ` and angular velocities. Effective gravity in the vehicle frame is `(-1.22*ax, -max(2,G+ay), -1.22*az)`. Each damped slosh oscillator follows cup lean plus `atan2(-1.22*a, effective vertical gravity)`. The 1.22 response gain is the existing educational model approximation.

| Disturbance | Acceleration | Coffee response | Corrective lean |
| --- | --- | --- | --- |
| Forward throttle | +Z | Back / −Z | W / up / forward |
| Braking | −Z | Forward / +Z | S / down / back |
| Left turn | −X | Right / +X | A / left |
| Right turn | +X | Left / −X | D / right |

Diagonal controls normalize the input vector, so they do not grant extra maximum lean. The existing nominal 0.73 rad, sustained 1.05 rad target, response and damping are retained. Slosh magnitude has one radial limit of 1.25 rad. Persistent maximum lean remains risky in each direction. Opposing controls cancel. Keyboard aliases and simultaneous pointers are tracked separately and cleared on blur, pause/resume, restart and menu return.

## Turning and simultaneous disturbances

Turns use a separate seeded LCG stream, initialized from one gameplay random draw at route start. Their schedule is reproducible for the same initial RNG seed. Audio retains its own stream. Turn and driving events run in parallel; an independent road pulse also supports a pothole during throttle/braking and a turn. Normal potholes retain their previous vertical sine waveform and force coefficients. Road pulses replace the vertical road signal rather than doubling it.

Signed curvature is `direction * intensity / configuredRadius * sin(πu)²`. Direction is −1 for left and +1 for right; `u` runs from 0 to 1 during the turn. Entry and exit have zero curvature derivative. Actual lateral acceleration is `ax = v² * curvature`, yaw angular velocity is `v * curvature`, and effective radius is `1/abs(curvature)`. Straight motion reports no radius. Vehicle speed is not reduced by a radial acceleration in this simplified model.

At generation, a wider radius is selected when necessary to keep the initial expected peak acceleration near the configured `maxA`. This is not an acceleration clamp: if the jeepney speeds up during a turn, the lateral acceleration increases with v². The monitor reports the effective, envelope-dependent radius, not just the configured geometric radius.

| Route | First turn check | Gap after a turn | Duration | Base radius | Intensity | Entry maxA |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Neighborhood | 4 s | 5.5–8 s | 2.2–3 s | 75–120 m | 1 | 1.8 m/s² |
| City | 3.5 s | 4.5–7 s | 2.1–3 s | 60–100 m | 1 | 2.5 m/s² |
| Province | 3 s | 4–6 s | 2.2–3.2 s | 48–85 m | 1 | 3 m/s² |
| Mountain | 2 s | 1.2–2 s | 2.6–3.6 s | 28–48 m | 1.1 | 3.5 m/s² |
| Highway | 5 s | 8–12 s | 2.5–3.5 s | 140–220 m | 0.9 | 2.8 m/s² |
| Final boss | 2.5 s | 2.5–4.5 s | 2.1–3.1 s | 40–70 m | 1 | 4.2 m/s² |

A short warning precedes each actual turn. The original driving intensity, route duration, speed bounds, gravity, scoring, unlock logic, save formats and endings are retained. Only the new turn configurations and the circular-capacity model change the challenge; no additional driving-force rebalance was needed for the reference correction policy.

## One circular rim, including diagonal spill

The cup is approximated as a circular cylinder with model radius `W/2 = 80`, height 180 and initial mean liquid height `0.87*H`. These artwork/model dimensions are not SI lengths. Let `sx=tan(sloshX)` and `sz=tan(sloshZ)`. The highest point on the entire rim is determined by `R*hypot(sx,sz)`. The safe mean height is the disk integral of the inclined plane below the lowest spill rim, clipping negative heights at the cup bottom. Shallow slopes use the exact mean-height formula; deep slopes use 64 weighted circular chords. This is rotationally symmetric and uses one shared volume, rather than adding two independent axis spill penalties.

For example, with a full cup, either slope `(0.24,0)` or `(0,0.24)` fits. The diagonal `(0.24,0.24)` exceeds the rim and spills. The existing spill-rate coefficient is retained. Splash allowance uses vertical acceleration and the norm of both slosh velocities. Particles leave the corresponding continuous rim location, including front, back and diagonals. This is a simplified surface/volume model, not a fluid solver or energy-conserving simulation.

## Rendering, accessibility and review

All artwork files are unchanged, including the Route 01 custom panorama and fallback. Cup/hand pitch is a restrained affine projection of the existing sprite, applied consistently to its liquid mask and spill origins. The later [readability pass](slosh-readability-review.md) traces a direction-dependent liquid boundary inside that mask, revealing the opposite inner wall and adding meniscus/ripple cues. The [counterbalance guide](counterbalance-review.md) suggests corrective key taps beside the cup. Turning pans scenery opposite the yaw direction and adds bounded cabin sway. Existing velocity-responsive scrolling, throttle/brake gain and modulo looping remain intact.

Gentle/Minimal reduce only presentation. Still freezes scenery pan and cabin sway at their current offsets without resetting panorama phase; cup control and slosh remain visible because they are gameplay feedback. Pothole scene/cabin movement is not duplicated. The monitor retains its 0.1 s refresh and default hidden state. Its effective-gravity angle is the unsigned inclination from downward vertical, `atan2(hypot(gx,gz),gy)`; signed accelerations and yaw supply directional information. Specific kinetic energy remains `0.5*v*v` in J/kg, without assuming a coffee mass.

`node tools/turning-review.mjs` creates a temporary offline demo with independent throttle, brake, left/right turn and pothole buttons, plus two-axis and three-axis combinations. Its extra controls are outside the production source and use actual event envelopes. The Natural events button restarts the selected route with normal generators. Screenshots, copies and browser profiles remain in the printed temporary folder.

## Automated validation performed

- Correct throttle/brake/left/right signs, no disturbance on the untouched axis, combined X/Z and X/Y/Z forces, signed v²/r and yaw rate.
- Original longitudinal speed/distance and pothole formulas compared with the previous engine after the Z-axis rename.
- Circular rotational symmetry, diagonal overflow, eight particle/rim directions and deep-tilt quadrature checked against an 8192-slice numerical reference.
- Seeded full routes using neutral and brief corrective inputs, deterministic physical/particle states, and identical physical state across motion modes. Extreme combined-force tests run for 12,000 steps with finite bounded state.
- Actual main loop compared at 20/30/60/120/144 FPS and irregular timing, including turning pan.
- Native Chrome WASD/arrows, desktop/mobile combined-event gameplay on all six routes, two-finger diagonal input and independent release, 44px touch targets, portrait/landscape layout, live monitor values, both looping boundaries with nonzero pan and Still freeze. No console or resource errors.
- Actual visible menu and native gameplay over offline `file://` and localhost; all approved artwork checksums unchanged. Existing saves and migration remain compatible.

Reference policy, seed 123: short corrective inputs delivered approximately 97.5%, 89.0%, 80.4%, 72.2%, 65.0% and 49.7% across the six routes. Neutral input delivered 90.6%, 73.4%, 62.3%, 48.1%, 36.4% and 27.6%. Mountain had nine generated turns versus four on Highway in this replay. These are automated balance samples, not a guarantee across all random runs. The user's separate manual playtest approved the latest implementation; no additional gameplay or tuning changes were made during finalization.
