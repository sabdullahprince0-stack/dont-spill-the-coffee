# Route 04 arrival cinematic

Implemented on `feat/final-polish`; awaiting manual approval. No commit,
publication or changes to the stable presentation ZIP were made.

## Sequence

The commercial road continues through the existing 55-second gameplay window.
The campus painting is now a separate shot after the route finishes. This
removes the visible join between independently painted buildings, wires and sky.
The original paintings, their dimensions, and their files remain unchanged.

At the original terminal physics step, `endings.finish()` computes the delivery,
best result, unlock state and campaign score using its existing formulas and
persists the result. The cinematic then enters a non-playing `arrival` state.
The fixed-step integrator and counterbalance updates return without advancing
physical state. Inputs cannot restart, pause, skip or rescore the sequence.
The result description and buttons are retained in a callback from that finish.

| Presentation phase | Duration | Behavior |
| --- | ---: | --- |
| Settle | 0.90 s | Clean cabin shot; private road velocity eases to rest and camera offsets decay |
| Dip | 0.30 s | Fade through warm darkness, separating the two paintings |
| Reveal | 0.45 s | Original campus painting fades in across the viewport |
| Hold | 3.50 s | Full-opacity campus, Hogfish DEMO “Destination Reached” title, subtle 1.5% approach |
| Results transition | 0.25 s | Title fades; the existing results panel then uses the shared UI entrance |

The physical speed and distance remain frozen at their final values. Settling
uses private presentation offsets, with no extra acceleration, coffee loss,
droplet integration, route time, randomness or score changes. Frozen splash
particles are omitted from the clean shot. HUD, road/turn warnings, counterbalance
ghosts and text, minimap, controls and monitor are cleared from view.

The campus is drawn once as its original image, fitted with uniform scaling
and letterboxing where necessary. It never exceeds the available viewport.
The title occupies the sky, above the complete UNIVERSITY OF MINDANAO / MATINA
CAMPUS sign. The cabin, cup and gameplay indicators do not cover the reveal.
The viewport also follows any native fullscreen mode already chosen by the player.

The painting remains behind the delivery results. The original Retry,
View ending (when available), and Main menu actions remain. View ending uses
the existing campaign average and approved story branch. An empty-cup failure
before the route deadline bypasses the cinematic. A failed delivery at the
deadline retains its existing failure result and campaign eligibility rules.

Minimal, Still and OS reduced motion disable road/camera settling motion and
the campus approach. Opacity transitions and the 3.5-second hold remain.
Blur or a hidden document freezes the cinematic clock. Retry and Main menu
remove the arrival layer, restore input availability, and cancel pending callbacks.
No new preference or progress keys are written.

## Files

- `js/delivery-scenery.js`: continuous Route 04 road, retained original framing
  and phase, campus backdrop selection for the existing ending.
- `js/arrival.js`, `css/arrival.css`, `index.html`: dedicated scene, clock,
  original campus image, atlas-based Hogfish heading and responsive fit.
- `js/endings.js`: defers the Route 04 result display after its original final
  calculations; ignores duplicate finish calls while the cinematic is active.
- `js/render.js`: clean settling view, private motion decay, no HUD or warnings;
  consumes the final physical displacement once.
- `js/main.js`, `js/ui.js`, `js/ui-polish.js`: presentation clock, cleanup and
  transition input guard.
- `tools/arrival-cinematic-review.mjs`: reproducible browser validation and screenshots.

The physics, config, route, persistence, audio and story-data source files are
unchanged. Routes 01–03 retain their previous presentation.

## Validation

Run `node tools/arrival-cinematic-review.mjs` with Node and local Chrome.
Neither is required to play. The review uses an isolated temporary browser
profile and the preserved pre-arrival checkpoint, so it does not touch player saves.

The completed report contains **34 checks and 17 screenshots**:

- All existing artwork/audio and protected source/styles match the checkpoint.
  Production scripts pass syntax checks; entry paths exist and remain classic
  local-file-compatible scripts with `main.js` last.
- Six pixel fixtures for Routes 01–03 match the checkpoint in both cup styles.
- Sixteen seeded paired replays (neutral, sustained hold, corrective taps and
  scripted coaching across four routes) match at **83,056 fixed steps**, including
  physical state, droplets/events, completion times and saved results. The full
  Route 04 coaching run reaches the unchanged deadline with about 76.486% coffee.
  These are automated replays, not a human playtest.
- During the arrival, finalized physical values and saves remain identical;
  repeated finish calls/input do not save again. No HUD text, warning or ghost
  is drawn during the settling shot.
- The complete campus/sign fits desktop 1440 × 900, portrait 390 × 844,
  small phone 320 × 640 and landscape 844 × 390. Title bounds stay above the sign.
- Minimal, Still and OS reduced motion have static framing. Blur pauses the clock.
- All S/A/B/C branches open their existing endings; F and early failure retain
  the existing failure flow. The normal requestAnimationFrame loop traverses
  every cinematic phase with no physical drift.
- The complete arrival and results work via `file://` with browser networking
  disabled. No runtime exceptions or unexpected resource failures occurred.
  The approved build's optional missing menu backing and the browser's automatic
  offline favicon probe are listed separately in the report.

Open [the screenshot review](../.local-review/arrival-cinematic/index.html) and
[measured evidence](../.local-review/arrival-cinematic/report.json). It includes
settling, the transition, reveal/hold, results, the corresponding story, mobile
layouts and offline/reduced-motion captures. The screenshots use deterministic
stage times; the report also includes a separate normal-speed animation-loop run.
Human timing/audio approval and physical-phone testing remain manual.

## Preserved builds

The complete previous Phase 1 work is preserved at
`.local-review/checkpoints/before-route04-cinematic/` (220 files). Verify with:

```text
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-route04-cinematic
```

`main` and `stable/presentation-v1.0.0` remain at merged presentation commit
`7d5c5acfac8bc0035dae9524304fa83dfcf0e0d1`. The original archive
`dist/Dont-Spill-The-Coffee-v1.0.0-presentation.zip` remains untouched, SHA-256:

```text
e74922e5d771e1e81fe8e5695b97b99477f7448e40d356acfd42d67f5b791fa9
```

The earlier panorama/seam review tools describe the archived presentation
implementation. The new arrival review covers this candidate's changed visual flow.
