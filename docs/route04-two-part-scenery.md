# Route 04 — commercial road and campus arrival

This documents the preserved v1.0.0 presentation implementation. The current
`feat/final-polish` arrival candidate supersedes its in-game panorama splice;
see [Route 04 cinematic arrival](route04-arrival-cinematic.md).

Implemented directly in the root game on `feat/story-mode`, manually approved
and included in the frozen `v1.0.0` presentation release. The previous story
checkpoint remains available at `b290ba491a2fd989297b8dc31abb22f8a86ed0a9`.

## Install the paintings

Place the files here, beside the existing route artwork:

```text
Dont-Spill-The-Coffee/assets/route04-loop.png
Dont-Spill-The-Coffee/assets/route04-arrival.png
```

The finished files retain their original dimensions: **2172 × 1024** for the
commercial loop and **1827 × 1024** for the campus arrival. Neither source is
resized, recolored or rewritten. Both use the same uniform **0.5 display scale**,
preserving their aspect ratios and matching road/building scale. Surplus sky
is cropped by the viewport; the street bottom remains at canvas Y=334.

This display framing applies from the beginning of Route 04. There is no zoom
or scale change when the campus enters. The other routes keep their existing
framing. Reload the page after replacing an image; no replacement is needed
for the finished paintings currently in `assets/`.

The pair is selected at the start of an attempt only when both images have
finished loading, have 1024-pixel height, and have enough width for their edge
blends. Missing, broken, unfinished or incompatible pairs retain the original
`street-6.jpg`, including its existing tint. Late loading waits for the next
attempt rather than replacing a moving street. Other routes are unaffected.

## Journey timing and motion

- **0–43 seconds:** the commercial painting loops with the existing persistent
  rendered speed and unchanged accumulated texture phase.
- **43–55 seconds:** a single campus painting enters from the left and moves
  right as part of one opaque road strip. Commercial buildings, both joins and
  the campus use the same displacement and speed. The cubic path reads journey
  time, matches the incoming rendered speed and eases to the terminal gate.
- **At completion:** campus position and the adjoining commercial backdrop
  hold still. The campus is never tiled, wrapped, mirrored or repeated.

The gate reaches its approved final position at **54.75 s** and holds for the
last quarter-second before the unchanged 55-second result flow. No score,
duration, event or ending is brought forward.

At 43 s the road texture phase is captured without a positional reset. The
commercial road and campus then follow the same timed approach, so braking
cannot hide the destination at 55 seconds and there is no relative motion at
the joins. The authoritative vehicle, persistent speed state, audio speed input
and lighting distance remain unchanged. Pauses freeze journey time and the
arrival; fullscreen/resize retains the existing pause behavior. Early failure
does not force a completed arrival or change any score/outcome.

All motion settings use an opaque spatial arrival. Minimal retains reduced
camera/bump motion and its gentler entry speed. Still keeps shake and sway off;
its one arrival-only scroll replaces the former dissolve. The fixed deadline
and terminal framing are shared. Cup physics, controls, lighting and assistance
remain unchanged. No opacity animation is used between the two paintings.

## Gate framing and joins

The actual entrance sign spans approximately source X=522–1136 and Y=566–640.
Its measured center is source X=829, approximately centered in the 1827-wide
painting. `gateX` in `js/routes.js` is **829 / 1827**, rather than an assumed
half-width. Its terminal center is canvas **X=735**. The full sign occupies
approximately **X=581.5–888.5, Y=105–142**, high in the open right window.

This clears the cup's tilt range and window pillars while making both lines of
lettering larger and readable. Only scenery position/scale changes; cup pose,
controls, cabin and gameplay remain untouched. If a future painting changes the
composition, its horizontal source fraction is:

```text
gate center in source pixels / full PNG width
```

This changes only framing, not gameplay or the PNG. The commercial road remains
visible beside the campus where the finite arrival painting does not fill the
whole viewport. The sign remains below the roof and coffee HUD, with no
nonuniform stretching or source editing.

The existing commercial loop blends a narrow 164-source-pixel end/head overlap
in memory. For left-to-right travel, the arrival's **right edge enters first**.
Campus joins use solid cuts within 128-source-pixel edge margins. Each cut
follows low-contrast painted details using a small precomputed color atlas.
The road strip is assembled once with one campus image, then drawn at full
opacity. The cuts stay fixed relative to the buildings; road elevation and the
uniform display scale match across them. There is no independently moving
background behind the campus, recoloring or permanent painting edit.

