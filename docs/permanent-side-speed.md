# Permanent Side-facing, perceived speed and Clean default

**Earlier tuning record.** Permanent Side-facing and both cup styles remain
current. Travel speed and event selection are superseded by the
[faster-travel and speed-aware-driving pass](speed-aware-driving.md).

Implemented in the actual root game on `feat/side-facing-passenger`. No authoritative
vehicle/liquid physics, route parameters, cup meshes, Angle Retention, guidance,
immersion model or artwork files are changed by this pass.

## Why velocity synchronization was not visually sufficient

The previous pass used a strictly linear mapping of vehicle distance to texture
phase: Gentle `v × 4.2 × .58`, Minimal `v × 1.5 × .58`, Still zero. There was no
event-based multiplier, normalization or extra presentation cap, and no second
horizontal velocity smoother. The actual vehicle model smooths longitudinal
acceleration at 120 Hz and clamps speed to **3–23 m/s**. Short driving events can
therefore make modest relative velocity changes, throttle cannot increase speed
past 23, and braking cannot bring ordinary gameplay below 3.

A seeded full-route diagnosis of the previous root exposed overlapping apparent
rates. On Route 1, the mean derived Gentle rate during cruise was 42.77 px/s,
throttle 43.25, and braking **49.19**. These are different natural times: braking
often begins at a higher vehicle speed than an earlier cruise. On that run, 23 of
73 sampled throttle frames were already at the maximum vehicle speed. Route 4
had 87 of 153 throttle samples at the maximum and 35 of 105 brake samples at the
minimum. Minimal reduced every rate by another 64%. Linear synchronization was
correct numerically but supplied no reliable event-specific visual contrast.

The previous diagnosis is saved in `.local-review/permanent-side-speed/diagnosis.json`.
The independent Chrome measurements below inspect the actual painted panorama,
not only a simulated velocity or a proposed visual rate.

## Presentation response

`js/render.js` retains the accumulated positive distance phase and applies a
smooth **presentation-only gain to each new distance increment**:

| Actual active driving condition | Target gain relative to cruise at that velocity |
| --- | ---: |
| Cruising, warning only, pothole or rough road | 1.00 |
| Full Throttle | 2.25 |
| Braking | 0.22 |

The gain follows an exponential response with a **90 ms time constant on event
entry** and **280 ms on recovery**. About 95% of an entry transition completes
within 270 ms; the first 150 ms already produces about 2× cruise under throttle.
Closely chained events transition from the current gain without resetting it.
Future warnings do not trigger a gain. The current velocity still matters: a
faster vehicle moves scenery faster within the same driving condition. There
is no second clamp that suppresses the gain at the physical speed limits.

Only new travel is multiplied. Existing texture displacement never rescales or
reverses. Zero velocity produces zero travel/scrolling under every event. Gentle
and Minimal retain their established base scales; Still freezes the view and
consumes distance without catch-up when motion resumes. Side scenery always
travels left to right. Existing blended loops and road-only 3.5% parallax are
retained with no motion blur or new artwork. The cabin frame has no texture
translation, and its original vibration, suspension bounce and sway remain.

`js/audio.js` shares `max(0, vehicleSpeed) × driveGain` with the perceived scene:
engine pitch targets `29 + 1.25 × perceivedSpeed` Hz, with 100 ms AudioParam
smoothing. Moving ambience and road sound use the same speed. Comfort settings
do not retune the audio. Existing recordings, private audio RNG, event cues,
horns, fade lifecycle and decode fallback remain intact.

The speed gain is deliberately exaggerated. It is **not** a physical acceleration,
measured vehicle speed, or new liquid force. The Physics Monitor continues to
show authoritative vehicle values. Normal gameplay retains the 3 m/s minimum;
zero/negative-speed handling is covered with explicit presentation fixtures.

## Actual rendered comparison

Chrome loads both the preserved pre-change game and current root. Twelve matched
natural phases cover cruise, first throttle and first brake on all four routes,
using seed 123 and identical corrective inputs. The 0.2 s measurement windows
start 450 ms after force onset, while the same real event is active. Velocity,
force envelopes and liquid state match between versions.

The tool records the transform used to actually paint the panorama and unwraps
its texture period. Independently, it fits positive subpixel RGB feature motion
between the painted images, excluding the separate road-parallax band. Pixel
tracking must agree with the transform within 0.3 logical canvas pixels. All
rates below are logical canvas px/s before the existing camera/viewport scale.

| Natural phase | Route 1 before | Route 1 after | Ratio |
| --- | ---: | ---: | ---: |
| Cruise | 19.49 | 19.49 | 1.00× |
| Full Throttle | 22.55 | 50.67 | 2.247× |
| Braking | 52.58 | 11.66 | 0.222× |

Across all four routes, throttle measured **2.2471×** and braking **0.2218–0.2220×**
the previous movement at the same physical state; cruising stayed identical.
The retained physical velocity is approximately 8.96 m/s for Route 1's throttle
sample and 21.92 m/s for its brake sample, demonstrating why velocity alone did
not clearly label the driving event.

