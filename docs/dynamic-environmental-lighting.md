# Dynamic environmental lighting — approved

The user manually approved lighting and cabin framing on 2026-12-08. The
[stable lighting checkpoint](stable-lighting-checkpoint.md) records the approved
implementation, final checks and safe recovery. The sections below retain the
feature development measurements; no push or merge is included.

Implemented in the actual root game on `feat/dynamic-environmental-lighting`.
The approved baseline is `31070dea4ad4ce004589e6deeecac790789ed5ae` on
`feat/side-facing-passenger`. HEAD remains at that commit. No commit, push,
merge, publication or source-art modification is part of this feature pass.

## Atmosphere and material response

| Route | Ambient direction | Moving illumination and shade |
| --- | --- | --- |
| The Neighborhood | Warm late-afternoon light, consistent with the existing dusk artwork | Directional warm sunlight, broad tree-canopy lobes and building shade |
| City Traffic | Cool blue-hour ambient light | Intermittent building shade, restrained warm and cool urban reflections |
| Highway Madness | Darker cool night ambience | Broad warm streetlight passes, localized cup and trim highlights |
| The Final Delivery | Blue nighttime campus with warm lamps | Gentle campus-light pools and soft roadside shade |

The cabin keeps its painted texture and existing alpha. The renderer exposes
its cached material layer; lighting uses that layer's transparency as a mask.
Roof, window pillars, trim and benches receive illumination, while window holes
remain clear. Static ambient blends are cached per image. A bounded number of
soft diagonal light/shade bands then blend into those materials. The moving
illumination field is a reusable 225 × 127 texture; the painted cabin and final
alpha mask retain their native 900 × 506 resolution. Only the soft illumination
is scaled, preserving brush detail and clear window edges. The lighting
module also works with a future replacement cabin renderer that returns the
same 900 × 506 material layer with clear window holes. It does not depend on
the original image's RGB values, filename or individual painted window positions.

Both cup styles receive the same environmental description inside their mesh
coloring. Surface normals change the directional response; the coffee retains
its dark body and receives restrained material highlights. Geometry, cup anchor,
liquid plane, amount, meniscus, spill cues, textures and Retro quantization are
preserved. WebGL, forced software rendering and context-loss fallback share
the material-color calculation. Lighting Off restores the approved cup colors.

All effects are composed before the HUD, current/predictive ghosts and warnings.
The exterior image is drawn with its approved colors and movement. Original
artwork and atlas pixels remain intact. This is an art-directed approximation
of environmental illumination using broad material bands and surface normals.

## Travel synchronization and comfort

The lighting field reads **`render.scenery.scroll × .58`**, the accumulated
visible panorama displacement in logical canvas pixels. It never integrates a
second vehicle speed. Each source's X coordinate increases with that displacement,
so forward travel passes light from left to right in the permanent Side view.
Persistent throttle speed makes lights pass faster; retained braking reductions
make them pass more slowly. Physical event names and timers never set light speed.

Positions, source widths, colors and strengths vary with a deterministic spatial
hash and route seed. They do not repeat at panorama seams or consume gameplay
or audio randomness. Broad cosine penumbras keep source/cell transitions smooth.
Neighborhood canopy shade uses overlapping soft lobes rather than sharp leaf
stamps. There is no bloom or screen-wide flashing overlay.

A shared light description is cached in four-pixel travel increments. It is
sampled for rendering and never written back into simulation. Pause freezes the
field naturally; retry begins at the route's initial travel position. Static
route ambient color remains in Still mode, with moving fields disabled. Minimal
uses 32% moving-light contrast and follows its already reduced scenery travel.
The existing prefers-reduced-motion fallback to Still is honored.

Environmental Lighting is **On by default**. The header's Lighting button and
Settings → Environmental Lighting expose the same setting with an accessible
pressed state. `coffee-environmental-lighting-v01` stores `on` / `off`; invalid
or unavailable storage defaults to On, and the control still works if writes
are blocked. Existing save, cup, sound, assistance and motion keys are untouched.

## Review and checks

Open [the local before/after gallery](../.local-review/environmental-lighting/index.html).
It includes matched approved/current images for every route and both cup styles,
mobile screenshots, and uninterrupted cruise → throttle → cruise → brake → cruise
comparisons. Clips run the approved and current game side by side with identical
input and real production physics; the current game's unchanged audio mix is
captured once. Raw browser observations, travel/light positions, decode checks
and comparative timings are in `observations.json` beside the gallery.

```text
node tools/lighting-check.mjs
node tools/release-check.mjs
node tools/lighting-review.mjs
node tools/immersive-audio-review.mjs
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-dynamic-environmental-lighting
```

