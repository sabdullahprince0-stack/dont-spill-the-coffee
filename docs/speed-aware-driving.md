# Faster travel and speed-aware driving

**Historical presentation tuning.** The speed-aware brake scheduler remains
current. Temporary event speed gains are superseded by
[persistent travel speed](persistent-travel-speed.md), with continuous graphs
and uninterrupted gameplay comparisons.

Implemented directly in the root game on `feat/side-facing-passenger`. This pass
intentionally changes driving-event selection and presentation. It does not
retune liquid, spill, cup orientation, vehicle integration or turn equations.

## Travel response and actual rendered measurements

Gentle is tuned around the 900 × 506 logical canvas at **8 m/s**:

| Reference condition | Previous rendered px/s | Current rendered px/s |
| --- | ---: | ---: |
| Cruise | 19.49 | 60.00 |
| Full Throttle | 43.85 | 150.00 |
| Braking | 4.29 | 16.80 |

These measurements inspect the actual panorama painting transform and separately
fit positive RGB feature translation between painted frames over 0.2 simulation
seconds. They are not only values read from a configured speed variable.
The reference fixtures hold velocity constant to isolate presentation tuning;
twelve natural phases in **each** version additionally use the real vehicle
integration, scheduler and corrective inputs on all four routes.

Natural throttle samples measured about **163–182 px/s**, versus **51–64** in
the previous root. Natural braking samples measured about **24–25 px/s**, versus
**10–12** previously, at those samples' high entry velocities. The first sampled
phases happen to precede schedule divergence for seed 123; later sequences do
diverge as described below. Videos show natural phase types from each version,
not a claim that every future event is identical.

`render.travelRate()` uses the smooth monotonic curve
`60 × (1 − exp(−max(0,v)/8)) / (1 − exp(−1)) × gain`.
Cruise gain is 1, throttle 2.5 and braking 0.28. At the 23 m/s vehicle limit this
gives about 90 px/s cruise and 224 throttle, rather than a hard speed cap or an
unreadable 431 px/s linear throttle rate. The curve still responds to velocity;
zero/negative velocity gives zero travel. These are initial presentation tuning
choices, not physical measurements of the jeepney or altered liquid forces.

Entry smoothing is **70 ms**, recovery **220 ms**. Extra velocity smoothing is
not added. Every new positive distance increment advances the current texture
phase using that step's perceived rate; no accumulated position is rescaled.
Movement remains left to right, with no reverse scrolling or motion blur.
The panorama scale, seam crossfades, artwork and road-only parallax helper remain
byte-for-byte equivalent to the baseline. Cabin motion remains separate.

Minimal keeps the existing `1.5 / 4.2` travel-comfort ratio, giving about
21.43 / 53.57 / 6 px/s at the same reference velocity. Its camera/suspension
reduction is unchanged. Still freezes the view without catching up hidden
distance on resume. Both motion modes remain presentation-only preferences.

Audio derives its established speed input from the new **Gentle-equivalent
painted rate / 2.436**. This makes the increased cruise pace audible as well as
the event contrast. Engine pitch, road noise and moving/stopped ambience share
that input, independently of comfort settings. Existing AudioParam smoothing,
stereo recordings, private audio RNG, event cues, pause/menu fades and decode
fallback remain intact. Engine idle remains audible when stationary.

### Native wall-clock check

Controlled pixel tests use deterministic software-GPU capture and simulation
time. A separate warmed, foreground **standard Chrome** run exercises the real
root rAF loop, full Clean cup, cabin and HUD: approximately **58.75 FPS and
60.24 logical px/s** cruising in real wall-clock time. Removing the cup or HUD
did not reveal a material bottleneck. No physics-clock change was needed.

The initial cold/forced-SwiftShader capture run was only about 5 FPS and therefore
advanced simulation time slowly under the preserved frame-delta cap. Its raw
wall-clock sample is retained in `observations.json`, separately from the warmed
native result in `native-default.json`. Neither test is a performance guarantee
for every device. Viewport size and the existing 1.017 camera overscan also scale
visible screen pixels; the tables normalize to the logical 900px canvas.

