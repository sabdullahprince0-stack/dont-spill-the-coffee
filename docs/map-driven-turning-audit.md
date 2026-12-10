# Map-driven turning: feasibility audit and proposed implementation

Historical pre-implementation audit, retained for design rationale. For the
current published implementation and recovery, see
[map-driven turning](map-driven-turning.md) and
[presentation checkpoint](presentation-checkpoint.md).

Status: **proposal only; runtime unchanged**. Branch: `feat/functional-minimap`.
Git HEAD remains `70507613a4232c7f66e82d97d5caa8c5e732dc6a`.
That commit predates the uncommitted minimap; the snapshot below preserves the
actual current playtest build, including the rotating marker.

## Recoverable baseline

Created and verified `.local-review/checkpoints/before-map-driven-turns/`:
151 tracked/non-ignored untracked files, SHA-256 manifest, binary working-tree
patch, status and recovery notes. It includes all runtime scripts, minimap data,
approved artwork and audio. No Git history was changed. Browser saves and other
ignored review inputs are not included.

```powershell
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-map-driven-turns
```

To play the preserved build, open that folder's `files/index.html`. For an
independent recovery, copy `files/` into an empty folder. Review and preserve
newer work before restoring individual files into the root game. Using the
lighting Git commit alone would omit the current minimap work.

## Cause of the mismatch

`js/minimap.js` computes marker position from `p = clamp(sim.t / duration,0,1)`
and heading from the map polyline. `physics.newTurn()` independently selects
left/right, radius, duration and gaps using its turn RNG. Their turn locations,
directions and envelopes have no connection.

The current signed physical curvature is
`direction * intensity / radius * sin(PI*u)^2`. The force calculations are
`ax = speed*speed*curvature` and `yawRate = speed*curvature`.
The liquid solver consumes `ax`, `az` and `ay`. Cabin/panorama motion consumes
those accelerations and `yawRate`. Warnings read `sim.turn`; counterbalance
forecasting separately mirrors the old turn envelope in `advanceDriving()`.
There is an optional `physics.updateVehicle` hook in that forecast, but the
current runtime does not define it.

All map heading calculations must correct for the 1200 × 1600 image aspect
ratio. In image coordinates (right/down), a positive signed angular change is
a vehicle **right** turn and a negative change is **left**. Determine it from
`atan2(cross(incoming,outgoing), dot(incoming,outgoing))`, not whether the marker
is moving toward the left/right side of the display. For example, north → east
is right; south → east is left.

## Four-route findings

Times below describe the *current icon rotation windows*, not proposed physical
turn durations. The audit suppresses sub-quarter-pixel joins and tiny alignment
corrections, groups polygon edges into gradual bends, and separates major
corners. Counts are major signed curvature phases, not recommended independent
events. Existing counts come from two seeded current-build replays (123 and
731291), using an instantaneous corrective policy; they are not human results
or estimates of pass rates.

| Route | Existing turns begun | Map phases | Main difficulty implications |
| --- | --- | --- | --- |
| Neighborhood, 32 s | 3 | 5: L/R/L/R/L | Two bends and three corners; first bend 2.88–6.90 s, earlier than the old 4.71 s onset. Corners near 13.48 and 15.96 s provide much less recovery than the old gaps. Likely more direction changes; spill impact needs measurement. |
| City, 38 s | 4–5 | 8: R/L/L/R/L/L/R/L | Five ordinary corners plus roundabout entry/circulation/exit. More corrections and clustered force phases; highest synchronization/ghost risk. |
| Highway, 48 s | 4 | 0 | Its approved path is straight. Faithful map scheduling removes lateral turns; acceleration, braking and potholes remain. This will reduce lateral challenge unless a separate map-layout change is approved. |
| Final Delivery, 55 s | 8–9 | 4: L/R/L/R | A broad first left bend around 0.92–12.31 s, then roundabout phases around 28.76–32.76 s. Fewer distinct maneuvers but an earlier, much longer initial lateral load. Difficulty may fall overall while sustained/combined loads become more important. |