`lighting-review.mjs --stills` makes the matched images and checks controls;
`--performance` also runs timing/fallback checks without recording all clips.
The complete review regenerates both images and recordings. Chrome/Git/Node 24
are development tools; the shipped game still runs by opening `index.html` offline.
Browser readback/video export uses a temporary localhost server because Chrome
taints `file://` image canvases for readback. Offline play is tested separately.
Isolated browser profiles leave player saves alone.

The model regression compares **24 full replay pairs / 124,584 identical physical
steps** against the approved snapshot, across all routes, motion modes and cup
styles. It verifies the complete physical state, coffee/spills/droplets, RNG,
travel velocity/phase, brake selection, audio, guidance, cabin motion, ending
outcomes and saves. Five continuous driving sequences additionally retain exact
physical/scenery parity. Seventy-two mesh comparisons prove that lighting changes
material colors while all vertex positions, depths, UVs and material IDs remain
unchanged; Off matches every approved mesh value. Preference/error handling,
spatial determinism, left-to-right motion, Minimal/Still and source-boundary
brightness continuity are also checked.

Release checks retain asset hashes, save migrations, Start/Continue, grade and
ending boundaries, failed-best preservation, monitor refresh and eight natural
replay pairs / 41,528 identical steps. The browser separately checks pixel-exact
Off recovery on all routes/styles, clear window alpha, unchanged exterior and
ghost pixels, settings persistence, native keyboard/Space/pause and mobile touch.
Rendering measurements include the production animation loop, both cups and all comfort modes, mobile viewport
emulation with 4× CPU throttling, and software/context-loss fallbacks. Timings
describe this machine and browser configuration; physical-device comfort and
the new visual appearance need manual approval. Readback-inclusive software-GPU
timings are diagnostic costs rather than hardware frame-rate promises. Clips
advance on fixed simulation time; software-GPU capture can take longer wall time.

The completed browser run produced **eight before/after image pairs** and
**eight uninterrupted comparison clips / 1,080 recorded simulation observations**.
All eight VP8/Opus clips were actually decoded and played, including audio.
Lighting Off matches the approved full-frame pixels for all eight route/style
fixtures. The material-mask check found 118,529 clear pixels with zero light
leaks; exterior and ghost images remain identical. No unexpected browser
console/resource errors were recorded.

In this run's readback-inclusive Gentle benchmark, Clean median cost was
178.2 ms Off / 193.6 ms On, and Retro 168.3 / 170.1 ms. With a 390px viewport and
4× CPU throttling, the corresponding medians were 199.7 / 211.1 ms and
182.7 / 193.4 ms (about 5.7–5.9% added cost). The software GPU is slow even on
the approved game; these figures include forced readback and do not represent
phone FPS. Native production-loop samples are recorded separately. Both forced
software rendering and actual WebGL context-loss recovery passed for both cups.

## Files and recovery

New runtime module: `js/lighting.js`. Modified runtime files:
`index.html`, `js/side-interior.js`, `js/render.js`, `js/cup3d.js`,
`js/cup3d-bridge.js`, `js/ui.js`. New development tools:
`tools/lighting-check.mjs`, `tools/lighting-review.mjs`. Documentation:
this file and `README.md`.

`js/physics.js`, `js/cup-controls.js`, `js/driving-events.js`, `js/audio.js`,
`js/ambience.js`, `js/counterbalance.js`, `js/immersion.js`, `js/main.js`,
state/save code, route data, assets and all other pre-existing files are protected
against the **129-file** pre-change snapshot at
`.local-review/checkpoints/before-dynamic-environmental-lighting/`.
Earlier experimental files remain untracked and untouched. Captures and local
snapshots stay under ignored `.local-review/`.

The uncommitted feature is also preserved in
`.local-review/checkpoints/dynamic-environmental-lighting-review-ready/`, with
source copies, checksums, working-tree patch and branch/HEAD metadata. Verify it
with `node tools/checkpoint.mjs --verify .local-review/checkpoints/dynamic-environmental-lighting-review-ready`.
To recover the feature independently, copy that snapshot's `files/` directory
to an empty folder and open `index.html`; preserve newer work before restoring
anything into the active repository. Browser preferences/saves remain separate.

To inspect/play the approved baseline without overwriting this uncommitted work:

```powershell
git worktree add --detach ../Dont-Spill-The-Coffee-lighting-baseline 31070dea4ad4ce004589e6deeecac790789ed5ae
```

Open that worktree's `index.html`, or the local pre-change snapshot's
`files/index.html`. Preserve newer work before restoring individual files.
The lighting branch is intentionally left uncommitted for manual visual review.
