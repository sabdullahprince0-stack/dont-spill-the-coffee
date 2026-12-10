# Story presentation checkpoint

Branch: `feat/story-mode`. The user granted manual approval for the current
story, fullscreen and cup responsiveness improvements on 2026-12-09.
Commit subject: `feat: finalize story mode, fullscreen and responsive cup controls`.

Download the [latest complete playable ZIP](https://github.com/sabdullahprince0-stack/dont-spill-the-coffee/archive/refs/heads/feat/story-mode.zip),
extract the entire folder, then open `index.html` in Chrome or Edge. VS Code
Live Server also works. No installation, build, internet or server is required
to play. Keep `assets/`, `css/` and `js/` beside the HTML.

## Included scope

- Phone opening, narration, title card, four chapter introductions and story
  wrappers around the approved grade-dependent endings. Reading/skipping never
  advances driving time or changes saved scores. Passenger dialogue defaults off.
- Automatic immersive layout, explicit browser fullscreen, pause/settings menu,
  keyboard focus management, responsive touch controls and safe-area handling.
  Escape/fullscreen changes/resize/blur pause driving; Resume or P continues.
- Approved 76.8 degrees/s angle-retention controls and faster gradual centering,
  shared by keyboard, pointers and forecasts. The combined limit stays 1.05 rad.
- Supplied Route 03 panorama and byte-identical source upload, retaining the
  original Highway art as the loading/error fallback.
- Earlier approved cups, minimap, map-driven turns/Highway lane changes,
  environmental lighting, side-facing view, travel momentum, audio and saves.

Finalization changes only documentation and development checks beyond this
already-approved working tree. It adds no gameplay, balance or artwork changes.
Experiments, caches, review captures and local checkpoints are excluded from Git.

## Verification

```text
node tools/gameplay-checkpoint-check.mjs docs/story-presentation-manifest.json
node tools/release-check.mjs
node tools/story-check.mjs
node tools/fullscreen-check.mjs
node tools/control-responsiveness-check.mjs
node tools/map-turn-check.mjs
node tools/route03-check.mjs
node tools/story-review.mjs
node tools/fullscreen-review.mjs
node tools/control-responsiveness-review.mjs
node tools/story-motion-review.mjs
node tools/route03-review.mjs
```

The integrity check runs in a fresh extracted ZIP with Node alone. It verifies
all 66 runtime/art/data hashes, local entry links and the two licensed Ogg payloads.
Replay comparisons need Git history; specialized Route 03/fullscreen/controls
browser comparisons also use preserved local before-change snapshots. Browser
tools use the Chrome path specified in their source and isolated browser saves.
For a fresh extracted build without those snapshots, run:

```text
node tools/control-responsiveness-review.mjs --build <extracted-folder>
```

The final release, story and fullscreen replay suites each cover eight route
pairs / 41,528 simulation steps. Coverage includes saves/migrations, Start and
Continue, failed best preservation, grades/endings, monitor cadence, optional
dialogue, event randomness, pause freezing and resume without catch-up time.
The controls suite checks first-step response/reversal, normalized diagonals,
release retention, keyboard/pointer parity, centering/interruption, radial bounds,
18 forecast/live comparisons and 24 frame-rate/main-loop comparisons.
The map-turn and panorama suites each cover another twelve route/motion pairs /
62,292 steps. Map checks include 297 forecast comparisons and 4,908 lane checks.

`tools/presentation-baseline.mjs` pins the previous minimap commit and asserts
the exact authorized control/panorama source transformations. Comparisons apply
those separately approved changes to the old model before isolating story or
layout effects. The previous manifest is retained without rewriting its hashes.
All other original runtime/artwork files remain checked against that baseline.

Browser evidence is generated under ignored `.local-review/` folders. Final
browser coverage includes offline/HTTP launch, all route/cup/lighting fixtures,
story reading/skipping and endings, software rendering, keyboard and mobile
multitouch, pause/settings, ten viewport sizes and native fullscreen entry/exit.
Clean exports are separately checked and played from their extracted files.
Continuous native-animation story checks also pass: settled headings retain
identical pixels without canvas clearing/resizing, and only one gameplay loop
runs per animation frame. The prepared export contains 171 intended files.

## Practical limits

Mobile checks use Chrome touch/viewport emulation. They do not constitute a new
physical-device or human playtest. Native fullscreen support remains browser/OS
dependent; immersive layout remains usable if the API is unavailable/rejected.
Some late predictive warning targets remain unreachable under the measured
reaction assumptions; see [control measurements](control-responsiveness.md).
No warning timing, physics coefficient, route force or score threshold was changed
during finalization. Character illustrations, cooling and work/momentum remain
future work. Existing typography/branding review notes remain in the README.

## Recovery and previous checkpoints

Use an independent directory; preserve newer work before restoring anything:

```text
git worktree add --detach ../coffee-story-presentation feat/story-mode
git worktree add --detach ../coffee-minimap-approved 002764b93990f001ef074cb54be20d40be8232c1
git worktree add --detach ../coffee-lighting-approved 70507613a4232c7f66e82d97d5caa8c5e732dc6a
git worktree add --detach ../coffee-side-approved 31070dea4ad4ce004589e6deeecac790789ed5ae
```

For an immutable recovery, replace the story branch with the published commit
hash or download that commit's ZIP. Earlier branches, manifests and commits
remain preserved. `main` is unchanged; no merge or force-push is part of this
checkpoint. Local backups also remain intact, including the verified 183-file
`.local-review/checkpoints/before-story-presentation-finalization-20261209/`.
Verify it with `node tools/checkpoint.mjs --verify <checkpoint-directory>`.