Neighborhood's other rotating windows are approximately 13.32–13.64,
15.80–16.12, 19.75–22.18 and 29.25–29.57 seconds. City's ordinary corners are
around 5.54, 9.58, 13.81, 17.82 and 19.22 seconds. Its roundabout entry is near
26.10 s, circulation spans roughly 26.18–27.89 s, and exit is near 27.97 s.
The entry and first circulation knot are only **0.077 s apart**. Final Delivery
has a comparable **0.154 s** entry-to-circulation gap. These cannot be treated
as full-strength independent turns with separate recovery/warning periods.

Use approximately **5 / 6 / 0 / 2 parent maneuvers** as the initial grouping:
City's last three phases form one roundabout, as do Final Delivery's last three.
This grouping is a design proposal, not an implemented scheduler.

The three consecutive campaign endpoint pairs are still disconnected. Preserve
them and reset each route plan with the existing route reset; do not generate
fictional turns between deliveries.

## Important physical limitation

The map is a schematic timed journey, not a calibrated physical trajectory.
Marker progress is independent of instantaneous SI vehicle speed. A sharp map
corner is also a zero-radius polyline vertex, which requires a finite transition
window before it can describe a controllable turn.

Exact marker/physical yaw equivalence would require
`curvature = headingRate / speed`, giving `ax = speed * headingRate` while
retaining the existing equations. The current short icon blends peak near
7.2–7.4 rad/s: approximately **58–59 m/s² at 8 m/s**, or **165–171 m/s² at
23 m/s**. These would drastically change difficulty.

For comparison, a full 90° heading change using the current sine-squared force
shape at 23 m/s would require about **40 / 29 / 26 / 17 seconds**, respectively,
to stay within the routes' nominal 1.8/2.5/2.8/4.2 m/s² design references. Several
such turns do not fit the approved route durations. Those references currently
guide radius selection at warning time; they are **not hard force caps**.
Measured baseline peaks reached about 2.01 / 2.46 / 3.33 / 8.09 m/s² in the two
replays because speed can increase after a radius is selected.

Consequently, recommend **shared direction, location, timing and curvature
shape with calibrated physical strength**, rather than claiming literal map
angle equals integrated physical yaw. Literal equality would need an explicit
change to the path/clock/force budget. Do not silently convert Blender units
into metres, clamp acceleration after the calculation, or change durations.

## Recommended synchronization strategy

1. **Create a pure route-trajectory service independent of the HUD.** Move the
   shared normalized path/heading analysis ahead of physics in classic-script
   load order. Turning must work with the minimap Off, image load failure, both
   cups, every motion setting and different frame rates. Keep marker position
   and duration-based progress unchanged.

2. **Precompute deterministic maneuver metadata.** Extract signed heading
   changes and relative curvature from the approved path, ignoring geometric
   export noise. Classify long road bends, sharp corners and compound
   roundabouts. Store normalized locations, maneuver IDs, phase boundaries and
   warning times separately from artwork. Use a finite smooth window around a
   sharp corner, centered on its mapped vertex. Existing turn-duration ranges
   are useful initial references; contract or group windows where road geometry
   leaves insufficient space. The marker's rotation must adopt the same
   approved window as the force phase, rather than retain an unrelated 0.16 s
   blend. This intentionally changes rotation timing, not marker position.

3. **Use one authoritative signed curvature sample.** Geometry supplies its
   relative shape; existing physical-radius/intensity settings supply its
   calibrated magnitude. One concrete representation is a shared smoothed,
   unwrapped geometric heading `theta(p)`, with
   `g(p) = theta'(p) / max(abs(theta'))` over a parent maneuver, then
   `curvature(p) = (intensity / radius) * g(p)`. The positive scale preserves
   every sign change and active interval while giving curvature physical model
   units. Straight maneuvers have zero curvature. Derive visible phase boundaries
   from the combined profile's zero crossings, not overlapping polygon knots.
   Retain sine-squared entry/exit behavior for isolated
   turns and continuous smooth profiles for gradual bends/roundabouts. A parent
   maneuver can contain entry, circulating and exit subphases. It is sampled
   once per 120 Hz tick; never sum an old random turn with a map turn or treat
   every polygon vertex as an event. Short connectors should not become
   full-strength rapid reversals. Long bends need conservative strength review
   across the full 3–23 m/s range because later throttle can raise `v²/R`.

