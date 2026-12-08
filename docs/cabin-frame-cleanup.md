# Side-facing cabin roof cleanup — approved

The user manually approved this cleanup and dynamic lighting on 2026-12-08.
See the [stable lighting checkpoint](stable-lighting-checkpoint.md) for the final
commit and recovery workflow. The notes below preserve the implementation and
validation record from the uncommitted review pass.

The user approved dynamic environmental lighting overall, then requested this
focused framing cleanup. Work remains on `feat/dynamic-environmental-lighting`,
with HEAD at `31070dea4ad4ce004589e6deeecac790789ed5ae`. No commit, staging,
push or merge is included. The earlier uncommitted lighting work is preserved.

## Cause and repair

The original roof copy compresses the first 162 logical source rows into a
74-pixel ceiling band. That forward-facing source region includes sloping side
window cutouts. Those cutouts become unintended triangular panorama leaks above
the side-facing windows: 6,605 non-opaque roof pixels on each route.

The completed frame now receives a backing of opaque ceiling paint from the
same image's first 74 logical rows, at its original logical scale. Drawing it
with `destination-over` fills the roof gaps while retaining the original opaque
roof, lamp, beams and decoration. The existing wall/bench reprojection and the
main window openings below row 74 are preserved. There is no new image asset,
flat-color masking bar, global cabin zoom or changed panorama crop.

The existing camera's 1.017 overscan provides about 4.3 vertical pixels, while
combined translation and corner rotation can exceed that. A mirrored strip of
actual roof paint supplies 12 pixels of top bleed. Its two-pixel interior overlap
prevents an antialiased hairline at the join during rotation. Cabin movement,
camera transforms and the permanent Side perspective remain unchanged.

Lit and unlit cabins use the same `sideInterior.drawLayer()` framing helper.
The lit bleed samples the already lit material. Lighting profiles, source fields,
travel synchronization, comfort settings, cup shading and cache behavior are
unchanged; `lighting.js` only changes its two final cabin draw calls.

## Review and validation

Open [the framing comparison gallery](../.local-review/cabin-frame/index.html).
It contains magnified roof details and 16 matching full-frame comparisons:
four routes × Clean/Retro × Environmental Lighting On/Off. The before build is
the approved lighting state captured immediately before this cleanup.

```text
node tools/cabin-frame-check.mjs
node tools/cabin-frame-review.mjs
node tools/release-check.mjs
```

The browser loads each route's actual image, including `interior-2.webp`,
`interior-5.webp` and `interior-6.webp`; it waits for image readiness rather than
comparing fallback images. The repaired 74-pixel roof band has zero non-opaque
pixels on all routes. All 64 combinations of maximum translation/rotation,
route and lighting setting retain fully opaque upper coverage. The original
opening alpha below row 74 is identical, and existing opaque roof/wall/bench
paint remains identical. Readback at translucent antialias edges is allowed at
most one RGB unit of rounding; alpha changes are never accepted. The full lower
scene is checked against that same one-unit raster bound; the completed run
measured zero differences below row 100 in all 16 full-frame comparisons.
Both isolated cup images match exactly in all 16 before/after fixtures.

The same browser run verifies 390px mobile layout and actual offline `file://`
rendering for both cups with lighting On and Off. It records no unexpected
console/resource errors. Mobile coverage is emulation, and the framing's visual
appearance still needs manual approval.

The model check protects every pre-existing file except the two framing files,
and proves lighting code unchanged after reversing just those two draw calls.
It compares 24 natural replay pairs / 124,584 identical physical and lighting
steps across all routes, both cups and all motion settings, including coffee,
spills, particles, RNG, controls, scenery velocity/phase, guidance, audio, cabin
motion, scores and progress. Release checks additionally cover original asset
hashes, save migration, Start/Continue, grade/endings, monitor and eight replay
pairs / 41,528 steps. JavaScript syntax and diff whitespace are checked.

The earlier `lighting-review.mjs` pixel oracle targets the pre-cleanup frame.
Use the new framing review for this tree, or reproduce that historical pixel
oracle against the preserved pre-cleanup lighting snapshot.

## Separate review and recovery

Runtime changes for this cleanup: `js/side-interior.js` and only two paint calls
in `js/lighting.js`. New tools: `tools/cabin-frame-check.mjs`,
`tools/cabin-frame-review.mjs`. Documentation: this file. No source artwork or
other approved runtime file changes as part of this cleanup.

The [cleanup-only patch](../.local-review/cabin-frame/cleanup-only.patch) compares
those two files with the immediately preceding approved lighting snapshot,
independently of the larger uncommitted lighting feature in Git's working diff.
It is saved for review and is not automatically applied.

Pre-cleanup recovery: `.local-review/checkpoints/before-cabin-frame-cleanup/`
contains 133 files, hashes, Git status and the full working-tree patch. Its
`files/index.html` runs the approved lighting with the previous frame. To undo
only this cleanup, first preserve newer work, then copy its `js/side-interior.js`
and `js/lighting.js` back to their corresponding locations. Keep the rest of the
approved lighting feature intact; the Git checkpoint predates lighting.

The finished uncommitted cleanup is preserved separately at
`.local-review/checkpoints/cabin-frame-cleanup-review-ready/`. Verify either
snapshot with `node tools/checkpoint.mjs --verify <snapshot-folder>`. For an
independent runnable copy, copy that snapshot's `files/` into an empty directory
and open `index.html`. Browser preferences/saves remain separate. All captures,
patches and snapshots stay under ignored `.local-review/`.