Open `.local-review/permanent-side-speed/index.html` for the full table and
matched **Before / After** WebM clips. They use the same natural schedules and
corrective inputs, align texture origins for comparison, and crop the game HUD
from the actual root frames so window motion is judged directly. Captions belong
to the review artifact. Both clips include their own engine/ambience mix; unmute
one at a time. Export sizes/WebM headers and actual Chrome playback are checked.
Both use Clean 3D so the default-style change does not confound the speed comparison.

## Permanent passenger view and preference compatibility

Side-facing is the sole gameplay view: left passenger bench, opposite windows,
vehicle front on the left. The Forward panorama/interior draw path and its
header/Settings toggle are removed. `game.perspective` is a frozen Side basis
without `toggle` or `setMode`; no URL parameter can restore Forward. The approved
mapping remains **A/D for throttle/braking**, **W/S for turning**, with release
holding the angle and Space/Center returning smoothly upright.

The inspected comparison build never persisted a perspective key. Any stale
perspective preference from another build is retired by ignoring it, leaving its
stored bytes intact for recovery. It cannot select Forward. No campaign, motion,
sound or assistance save is rewritten by this compatibility policy, and no new
key is created for a fixed choice. Storage errors cannot prevent Side gameplay.

Clean 3D is the default when no valid cup choice exists. Both handless renderers
remain selectable in the header and Settings and share unchanged gameplay. An
explicit choice persists as `coffee-cup-style-v01 = clean | retro`. Valid Retro
choices are honored across retries, route changes and reloads. Missing/invalid
or blocked storage falls back to Clean; selection still works for the current
session if storage writes fail. Earlier builds' unsaved temporary cup choice
cannot be recovered after reload; they previously reset to Retro themselves.

## Recovery and scope

The complete pre-change root is verified at
`.local-review/checkpoints/before-permanent-side-speed/` (**115 files**). Its
`files/index.html` remains playable, including Forward/Side comparison and the
previous defaults/scenery. Original interiors, archived art and all audio/font
assets remain in place in both the root and checkpoint. Use
`node tools/checkpoint.mjs --verify .local-review/checkpoints/before-permanent-side-speed`
to verify the snapshot. Preserve newer work before copying anything back.

Runtime/markup edits: `js/render.js`, `js/audio.js`, `js/perspective.js`,
`js/cup3d-bridge.js`, `js/ui.js`, `index.html`, `css/styles.css`.
Documentation: `README.md`, historical banners in `docs/side-facing-perspective.md`
and `docs/distance-scenery-playtest.md`, plus this document. New regression tools:
`tools/side-speed-check.mjs` and `tools/side-speed-review.mjs`.

## Regression and manual playtest

Run `node tools/side-speed-check.mjs`, then `node tools/side-speed-review.mjs`.
Also run the existing `node tools/release-check.mjs` and
`node tools/immersive-audio-review.mjs`. Earlier Forward/distance-only/Retro-default
checks are historical feature boundaries; reproduce them against their snapshots.

- The current suite compares **24 full approved-game replay pairs / 124,584
  identical 120 Hz physics steps**, across all four routes, three motion settings
  and two seeds. Liquid, spills/particles, event RNG, route completion, score,
  controls, current/predictive guidance and immersion stay identical during
  cup-style changes.
- Thirty-six velocity/motion/event fixtures cover warning neutrality, 2.25/.22
  plateau gains at both physical limits, smooth entries, continuous distance
  phase, zero speed, Still, pause, read-only drawing and exact shared audio targets.
- The actual main loop matches at 20/30/60/120/144 FPS and jitter, all motion
  settings. Tests cover stale perspective settings, progress preservation, Clean
  defaults, retained Retro, invalid preferences and blocked storage.
- Chrome covers offline file:// startup, removed controls, both cup styles,
  keyboard/Space retention, 390px touch balancing, pause, retained preferences,
  two software-renderer fallbacks, twelve before/after rendered measurements,
  both unchanged cup-layer pixel outputs, comparison exports and playback.
- Explicit loop-boundary pixel checks pass on all four route images, with no
  hard gap and both canvas/CSS filters set to `none`. The seam, uniform-scale
  painting and road-parallax helper source matches the checkpoint exactly.
- Existing release checks pass: grade boundaries, four successful dialogues,
  save migration/Continue/Start, failed-best preservation and monitor refresh;
  eight natural-event pairs add 41,528 identical steps. Existing Chrome audio
  checks pass for desktop/touch unlock, stereo decode, decode fallback, engine
  response, pause/resume/mute/retry/routes/endings, stable loops and attribution.
- The final audit verifies 105 untouched pre-existing files, all original assets,
  the intact 115-file recovery checkpoint and unchanged Git HEAD. Script syntax
  and `git diff --check` pass. Completed browser runs have no console/resource
  errors. No human comfort/listening approval is claimed.

For manual review, open the root game directly. Without reading the HUD, look for
an obvious surge during Full Throttle and a near-crawl during braking. Check the
first 150–300 ms, chained events and the smooth return to cruise. Repeat at high
speed and in Minimal. Confirm Still remains still, pause freezes motion/audio,
the cabin does not scroll, lettering stays crisp and complete loops show no hard
seam. Listen to each comparison clip and then the game on real speakers/headphones.
Check Clean as the first default, choose Retro, reload, and verify that it stays.

Automated measurements do not replace human confirmation of event readability,
comfort and audio balance. No commit, push, merge or publishing is part of this pass.
