# Thursday presentation checkpoint

Use **`feat/functional-minimap`**, not `main`, for the complete current game.
This publication is authorized by the project owner. It includes the current
map-driven turning implementation for group playtesting; no new human approval
of turning difficulty or physical-phone test is claimed.

## Get and run the game

[Download the presentation branch ZIP](https://github.com/sabdullahprince0-stack/dont-spill-the-coffee/archive/refs/heads/feat/functional-minimap.zip),
extract **all** files, and open `index.html` in Chrome or Edge. Keep `assets/`,
`css/` and `js/` beside it. No installation, network, Node, build or server is
required. A local server such as VS Code Live Server also works.

```bash
git clone --branch feat/functional-minimap --single-branch https://github.com/sabdullahprince0-stack/dont-spill-the-coffee.git
cd dont-spill-the-coffee
```

Click Start/Continue to enable browser audio. Use WASD/arrows or the on-screen
controls; release to retain the cup angle, Space to center, P to pause, R to
retry and I for the monitor. Settings include both cup styles, assistance,
motion, sound, environmental lighting and minimap toggles. Existing local saves
are preserved. Each fresh route starts with a full cup.

## Included work and checkpoints

The latest branch contains all earlier approved gameplay, artwork, cabin repair,
lighting and audio, plus the functional map and shared map-driven turning.
Highway retains lateral challenge through paired lane changes. Four timed routes,
liquid equations, longitudinal scheduling, persistent presentation speed,
speed-aware braking, Angle Retention, controls and progression are preserved.

| Branch | Preserved checkpoint |
| --- | --- |
| `feat/side-facing-passenger` | `31070dea4ad4ce004589e6deeecac790789ed5ae` |
| `feat/dynamic-environmental-lighting` | `70507613a4232c7f66e82d97d5caa8c5e732dc6a` |
| `feat/functional-minimap` | Commit subject `feat: finalize functional minimap and map-driven turning` |

The two historical branch tips are retained exactly. No merge into `main` or
force-push is part of this release. To record the presentation commit locally:

```bash
git rev-parse HEAD
git log -1 --format=fuller
```

Runtime changes from the lighting checkpoint: `index.html`, `css/styles.css`,
`js/main.js`, `js/physics.js`, `js/counterbalance.js`, `js/render.js`, `js/ui.js`;
new `js/minimap-data.js`, `js/minimap.js`, `js/turn-programs.js` and
`assets/minimap/map-overhead.png`. Map source metadata, normalized paths,
authoring tools, current regression tools and feature documentation are included.
Existing painted assets and audio payloads are unchanged. Review videos,
screenshots, traces, local snapshots, original Blender working files and unrelated
balance/cup experiments are excluded. The Blender original remains unchanged.

## Reproduce validation

The portable check works in a ZIP with Node:

```bash
node tools/gameplay-checkpoint-check.mjs docs/presentation-manifest.json
```

For comparative developer checks, use a full Git clone (no shallow history),
run from its root, with current Node:

```bash
node tools/map-turn-check.mjs
node tools/map-turn-study.mjs
node tools/release-check.mjs
node tools/map-turn-review.mjs
node tools/map-turn-report.mjs
node tools/render-smoke-check.mjs
```

Browser tools currently expect Windows Chrome in its default Program Files
location. They write only ignored local evidence or OS temporary output.
The original local 151-file snapshot is preferred when available. Fresh Git
clones fall back to the approved lighting commit for pre-turn physics/scene
comparisons, without downloading review snapshots.

Coverage includes exact legacy vehicle/liquid replay, deterministic same-build
replays, all four route completions, both cups, guidance forecasts, map On/Off,
motion modes, save migration, grading, endings, audio isolation, missing-art and
software rendering fallbacks, file:// and HTTP launch, and desktop/mobile layouts.
Six-seed difficulty comparisons include 96 paired coffee trials. At 250 ms
reaction delay, mean coffee is 96.42%, 84.51%, 52.30% and 33.32%; pass counts match
the previous baseline. See [measurements and caveats](map-driven-turning.md).

Final release run (2026-12-08): 62,292 deterministic paired steps, 306 forecast
checks, 17,769 map/force direction checks and 5,694 lane kinematics checks passed.
The release suite passed 41,528 natural paired steps, saves and all four ending
flows. Chrome passed 16 identical scene fixtures, 32 gameplay/layout captures,
both software cup fallbacks, file:// play and audio initialization with two
decoded stereo loops, with zero JavaScript errors. The staged-only export loaded
all resources over file:// and HTTP and passed the same deterministic suite using
the Git-history fallback. Asset preparation reproduced 324,819 unblocked,
on-road corridor samples and byte-identical runtime map data.

Instrumented frame workloads had desktop median/p95 6.8/16.4 ms and mobile
emulation 6.3/16.6 ms. The mobile maximum was 47.8 ms during concurrent release
checks; this is a measured transient, not a guarantee of smoothness on every
phone. No gameplay files were changed during release preparation.

## Remaining limitations

- Mobile checks use Chrome viewport/touch emulation; test the actual presentation
  devices. Headless frame timings are not a universal FPS guarantee.
- The approved four route layouts have disconnected consecutive endpoints;
  each remains its own timed delivery. They were not silently joined.
- Road-map heading is schematic; physical forces retain calibrated radii rather
  than converting Blender distance into gameplay metres.
- Original short-notice longitudinal events can revise combined preparation
  warnings late. The Final Delivery remains difficult under delayed correction.
- New maneuver difficulty still benefits from human playtesting. Raw review
  evidence is deliberately local; regenerate it with the commands above.

## Safe recovery

Preserve any newer work first. To inspect an approved version independently,
create a separate directory/worktree; do not reset the active working tree:

```bash
git worktree add --detach ../coffee-side-approved 31070dea4ad4ce004589e6deeecac790789ed5ae
git worktree add --detach ../coffee-lighting-approved 70507613a4232c7f66e82d97d5caa8c5e732dc6a
git worktree add --detach ../coffee-presentation-copy feat/functional-minimap
```

For an exact presentation recovery after later changes, replace the last branch
name with the published commit hash recorded at release. Alternatively download
that commit's GitHub ZIP into a new folder.

Local immutable backups remain at `.local-review/checkpoints/before-map-driven-turns/`
(151 files), `map-driven-turns-review-ready/` (158 files), and
`before-presentation-publish/`. Verify one using
`node tools/checkpoint.mjs --verify <checkpoint-directory>`; its `files/index.html`
plays independently. These backups are not required to run the published game.
