# Persistent travel speed

Implemented in the root game on `feat/side-facing-passenger` and manually approved
for the [stable gameplay checkpoint](stable-gameplay-checkpoint.md). No push or
merge is included. This supersedes the temporary event gains in
[speed-aware driving](speed-aware-driving.md). The brake scheduler itself stays
unchanged.

## Diagnosis and behavior

Previously, `render.updateScenery()` chased a 2.5 throttle gain, .28 brake gain,
or 1.0 cruise gain. The 220 ms return to cruise caused the visible slowdown at
throttle exit even though physical vehicle speed remained elevated. Audio read
the same temporary gain and dropped pitch too. Longer recovery smoothing would
only delay that reset.

The renderer now owns one runtime presentation velocity in logical canvas px/s.
It begins at the approved **60 px/s** and integrates the existing longitudinal
acceleration `sim.az` at **120 Hz**. There is no event-specific speed target and
no recovery-to-cruise operation. Event warnings, turning and event endings cannot
reset it. Residual physical acceleration continues briefly as it settles; once
acceleration settles, cruise retains the accumulated velocity. Road events retain
their existing small longitudinal contribution, without resetting travel.

Presentation acceleration tapers near the **16.8–240 px/s** readability bounds:

- Positive physical acceleration grows presentation velocity toward 240, with
  response factor 1.1 per unit of accumulated longitudinal velocity change.
- Negative physical acceleration reduces it toward 16.8, with response factor
  .7. The lower velocity then persists through cruise.
- Each step uses the exponential integral of that acceleration response. These
  factors exaggerate perception; they are not SI vehicle acceleration, mass,
  momentum or a second source of liquid forces. No velocity smoother is added.

Tapering lets repeated throttle events add speed without an immediate hard cap
on the first event. The ceiling is only about 7% above the previous maximum
throttle presentation rate. Actual vehicle speed remains clamped at 3–23 m/s;
brake eligibility and its read-only forecast continue to use that physical state,
including residual acceleration, onset speed and recovery. Presentation velocity
never enters the scheduler, guidance, physical distance or coffee calculations.

New physical distance is consumed once to advance panorama phase. Old phase is
never rescaled, reversed or reset at an event boundary. Gentle/Minimal retain
their 1 / (1.5 / 4.2) ratio. Still consumes hidden distance while retaining the
same presentation velocity, with no catch-up on resuming motion. Pause freezes
velocity and scenery; route start/retry resets them. Zero/negative physical speed
paints no travel. Cabin response, panorama scale/seams/road parallax and artwork
are unchanged.

Engine pitch and road sound read the same sustained Gentle-equivalent velocity,
independent of comfort settings. Positive `sim.az` still drives engine load and
filter response; event cues/rattles/horns remain intact. The recorded moving-bed
blend now spans the full presentation range, instead of already saturating at
ordinary cruise. Recording files, private audio randomness, decoder fallback and
fade/voice lifecycle are unchanged.

## Continuous review

Open [the local review gallery](../.local-review/persistent-travel/index.html).
It contains continuous before/after rendered-speed graphs and uninterrupted
gameplay clips with audio for all four requested sequences, plus repeated
throttle and a pothole. Every clip starts once and runs through its full sequence;
there are no phase cuts, event-boundary resets or hidden cruise intervals.

Graphs use measured **painted panorama translation at 20 Hz**, in logical canvas
px/s. Independent RGB feature tracking checks painted displacement every 0.2 s.
The physical m/s trajectory appears on a separate axis. Four additional graphs
cover entire natural routes with the unchanged scheduler and matching corrective
inputs. Raw data is in `rendered-traces.json`; model regressions are in
`validation.json`. This distinguishes measured scenery motion from an isolated
event target or a physical-speed-only plot.

The controlled throttle → cruise → brake model replay illustrates the change
(point samples below supplement the continuous graphs):

| Time/phase | Before px/s | Persistent px/s |
| --- | ---: | ---: |
| Initial cruise | 60.00 | 60.00 |
| 450 ms into throttle | 160.31 | 181.49 |
| Cruise after throttle settles | 74.60 | 238.46 |
| Cruise after braking settles | 60.00 | 27.52 |

These are presentation rates, not vehicle measurements. The user manually
approved persistent speed, acceleration and braking on 2026-12-08.

## Checks and recovery

```text
node tools/persistent-speed-check.mjs
node tools/persistent-speed-review.mjs
node tools/release-check.mjs
node tools/immersive-audio-review.mjs
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-persistent-travel
```

The model checks compare **24 full natural replay pairs / 124,584 identical
physical steps** across four routes, both cups and all three motion settings.
They compare complete physical state, coffee, particles, event RNG, guidance,
cabin response, braking decisions, ending outcomes and saves. They also exercise
the five continuous sequences, motion/Still transitions, zero-speed guards,
pause/retry, metadata-only event changes, shared audio targets, 36 real
braking forecast profiles, and the actual main loop at 20/30/60/120/144 FPS and
jitter. All pre-existing files except the two runtime edits, documentation
and updated audio review probes are checksum-protected against the checkpoint;
the entire drawing path remains
identical.

The release suite separately passes original asset checksums, save migrations,
Start/Continue, grade thresholds, all four successful dialogues, failure
preservation, monitor refresh and eight natural replay pairs / 41,528 steps.

The existing audio lifecycle review, updated to probe sustained presentation
velocity, passes offline stereo decode, actual desktop/touch unlock, engine
response, fades, pause/resume/mute/retry, routes/endings, stable loop counts,
all motion modes and attribution, without console/resource errors.

The Chrome review verifies actual offline `file://` startup, native keyboard,
Angle Retention/Space, both cups/preferences, pause and mobile touch/layout.
Pixel readback and video export use a temporary localhost development server
because Chrome taints local image canvases for readback over `file://`; the
game itself still requires no server. Browser profiles are isolated from player
saves. Automated browser and controller checks are not a human playtest.

Completed capture/export validation: **10 gameplay/audio clips**, **2,040
continuous painted observations**, **500 independent RGB checks**, all four
natural route pairs and identical Clean/Retro cup pixels. All ten VP8/Opus files
were actually decoded and played in Chrome. The gallery's nine standalone SVG
graphs render correctly. No unexpected console/resource errors remain; Chrome's
normal canceled metadata-only video requests are counted separately. To recheck
an existing capture without recording again, run
`node tools/persistent-speed-review.mjs --verify-exports`.

The earlier fixed-gain presentation fixtures in `driving-speed-check.mjs`,
`driving-speed-review.mjs` describe historical behavior. Run them against
their matching checkpoint when reproducing old results.

Recovery: the intact **122-file** pre-change root is preserved at
`.local-review/checkpoints/before-persistent-travel/files/index.html`, with hashes,
working-tree patch and status. Preserve any newer work before copying files back.

Runtime changes: `js/render.js`, `js/audio.js`. New checks:
`tools/persistent-speed-scenarios.mjs`, `tools/persistent-speed-check.mjs`,
`tools/persistent-speed-review.mjs`. Existing `tools/immersive-audio-review.mjs`
probes now set sustained presentation velocity for high/low speed. Documentation: this file, `README.md` and a
historical banner in `docs/speed-aware-driving.md`. All other pre-existing work
is preserved.