4. **Share the sampler with prediction and presentation.** Physics and the
   forecast clone call the same pure `curvatureAt(program,t)` function. Preserve
   `ax=v²*curvature`, `yawRate=v*curvature`, longitudinal integration and every
   liquid/spill equation. Cabin sway/pan keep consuming the resulting physical
   fields. The icon's geometric heading uses the same phase signs/windows;
   curvature strength remains a calibrated game-model input as described above.
   Keep the permanent side-facing basis: isolated right acceleration recommends
   W/away and left recommends S/toward; combined forces must still be calculated
   by counterbalance, not hardcoded into event labels.

5. **Reveal warnings from that same immutable plan.** Keep current per-route
   warning leads as initial references (0.70/0.66/0.54/0.50 s). Reveal early route
   bends from time zero if necessary, never delay a mapped turn merely to fit
   a warning. Queue one parent maneuver, with one initial warning chime and
   meaningful phase changes rather than repeated roundabout alerts. Forecasters
   can access the shared program, while the UI only reveals imminent phases.
   Audit the current `warningStart + .25 s` reference: on the short roundabout
   entry it can already land in the opposite phase. Use a phase-bounded force
   reference (or an earlier local peak), not a distant peak on a long bend,
   and preserve the rule that the solid target follows the
   current force until onset. Check the unchanged 48°/s control rate and reaction
   allowance; attenuate/restructure unreadably short transitions instead of
   demanding impossible alternating corrections.

6. **Retain longitudinal driving rules.** Do not change the speed-aware brake
   selector, 3–23 m/s integration, brake recovery, persistent scenery velocity
   or its audio coupling. Throttle/braking/potholes remain eligible during
   appropriate turns. Avoid stacking lateral programs; do not blanket-disable
   all other driving events. Any later overlap-aware rescheduling of those
   events is a separate balance decision, to be justified by replay results.

7. **Preserve deterministic replay behavior deliberately.** Turn extraction and
   scheduling use no random draws or render time. Keep initial random-draw
   conventions and existing longitudinal rules. Same build/seed/inputs must
   replay identically. Old and new runs will not necessarily consume identical
   global RNG streams: droplets use `Math.random()`, so changed spills can alter
   subsequent longitudinal samples. Compare difficulty using recorded identical
   longitudinal event tapes, then separately verify normal seeded replays.
   Splitting RNG streams would be a separate versioned change, not a hidden
   part of this scheduler.

## Implementation and approval sequence

After strategy approval, implement in small reviewable steps: (1) pure geometry
and maneuver metadata with timing/sign plots; (2) map-driven scheduler and shared
forecast sampler; (3) warnings/marker/cabin synchronization; (4) difficulty and
mobile/browser review. Preserve the baseline throughout and keep the old
liquid solver unchanged.

Validation must include straight → left/right, north/east/south/west sign tests,
roundabout entry/circulation/exit, S-bends, close corners, early warnings, route
end truncation, pause/retry, minimap On/Off, reduced motion and frame-rate
independence. Compare unchanged solver behavior under identical force/input
tapes; compare Z speed, brake eligibility and scenery velocity under identical
longitudinal tapes. New-scheduler repeats must be deterministic, but intentional
new force histories should not be expected to match old liquid states.

Report per-route turn duty time, peak/95th-percentile lateral acceleration,
direction reversals, combined-force overlaps, warning reaction budgets and cup
loss under multiple reaction policies/seeds. Do not claim unchanged difficulty
from unchanged equations. Manual playtesting remains necessary, especially for
the straight Highway and City's roundabout.

Audit data and current-schedule comparison timeline are in
`.local-review/map-turn-audit/audit.json` and `timeline.svg`. The local audit
script only analyzes geometry and replays the current implementation; it does
not install a prototype scheduler. No runtime changes, commit, push or merge
are part of this audit.