## Speed-aware selection

The old `newEvent()` selected brakes from fixed probabilities/queued chains even
when there was little speed left to shed. The speed minimum then clamped repeated
braking, while the visual brake multiplier made the scenery nearly stationary.

`js/driving-events.js` reviews each fully sampled brake candidate **before** it
is assigned to `state.event` or produces a warning. A brake is eligible only if:

1. Actual current speed is at least **7 m/s**.
2. Predicted speed at force onset, after the warning interval, is at least 7 m/s.
3. The predicted minimum remains at least **4.5 m/s** through the force plus a
   **350 ms residual-acceleration tail**.
4. Its force onset is at least **1 simulation second** after the previous
   accepted brake's force end.

The read-only projection mirrors the existing 120 Hz longitudinal envelope,
acceleration relaxation and 3–23 m/s clamp. Scheduling happens after the tick's
clock advance but before vehicle integration, so it includes that pending tick,
including residual deceleration. Tests compare this projection with live physics.
It consumes no random numbers and never integrates or changes liquid state.

An ineligible brake becomes **Full Throttle**, with the **same warning start,
duration, force magnitude and event slot**. It is not rerolled or replaced with
idle time. This includes previously queued brake chains, which are validated
again when materialized. Other event types retain their original envelopes,
selection weights, gaps and chaining probabilities. Route parameters stay intact.
High-speed follow-up brakes remain possible after sufficient recovery; this is
not a universal ban on repeated braking.

Only the selected event is published. Rejected brake names/forces never enter
the HUD, audio cue or predictive-coach schedules. A low-speed rejected brake
therefore produces an acceleration warning and A preparation, not a misleading
D brake ghost. Existing current/solid guidance still follows actual forces;
residual physical deceleration can legitimately require a different current
correction from the upcoming acceleration target.

Turning remains independent and still overlaps braking and throttle when
physically eligible. The new runtime-only `brakeRecoveryUntil` resets on route
start/retry and is not added to campaign saves. No controls, stored progress,
cup preferences or assistance settings are migrated or erased.

## Intentional replay differences and challenge

`validation.json` records all event sequences and scores from **512 natural runs**:
32 seeds × four routes × neutral/reactive-corrective inputs × before/after.
There are 256 current-scheduler runs, totaling 2,657,792 natural simulation steps
across both versions. Each version is deterministic for its seed/inputs.

| Metric across the sampled sequences | Before | After |
| --- | ---: | ---: |
| Started brakes with current/onset speed below 7 m/s | 337 | **0** |
| Low-speed brakes directly following a brake | 190 | **0** |
| Active-braking frames pinned at the 3 m/s floor | 53,611 | **0** |
| Started accepted brake events | 1,589 | 1,213 |
| Replaced brake candidates | 0 | 452 |

Accepted brakes, both turn directions, potholes/rough road, event chains,
turn/brake overlaps and turn/throttle overlaps all remain present. Replacement
accelerations occupy the old event slots. Recovery raises mean travel speed,
which changes the lateral demands of turns without retuning the turn model.

| Route | Neutral mean coffee before → after | Reactive controller passes before → after |
| --- | ---: | ---: |
| Neighborhood | 89.12% → 88.95% | 32/32 → 32/32 |
| City | 74.17% → 74.42% | 32/32 → 32/32 |
| Highway | 39.78% → 39.21% | 32/32 → 32/32 |
| Final Delivery | 27.70% → 27.39% | 32/32 → 30/32 |

Neutral Highway passes decreased from 16/32 to 11/32; no-input Final Delivery
still passed 0/32. Mean coffee remains similar overall and sustained maximum
tilt still fails all routes. These checks do not indicate an easier game. The
two additional reactive-controller failures on Final Delivery are a meaningful
sequence/difficulty change for manual review. That controller reacts to current
equilibrium and does not anticipate with the dashed preparation target.

