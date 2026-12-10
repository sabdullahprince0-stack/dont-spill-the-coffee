# Approved environmental lighting and cabin frame checkpoint

Manually approved by the user on 2026-12-08 on
`feat/dynamic-environmental-lighting`, based on gameplay checkpoint
`31070dea4ad4ce004589e6deeecac790789ed5ae`.

The checkpoint commit message is exactly:

```text
feat: finalize dynamic environmental lighting and cabin frame cleanup
```

This preserves all four lighting profiles, distance-driven sunlight/shade and
streetlight passes, both cup styles and coffee highlights, the default-On
lighting setting, Minimal/Still behavior, painted roof backing and mirrored
upper-frame bleed. Previously approved liquid/spill physics, Angle Retention,
guidance, permanent Side perspective, persistent travel speed, brake eligibility,
audio, artwork, routes and progression are preserved.

No runtime or asset changes were introduced while checkpointing. Only approval
documentation and verification support were updated. Historical replay checks
now accept descendant commits of their pinned oracle, and the portable checksum
checker accepts an explicit manifest. No push, merge or publication is included.

## Final checks

```text
node tools/gameplay-checkpoint-check.mjs docs/stable-lighting-manifest.json
node tools/lighting-check.mjs
node tools/cabin-frame-check.mjs
node tools/cabin-frame-review.mjs
node tools/release-check.mjs
node tools/immersive-audio-review.mjs
```

The portable manifest identifies every approved runtime/asset file with SHA-256.
Text is normalized to LF for Windows/Unix checkout compatibility; image and
encoded audio bytes remain exact. The older `stable-gameplay-manifest.json`
remains the record of the earlier gameplay-only checkpoint.

The lighting and frame suites each compare 24 full replay pairs / 124,584
identical physical steps. They cover all routes, both cups and all motion modes,
along with light-field continuity, cup geometry/materials, preserved controls,
RNG, scenery velocity, audio, guidance, camera response, scores and saves. The
release suite adds eight natural route pairs / 41,528 steps, original assets,
save migration, Start/Continue, failures, grades/endings and monitor refresh.

Chrome checks cover 16 route/cup/lighting image pairs, 64 extreme camera poses,
exact cup rendering and window-alpha preservation, mobile layout, offline
rendering, and audio unlock/stereo/fades/mute/pause/retry/routes/endings. Fresh
clean-export checks use only committed files for the portable verifier, release
suite and offline browser rendering, including software fallback. Historical
replay/image comparisons need ignored local snapshots and are intentionally
separate from clean-export verification.

Browser timings and physical-device limitations from the approved feature pass
are retained in [lighting notes](dynamic-environmental-lighting.md). Development
captures are not shipped with the game. Playing still requires only opening
`index.html` in Chrome/Edge, without a server or installed packages.

## Scope and recovery

The commit includes the approved source, implementation notes, reusable lighting
and frame checks, this checkpoint note and `stable-lighting-manifest.json`.
Generated videos, screenshots, galleries, raw traces and snapshots remain under
ignored `.local-review/`. Experimental patches/profiles and candidate tooling,
including the unrelated minimap exporter, are excluded and preserved locally.

The complete approved working tree before checkpoint metadata changes is backed
up at `.local-review/checkpoints/approved-lighting-before-commit/` (136 files).
Verify it with `node tools/checkpoint.mjs --verify <snapshot-folder>`. The earlier
lighting-only and pre-frame snapshots remain intact.

Find the committed checkpoint hash:

```powershell
git log --all --fixed-strings --grep="feat: finalize dynamic environmental lighting and cabin frame cleanup" --format="%H %s"
```

The exact hash and ready-to-copy recovery commands are also recorded after
committing in `.local-review/checkpoints/approved-environmental-lighting/COMMIT.txt`
and supplied in the completion message. A document cannot contain its own commit
hash without changing that hash.

To inspect/play without overwriting current work, substitute the full hash:

```powershell
git worktree add --detach ../Dont-Spill-The-Coffee-lighting-approved CHECKPOINT_HASH
```

Open that worktree's `index.html`. To start development from the checkpoint,
first preserve newer work and use a clean working tree:

```powershell
git switch -c recovery/approved-environmental-lighting CHECKPOINT_HASH
```

These recovery commands do not reset or delete current work. Browser localStorage
is separate from Git and is not captured, migrated or erased by this checkpoint.
