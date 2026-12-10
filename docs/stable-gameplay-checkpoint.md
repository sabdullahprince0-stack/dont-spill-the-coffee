# Approved side-facing gameplay checkpoint

The user manually approved persistent travel speed, acceleration and braking on
2026-12-08 and requested this stable checkpoint on `feat/side-facing-passenger`.
The checkpoint commit subject is exactly:

```text
feat: finalize side-facing gameplay and persistent driving momentum
```

It preserves permanent Side-facing gameplay, both handless cup styles, Angle
Retention/Space centering, current and predictive guidance, persistent scenery
velocity, speed-aware physical brake eligibility, engine/ambience synchronization,
cabin motion, four routes, artwork, saves and endings. No gameplay code was
changed while creating this checkpoint. Nothing is pushed or merged.

## Final validation

- `node tools/gameplay-checkpoint-check.mjs`: portable checksums for the approved
  runtime/artwork/audio, relative entry paths and exact licensed audio payloads.
- `node tools/persistent-speed-check.mjs`: five continuous driving sequences,
  36 physical brake projections, 24 natural before/after pairs / 124,584 identical
  physical steps, both cups, all motion settings and 20–144 FPS/jitter.
- `node tools/release-check.mjs`: original artwork checksums, grade/pass and ending
  boundaries, save migration/Start/Continue, failed-best preservation, monitor
  refresh and eight natural route pairs / 41,528 identical steps.
- `node tools/persistent-speed-review.mjs`: fresh Chrome offline and mobile
  controls/layout checks, both cup pixel comparisons, uninterrupted rendered
  sequences and audio clips, RGB motion verification and four natural route pairs.
- `node tools/immersive-audio-review.mjs`: actual desktop/touch unlock, stereo
  decoding, pitch response, fades, mute/pause/retry/routes/endings and stable loops.
- JavaScript syntax and `git diff --check`.

The portable checksum/release checks can run from a clean checkout with Node 24
and Git. Historical comparison tools additionally need the local snapshots named
in their sources; these large snapshots are intentionally excluded from Git.
Chrome review tools need Chrome and write captures under ignored `.local-review/`.
Playing still needs only the committed files: open `index.html` in Chrome/Edge.

## Commit scope

Included: approved HTML/CSS/JavaScript, the two licensed offline audio wrappers
with credits/manifest, implementation documentation and reusable regression tools.
`stable-gameplay-manifest.json` identifies the exact approved game using SHA-256;
text line endings are normalized to LF so it also verifies on other platforms.

Excluded and preserved locally: `.local-review/` snapshots, videos, screenshots,
graphs, JSON traces and browser evidence; `experiments/` candidate patches,
profiles and measurements; experimental balance candidate tools, the old 3D cup
candidate builder/contact study, and the unrelated Blender minimap exporter.
Their files are not deleted or silently incorporated into the approved game.

The complete pre-commit working tree is also preserved at
`.local-review/checkpoints/approved-gameplay-before-commit/` (126 files), with
SHA-256 checksums, the previous Git HEAD, working-tree patch and recovery notes.

## Recovery without overwriting newer work

Find the checkpoint commit in this repository:

```powershell
git log --all --fixed-strings --grep="feat: finalize side-facing gameplay and persistent driving momentum" --format="%H %s"
```

Use the full hash printed by that command as `CHECKPOINT_HASH` below. The exact
hash is also recorded after committing in the local
`.local-review/checkpoints/approved-side-facing-gameplay/COMMIT.txt` and supplied
in the checkpoint completion message. This document cannot embed its own commit
hash without changing that hash.

To inspect/play safely in a separate directory:

```powershell
git worktree add --detach ../Dont-Spill-The-Coffee-approved CHECKPOINT_HASH
```

Open that directory's `index.html`, or run the portable checksum/release checks
there. To continue development from that stable point instead:

```powershell
git switch -c recovery/approved-side-facing CHECKPOINT_HASH
```

Use that switch only with a clean working tree; preserve newer changes first.
These instructions do not reset, delete or overwrite current work. Browser
localStorage is separate from Git and is not included or erased by this checkpoint.