Natural before/after replays are **not expected to be identical**: selected kinds
and longitudinal trajectories change; later spills can alter consumption of the
existing gameplay random stream, and actual-speed-dependent turn radii can
change. Each individual candidate keeps its original random draw count, timing
and magnitude; no rejection reroll loop was introduced. Exact liquid regression
is therefore verified with a separate matched **old event tape** in both games:
24 replay pairs / **124,584 identical physical steps**, including liquid/slosh,
spills, particles, RNG, control state, guidance, completion and saves.

## Validation, recovery and files

Run from the root, with optional Node 24/Chrome for development checks:

```text
node tools/driving-speed-check.mjs
node tools/driving-speed-review.mjs
node tools/release-check.mjs
node tools/immersive-audio-review.mjs
```

The suite also covers 36 forecast/live profiles (including pending tick and
residual acceleration), 36 velocity/event/motion/audio fixtures, warning/ghost
coherence, recovery reset, same candidate draw counts/cadence, sustained-tilt
risk, and the actual main loop at 20/30/60/120/144 FPS plus jitter.

The Chrome review opens the root over offline file:// and localhost. It checks
Clean/Retro pixels against the checkpoint, software renderers, permanent Side,
native keyboard/Space retention, mobile touch, pause, preferences, loop boundaries
and no-blur filters. A rejected low-speed brake is also checked in the actual
painted HUD and predictive warning, with a screenshot. Exported VP8/Opus clips
are byte/header verified and actually decoded/played. Browser profiles are
isolated from player saves. No completed browser run has console/resource errors.

The existing release checks pass for assets, grades, four successful ending
dialogues, save migration/Continue/Start, failure preservation, monitor and eight
natural replay pairs / 41,528 steps. Existing audio browser checks cover stereo
decode/fallback, desktop/touch unlock, engine response, fades, pause/mute/retry,
routes/endings and stable loop counts. Physics source comparisons prove all
capacity, liquid, spill, particle, turn and vehicle-integration code outside
`newEvent()` unchanged. Camera, guidance, cup model and control files are protected.

The complete baseline is preserved at
`.local-review/checkpoints/before-speed-aware-driving/` (**118 files**). Its
`files/index.html` is playable with the previous scheduler and travel pace.
Verify with `node tools/checkpoint.mjs --verify .local-review/checkpoints/before-speed-aware-driving`.
Earlier snapshots and all original artwork remain intact. Preserve newer work
before restoring any files; no Git commit is required for recovery.

Changed runtime files: `index.html`, `js/state.js`, `js/main.js`, `js/physics.js`,
`js/render.js`, `js/audio.js`. New runtime module: `js/driving-events.js`.
Documentation: `README.md`, a follow-up banner in `docs/permanent-side-speed.md`
and this document. New checks: `tools/driving-speed-check.mjs` and
`tools/driving-speed-review.mjs`. Other pre-existing work is preserved.

## Manual review

Open `.local-review/speed-aware-driving/index.html` for the rendered reference
measurements, natural phase tables, all-route sequence audit, before/after clips
with audio, and recovery-warning screenshot. Both clips use Clean 3D and hide
the game HUD in their comparison crop; captions are review-only. Their event
schedules can differ intentionally. Unmute one clip at a time.

Play the actual root with Gentle first, then Minimal. Judge whether cruise now
feels fast enough and Full Throttle has an immediate, much stronger rush while
painted text remains readable. Check gradual braking from high and moderate
speed, then the acceleration/recovery period rather than another near-stopped
brake. Test turning during both acceleration and braking, especially on Final
Delivery. Keep matching the solid ghost; prepare for the dashed one without
prematurely tilting. Try both cups, retained-angle corrections, Space, pause,
blur, retry, sound and all assistance modes.

Readability, comfort, speaker/headphone balance and changed late-route difficulty
still need human approval. Automated controllers and mobile emulation are not a
human playtest or physical-device certification. No commit, push, merge or
publishing is part of this implementation.