`assets/route04-seams.js` and `js/road-seams.js` provide this edge selection on
both HTTP and offline file://. They avoid reading pixels from a local-file
canvas, which browsers can block. If either finished painting changes later,
rebuild its compact color atlas with `node tools/build-route04-seams.mjs`.
This command reads the originals and writes only the derived JavaScript data.
The existing Route 04 lighting still shades the cabin and both cups.

The supplied paintings have matching road elevation near source Y=920 and
similar sky/ground lighting. Their architecture and power lines at the edges
are not exact physical continuations, so the overlap softens that join. The
finished-art approach has been checked frame by frame at slow, cruising and
fast rendered speeds; review playback is provided for manual visual approval.

Chapter 04 uses the commercial painting when the pair is ready, avoiding an
early reveal of the gate. The existing View ending action retains the campus
painting as its backdrop. No ending text, grade, route result or menu action
is changed, and no automatic cutscene/score flow is introduced.

## Checks and review

```text
node tools/route04-scenery-check.mjs
node tools/route04-scenery-review.mjs
node tools/release-check.mjs
```

The Route 04 model check compares all four routes in all three motion modes
against the published story checkpoint: twelve paired routes / 62,292 identical
steps. It checks physical state, events/random calls, cup/liquid state, saves,
completion, persistent scenery state and audio status. It also checks partial
and invalid pairs, per-attempt readiness, monotonic approach, terminal framing,
pause, Still mode and a single finite campus draw. Protected runtime/assets
are hash-checked, and the only story-player change is the background selector.

The browser review uses actual Chrome on HTTP and offline file://. It first
forces an unavailable arrival to compare the original fallback pixels, then
uses a generated test plate stored only at
`.local-review/route04/fixtures/route04-arrival.png`. An isolated page URL
override loads that fixture; no production painting is replaced. When a real
arrival exists it is also captured, including desktop, mobile portrait and
landscape views. Review artifacts and measurements stay in the ignored
`.local-review/route04/` directory. Mobile coverage is browser emulation.

Final browser coverage passed 16 exact original/fallback scene comparisons,
continuous pixels at 43 s and 55 s, both supplied paintings, the temporary
fixture, all motion settings, loading/error fallback and pause/resume. A full
successful browser simulation reached 55.0083 s with the gate held in place
and the same campus backdrop in the existing ending. There were zero JavaScript
errors and zero unexpected failed resource requests; two deliberate missing
image requests exercised fallback. The release suite also passed eight paired
routes / 41,528 identical steps, save/grade boundaries, endings and monitor checks.

The finished-art framing checks render 97 cup poses per style (194 total),
including the 1.05-radian limit. They test the lettering against actual cup
alpha masks with bump offsets and conservative camera/sway extremes: 2,328
clearance comparisons, with zero lettering overlap from the cup or pillars.
Another 543 approach frames at 16.8, 120 and 240 canvas pixels/s have no exposed
gaps, bounded rightward movement and a held terminal gate. A 15 FPS approach
sequence and tilted-cup captures are generated outside production assets.

The later continuous-road revision removes all campus opacity masks and
dissolves. Its checks also verify zero relative drift between road parts,
full opacity, the 43 s phase handoff, fixed gate framing and one campus only.
The original paintings remain byte-identical. The user manually passed all
four routes and the final story ending before this scenery-only revision;
new previews are provided for approval before any commit or push.

Open `.local-review/route04/index.html` after the review runs for screenshots
and detailed measurements. The complete pre-change root is preserved at
`.local-review/checkpoints/before-route04-two-part-scenery/` (187 files).
Verify it with `node tools/checkpoint.mjs --verify <checkpoint-directory>`.
No earlier checkpoint, source painting or unrelated experiment is overwritten.
The later 192-file checkpoint `before-route04-final-framing` also preserves
both finished originals and the previous framing. No commits or pushes were
made during this work.
The manually playtested version immediately before the continuous-road change
is preserved in `before-route04-continuous-road` (193 files). Open its
`files/index.html` to compare independently without resetting the working tree.

Latest continuous-road gameplay previews are at
`.local-review/route04-spatial/index.html`: a scrubbable 15 FPS physics replay
of the final 12 seconds, a separate road-motion fixture, completed-result and
ending captures, and a link to the previous playtested version. Corrective
inputs in the replay are scripted; this is automated verification rather than
a new human playtest. The source paintings and approved final sign rectangle
are hash/geometry protected. Current full-route and release regressions passed;
browser errors and unexpected resource failures were zero. No commit or push
has been made for this revision.
