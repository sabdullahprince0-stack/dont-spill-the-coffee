# Functional minimap — manual playtest build

Current feature update: road turns now follow the shared route program, and
Highway has paired lane changes. See [current implementation and checks](map-driven-turning.md).
The baseline comparisons below document the preceding minimap/heading phase;
use the new turn-specific checks for intentionally changed force histories.

Branch: `feat/functional-minimap`.
Approved baseline: `70507613a4232c7f66e82d97d5caa8c5e732dc6a`.
Artwork and individual route layouts are visually approved. Subsequent manual
feedback verified marker movement and rotation; the shared turning update is
now included for group playtesting. GitHub publication is authorized. See
[presentation instructions and recovery](presentation-checkpoint.md).

Open the root `index.html` normally (file://) or through Live Server. Minimap is
enabled by default. Use the header's **Minimap** button or Main menu → Settings
to switch it off/on. Only the new `coffee-minimap-v01` preference is stored;
blocked storage falls back safely to enabled without affecting game saves.

## Endpoint continuity audit

The approved layouts do **not** form one continuous campaign path. The following
consecutive route transitions have different endpoints, and no endpoints or
path coordinates were modified to connect them:

| Transition | Previous destination UV | Next start UV | Connected? |
| --- | --- | --- | --- |
| Neighborhood → City | (0.50605444, 0.65080305) | (0.44572285, 0.33000595) | No |
| City → Highway | (0.59208487, 0.32835150) | (0.34943495, 0.90740765) | No |
| Highway → Final Delivery | (0.34943495, 0.55501062) | (0.50605444, 0.65080305) | No |

Neighborhood's destination matches Final Delivery's start, but these are not
adjacent campaign legs. The game already starts each route as its own timed
delivery with a reset cup and vehicle state. The minimap follows that existing
behavior. Connecting the layouts needs a separate layout decision; it must not
change physics, duration, turn generation, difficulty or route progression.

## HUD behavior

- On desktop, the small inset sits on the lower-left cabin trim above the
  speedometer. The tested cup/ghost angle bounds do not overlap it.
- Screens at most 800 px wide or 650 px high use a separate map strip below the
  existing touch controls, outside the gameplay canvas and warnings.
- The jeepney is a cream vehicle silhouette with wheels and windows. The stop
  is a hollow diamond. A small origin circle remains at the route start.
- Solid cream indicates completed travel; dashed tan indicates remaining
  travel, with explicit done/left percentages. These do not rely on color alone.
- Highway uses a closer crop that pans along the existing route, avoiding the
  previous long strip surrounded by empty space. The distant stop is indicated
  by an edge diamond/chevron until it enters the view. No geometry, route points
  or endpoints change. There is no animated zoom or map rotation.
- Marker position is continuous arc-length interpolation of
  `clamp(sim.t / routeDuration, 0, 1)`, read each render frame from the existing
  120 Hz simulation. There is no separate clock, lag filter, gameplay RNG use,
  scenery-speed input or Blender-to-gameplay-metre conversion.
- Pause/end freeze the position; retry or next route starts at that route's
  origin. Early coffee failure leaves the marker at actual attained progress.
  Gentle, Minimal and Still do not change journey progress.
- HUD lighting is independent of the cabin/cup lighting pass. The vehicle icon
  faces its route-path direction, with smooth shortest-arc turns around corners
  and roundabouts. The current shared maneuver sampler aligns this heading with
  mapped driving turns and Highway lane changes; the map retains its orientation.
- Drawing uses a small 2D canvas at at most 2× device resolution. A failed map
  image leaves the route, marker and progress usable on a plain brown backing.

## Changed files

Runtime additions: `js/minimap-data.js` (generated, normalized path/crop data),
`js/minimap.js` (read-only HUD, markers and preference), and
`assets/minimap/map-overhead.png` (approved muted map).

Runtime edits: `index.html` (setting, HUD hosts and classic script links),
`css/styles.css` (scoped minimap layout), `js/render.js` (one separate HUD draw
call), `js/ui.js` (one menu setting). `README.md` links these notes.

Asset sources/notes: `assets/minimap/source.json`, `route-layouts.json` and
`README.md`. Authoring/review tools: `prepare-minimap.py`,
`build-minimap-previews.mjs` and `minimap-preview-check.mjs`. Historical local
checks `minimap-check.mjs`, `minimap-heading-check.mjs` and `minimap-hud-review.mjs`
are excluded from the presentation commit; they require intermediate snapshots.
Existing experiments and the earlier untracked
`tools/export-minimap.py` are preserved without edits.

The Blender original is unchanged; its SHA-256 remains
`de8e580266d39a5f009740c65ca2b90bb29726404c56fc3f3000d86702a67baa`.

## Validation and review artifacts

The following commands describe the historical pre-turning validation, using
local-only snapshots/tools. For checks shipped with this presentation build,
use [map-driven turning validation](map-driven-turning.md#validation-and-evidence).

```powershell
node tools/build-minimap-previews.mjs
node tools/minimap-check.mjs
node tools/minimap-heading-check.mjs
node tools/release-check.mjs
node tools/minimap-hud-review.mjs
```

Geometry validation checks exact segment coverage by the road triangle union,
analytic building/obstacle clearance and 324,819 corridor sample positions.
All pass. Route points and endpoints match the pre-integration layout snapshot.

The checkpoint regression covers 24 full-route replay pairs (all four routes,
both cups, all three motion settings), 124,584 identical physics steps, and five
continuous driving sequences. Complete physical state, spill/droplets, RNG,
audio state, lighting samples, scenery momentum, assistance, camera motion,
speed-aware decisions, saves and completion remain identical.

The heading-only comparison sweeps 20,764 samples against the immediately prior
playtest renderer. Marker position, viewport, progress, drawing style and all
canvas commands remain identical except the icon's rotation. Synthetic corners
verify cardinal directions, smooth interpolation and ±180° wrapping without a
full spin. Heading is a deterministic function of route progress, so pausing,
retrying, resizing or changing frame rate cannot introduce rotational drift.
Turn blends span up to 0.16 journey seconds either side of each vertex; nearby
roundabout turns overlap smoothly. Microscopic export joins do not steer the
icon. Rendered before/middle/after corner captures cover all four routes on
both desktop and mobile.

The release suite covers original artwork hashes, save migration, Start and
Continue, grading, campaign scores, four dialogues, monitor refresh and eight
natural driving replay pairs (41,528 identical steps).

Browser evidence is under ignored `.local-review/minimap-hud/`: open
`index.html` for all four routes and both cup styles on desktop and mobile.
`browser.json` records results and representative isolated HUD draw timings.
In the final heading-validation run, median submission time was about 0.1 ms,
with 95th percentiles of 1.3 ms on desktop and 0.2 ms on mobile emulation.
Sixteen scene comparisons (four routes × two cups × lighting On/Off) are pixel
identical to the approved scene with matching render-call counts. The browser
review checks normal root-game progression, pause/retry, saved settings,
keyboard/touch input, software cups and missing-art fallback. Pixel comparisons
use localhost to avoid file-origin canvas readback restrictions; normal play
is also checked over file:// without relaxing browser security.

Chrome mobile checks are viewport/touch emulation, not a physical phone test.
Headless browser timings are not a device-wide FPS guarantee. Manual visual
approval and physical-device playtesting remain the final usability checks.

## Recovery

No reset or clean is needed. To inspect
the approved game separately, create a detached worktree without touching it:

```powershell
git worktree add --detach ../Dont-Spill-The-Coffee-lighting-approved 70507613a4232c7f66e82d97d5caa8c5e732dc6a
```

The pre-integration draft assets/builder are also preserved under ignored
`.local-review/minimap-before-hud/`. These local recovery files are excluded
from GitHub. See the presentation document for recovery from published branches.
