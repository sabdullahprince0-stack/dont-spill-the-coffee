# Minimap assets — functional HUD playtest

The current root build derives road-turn timing from this approved geometry;
Highway adds coherent within-road lane changes. See `docs/map-driven-turning.md`
for the current runtime and validation. The preparation history below remains
useful for re-exporting the unchanged artwork.

Prepared from the existing Blender city for **Don't Spill the Coffee!** on
`feat/functional-minimap`, based on approved gameplay checkpoint
`70507613a4232c7f66e82d97d5caa8c5e732dc6a`. The artwork and individual layouts
have visual approval. The current HUD/turning build is published for group
playtesting. The game loads the map image and generated classic-script
route data; it does not fetch JSON at runtime.

## Files

- `map-overhead.png`: clean, unmarked 1200 × 1600 orthographic master showing the
  complete existing road network and surrounding buildings. Export-only ochre,
  umber and olive materials, restrained surface texture and soft shadows match
  the game's muted palette. Original geometry and approved artwork are unchanged.
- `source.json`: original source checksum, exact projection and evaluated mesh
  geometry. Includes both road-bearing objects (`Roads` and `Plane`), all 74
  building meshes, and non-road faces used for obstacle checks.
- `route-layouts.json`: four independent proposed paths, separate from Blender;
  named starts/destinations, normalized UV points, cumulative path fractions,
  campaign indices and original route IDs 01, 02, 05 and 06. All endpoint labels
  are proposals, not surveyed place names. The shared turn program now uses
  these headings and progress fractions to schedule mapped road bends.

The complete highlighted map, four individual route previews, offline HTML
gallery, browser captures and validation reports are under ignored
`.local-review/minimap-preparation/`. Open its `index.html` directly in Chrome or
Edge. Circle markers identify starts; diamonds identify destinations. On the
overview, `D1 / S4` marks their shared southern connector. The four individual
previews use closer crops; their stored coordinates still refer to the full map.

## Projection and authoritative progress

UV coordinates use the top-left origin: `u` increases right, `v` increases down.
Image right is model +X and image up is model +Y. `source.json` records the exact
world bounds used by the orthographic export. They describe model geometry;
**they are not calibrated gameplay metres**.

The HUD reads the game's existing authoritative progress:

```js
const progress = Math.max(0, Math.min(1,
    CoffeeGame.state.t / CoffeeGame.routes.levels[CoffeeGame.state.level][1]));
```

Find the interval containing `progress` in a route's `cumulativeProgress`, then
interpolate its adjacent UV points. Fractions use image-space arc length with
the map's portrait aspect ratio. This reaches the destination with the existing
timed route finish, freezes during pause and early failure, and resets on retry.
Do not drive the marker from scenery scroll, presentation velocity, physical
distance, a separate wall clock, or motion preference. Reference durations in
the draft data support the standalone sliders; the game remains authoritative.

The preparation gallery sliders demonstrate this mapping at the current
32/38/48/55-second route durations. The actual root game now has a compact
desktop inset and a separate strip below the mobile controls. Solid cream marks
completed travel; dashed tan marks remaining travel. A jeepney silhouette marks
position, and a hollow diamond marks the destination. The long highway uses a
tighter, fixed-orientation scrolling crop; an edge diamond/chevron indicates
its destination when it lies outside the current view. No path was shortened.

All three consecutive campaign endpoint pairs are disconnected. These were
reported before integration and remain unchanged. Only Neighborhood's
destination and Final Delivery's start share the same connector. The HUD resets
to each route's own start with the existing route reset. See
`docs/functional-minimap.md` for the exact coordinates and validation results.

## Reproduce without saving the original Blender file

The source remains at `.local-review/dontspillmap.blend`. Its SHA-256 is:

```text
de8e580266d39a5f009740c65ca2b90bb29726404c56fc3f3000d86702a67baa
```

From the repository root in PowerShell:

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' --background --factory-startup --disable-autoexec '.local-review/dontspillmap.blend' --python-exit-code 1 --python tools/prepare-minimap.py
node tools/build-minimap-previews.mjs
node tools/minimap-preview-check.mjs
node tools/map-turn-check.mjs
node tools/map-turn-review.mjs
node tools/release-check.mjs
```

The exporter operates in a separate background Blender process. It never calls
Blender's save operators and asserts the original source checksum after export.
The earlier untracked `tools/export-minimap.py` is preserved without edits.

Validation checks exact segment coverage by the union of exported road
triangles, analytic clearance from projected building/obstacle triangles, and
sampled road containment of a 0.62-model-unit stroke corridor. Corridor samples
are spaced at most 0.05 model units apart with 16 radial offsets. This margin
also covers the preparation path stroke at the master image scale. The HUD uses
fixed screen-pixel stroke widths to retain readability. No gameplay metre
conversion is involved. The city path is offset slightly where an existing
building protrudes into its narrow street; no geometry was moved or removed.

Preparation checks cover all five offline previews and aspect-aware progress
interpolation. Root-game checks cover all four routes, both cups, both lighting
settings, mobile layout, software rendering, fallback and normal play. Physics
replays compare against the approved Git checkpoint. Historical image/layout
comparisons also use ignored local snapshots; those are not needed to play.

HUD markup/styles, a separate render call and the settings menu connect the map
to the game. The shared turn program also connects route geometry to maneuver
scheduling and phase-aware guidance. Approved liquid equations, controls,
audio, lighting, progression and persistent speed behavior are preserved.
See `docs/presentation-checkpoint.md` for published checkpoints and recovery.
The original Blender file is local authoring material and is not required or
included in the playable GitHub export.
