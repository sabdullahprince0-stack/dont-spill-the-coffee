# Route 03 — Highway Madness panorama

Included in the presentation checkpoint on `feat/story-mode`, using the
current four-route campaign and immersive presentation as the baseline. See
[final checks and recovery](story-presentation-checkpoint.md).

## Artwork and mapping

The supplied file was present as `assets/route3.png`, rather than the requested
canonical path. That original remains untouched. `assets/route03-custom.png`
is a byte-identical copy, with SHA-256:

```text
0e6bc90acba3d9183a166cc34f3b8fee978eb3184035b042dd1da987f6fcf74b
```

The PNG is 3120×1200. No recoloring, repainting, regeneration, resampling or
re-encoding of the file was performed. Its nighttime palette, foliage, stone
walls, chevron, roadside shelter and painted streetlight illumination remain.

`js/routes.js` maps campaign Route 03 (zero-based index 2, original asset suffix
05) to this PNG. Its existing `street-5.jpg` becomes `fallbackStreet`; the
existing tint remains for that fallback. Both loading and decode/load failure
use the original Highway image with its original rendering and tint.

The same `panorama` flag used by Routes 01/02 selects the existing renderer:

- Uniform X/Y scale: `294 / 1200 = 0.245` model canvas pixels per source pixel.
- Existing panorama top position: 40 model canvas pixels.
- In-memory edge overlap: `round(1200 × .16) = 192` source pixels, 6.15% of
  the source width; 47.04 model canvas pixels.
- Repeat period: `(3120 − 192) × .245 = 717.36` model canvas pixels.
- No additional route scenery tint or mirroring when the custom PNG is ready.
- The existing narrow lower-asphalt mask and road-layer parallax are retained.
  This artwork's poles, curb, walls and shelter are above that lower mask.

The panorama renderer itself is unchanged. Its blending happens once in memory;
the source artwork stays intact. Existing scenery velocity, distance phase,
turn sway, pothole motion, motion settings and lighting profiles are unchanged.
Cabin/cup lighting still uses the original Highway night profile; it does not
retint the panorama. Highway lane changes and the minimap remain unchanged.

Routes 01, 02 and 04 retain their original mappings and visuals. The four route
names, order, durations, saves, unlocks and scores are unchanged.

## Validation actually run

```powershell
node tools/route03-check.mjs
node tools/release-check.mjs
node tools/route03-review.mjs
```

The Route 03 check protects 63 existing runtime/asset files against the saved
pre-integration local tree and checks the exact authorized `routes.js` diff.
The source upload and canonical copy have identical hashes. Twelve paired full
routes cover every route in Gentle, Minimal and Still: 62,292 identical steps
for vehicle/liquid state, tilt/slosh, particles, events, random calls, scenery
scroll/speed/bump/sway, audio status, progression and completion. The release
suite passed another eight full-route pairs / 41,528 steps and its save,
grade, monitor, event, audio and control regressions.

Chrome checks passed:

- 12 exact whole-game canvas comparisons for Routes 01, 02 and 04, with both
  cup styles and lighting on/off.
- Both pending loading and an actual failed image request reproduce the
  original Route 03 gameplay pixels exactly.
- Setting the route tint to opaque black makes no difference to the custom
  panorama's gameplay pixels, confirming tint bypass.
- Both panorama layers use identical X/Y scales of .245. An independent raw
  source draw, away from the edge blend/lower-road mask, differs on average by
  only .102 of a channel level from 0–255 (maximum 9 at resampled edges).
- Base and lower-road wrap boundaries are continuous on 1440×900, 390×844 and
  844×390 viewports: mean difference below .0023 of a channel level and maximum
  1 across samples just before/after the boundary.
- Native Continue → Chapter 03 → Skip → Route 03 gameplay, with real animation
  frames and networking disabled, works over file:// on desktop and emulated
  mobile portrait/landscape. The custom image is active, the 900×506 canvas is
  uniformly fitted, scenery advances normally and pause freezes time, coffee,
  cup angles and scroll.

The review produced 10 screenshots: genuine running-game captures on three
viewports, chapter previews, both cup-style fixtures and fallback cases.
`gameplay-*.png` captures are native running gameplay, not manually injected
force or rendering fixtures. Zero JavaScript errors and zero unexpected failed
resource requests occurred. One deliberate missing-image request exercises the
fallback and is recorded separately. Mobile evidence is browser emulation;
physical-device/human playtest approval is still pending.

## Review and files

Open `.local-review/route03/index.html` for actual screenshots and measured
browser results. `regression.json`, `browser.json` and the copied
`release-natural-events.json` hold results. Before runtime sources and hashes
are in `.local-review/route03/before/`.

Changed files for this request: `js/routes.js`, the new byte-identical
`assets/route03-custom.png`, the two Route 03 check/review tools, this document
and README. Other runtime files, existing artwork and unrelated local work
remain untouched. The older Route 02-specific review targets a historical
six-route checkpoint; the new check explicitly uses the current four-route
local baseline.
