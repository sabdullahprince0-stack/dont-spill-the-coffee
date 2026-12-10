# Story mode framework — approved presentation checkpoint

Branch: `feat/story-mode`. Baseline: published presentation checkpoint
`002764b93990f001ef074cb54be20d40be8232c1`. Root-game implementation;
Manual approval for the current story, fullscreen and cup responsiveness work
was granted on 2026-12-09. See [final checkpoint](story-presentation-checkpoint.md).

Open root `index.html` normally, including file://. No packages, build, runtime
JSON fetch or server is required. Choose Start Journey → Begin journey to read
the opening phone conversation, two narration beats, game title and first
chapter. Continue opens the highest
unlocked route's chapter. Completed-campaign Continue retains the existing
View ending / Continue journey choices. Next route and route selection show
their chapter; Retry/R and pause-menu Restart go straight back to driving.

## Reading and skipping

The reusable scene player supports phone conversations, narration, title cards,
chapter introductions and dialogue over existing route scenery. Enter/Space or the gold
button reveals the current line first, then advances. Escape or Skip to driving
skips the whole queued opening/chapter sequence. Ending Skip returns to the
unchanged score summary. Main menu cancels without launching a route.

Text runs at 38 characters/second with no auto-advance. Text: instant is a
separate preference. Minimal, Still and OS reduced-motion settings use immediate
text and remove scene motion. Scenes gently fade between cards; the short exit
transition completes before gameplay starts. A fresh route is drawn at time zero
before the scene disappears, avoiding an old-route frame on exit.

The scene is a modal dialog. The game/menu underneath are inert, focus stays
within its buttons, and gameplay shortcuts cannot restart or tilt while reading.
Full lines are announced once to assistive technology; per-character updates are
hidden from accessibility APIs. Phone history remains readable. All actions have
keyboard and touch targets; small/short screens can scroll the scene. Future
portrait slots stay hidden and have no image source until artwork is supplied.

## Authoring

See [complete story script](story-script.md). Edit the named scene objects in
`js/story-data.js`; `js/story.js` handles presentation and lifecycle. A scene has:

```js
{
    id: 'chapter-1', kind: 'chapter', route: 0,
    label: 'Chapter 01 · The Neighborhood', title: 'A very simple favor',
    caption: 'One coffee. Four chapters. A little courage.',
    lines: [{ speaker: 'Narrator', text: 'Your dialogue here.' }]
    // Optional future artwork: background: 'assets/...',
    // portraitLeft: {src: 'assets/...', alt: 'Character and expression'},
    // portraitRight: {src: 'assets/...', alt: 'Character and expression'},
    // illustration: {src: 'assets/...', alt: 'Description of the ending scene'}
}
```

`CoffeeGame.story.open([scene, anotherScene], callback, 'drive')` holds the
simulation, plays a queue and invokes one completion callback after read/skip.
An explicit `cancel()` closes without invoking it. `enterRoute` validates the
unlock before queuing anything. Loading a route or returning to menu cancels
stale scenes and restores the underlying interface. No external markup is
inserted: dialogue uses textContent.

Chapter portraits can use the optional fields above. Ending prelude/epilogue
objects in `storyData.endings` support the same portrait/illustration fields.
Approved ending titles and quoted dialogue stay in `js/endings.js` and are
passed into the player; the story script does not maintain a second copy.
No character images, image edits, font files or dependencies were added. Missing
narrative images hide gracefully against the charcoal background.

## Manual story review revision

The opening uses the ten supplied Bisaya-English messages verbatim, followed
by “She told me to take care.” and “Unfortunately, she forgot to tell the
jeepney driver.” A separate game-title card precedes Chapter 01. Scene changes
fade out for 160 ms, then fade in for 220 ms; reduced motion skips these fades.
Reading and scene transitions stop on blur. Skip remains available during a fade.

Phone messages, dialogue, buttons and settings use the local native system
sans-serif stack (`system-ui`, Apple system fonts, Segoe UI, sans-serif).
No font is downloaded or bundled, so no additional font license is required.
Major story headings now use the exact raster HUD lettering as described below.
The text scale uses 11–12 px subdued interface labels, 14 px speaker labels
and actions, 15 px messages at 1.5 line height, 19–24 px chapter/ending dialogue
at 1.65 line height, and 23–34 px narration. Small-screen action text is 13 px;
all story controls retain at least 44 px height.

The phone has a contact-initial avatar and active status, subtle brown outgoing
bubbles aligned right, charcoal incoming bubbles aligned left, and joined
consecutive messages. Speaker names remain in accessible history and the live
announcement without repeating visually in every bubble. New messages scroll
into view; the current message stays in view while typing unless the reader
scrolls back through history. Incoming/outgoing direction and spoken/narrated/
internal dialogue each have a clear visual hierarchy.

## Cinematic lettering revision

Opening, chapter, title-card and ending headings reuse the existing
`assets/hud-lettering.png` atlas and embedded glyph metrics in `js/assets.js`.
`js/story-heading.js` calls the original `game.render.text` renderer on a separate
2D canvas, preserving its uppercase glyphs, advances, distressed ink and shadow.
No substitute font, new atlas, regenerated artwork or raw font file is added.
ASCII apostrophes map to the atlas's curly-apostrophe glyph for drawing only;
the original title text remains unchanged.

Headings wrap at word boundaries within their existing layout, scale with the
responsive CSS heading sizes, and render at the display's device-pixel ratio.
The real text stays inside the semantic `h2`; the decorative canvas is hidden
from assistive technology. While the atlas is unavailable, or if a heading
contains unsupported glyphs or 2D canvas is unavailable, the native sans-serif
text remains visible. Resizing and atlas load trigger a redraw. Messages,
narration, dialogue, labels, buttons, colors and scene transitions retain their
approved presentation.

Routes 1–3 now draw `NEXT STOP`; Route 4 alone draws `TO CAMPUS`. The original
HUD renderer, position `(875, CH - 78)`, 18 px size and right alignment remain.
The seconds-left calculation and route durations are unchanged. This label is
the only intended gameplay-canvas difference.

The renderer exposes a text-width helper and an optional destination context;
the existing gameplay calls retain their original context and defaults. The
narrative regression protects the exact source diff, so no other renderer
change can silently pass as an adapter allowance.

## Title-card flicker revision

Continuous testing now runs the actual animation loop, rather than freezing
requestAnimationFrame as the still-preview tool does. The before build showed
two overlapping entrance-opacity animations, a second initial canvas sizing
pass on desktop, and repeated hidden gameplay-canvas drawing. It did not show
an endless ResizeObserver loop or a second gameplay animation loop in the
measured runs; the exact manual-playtest flicker is not claimed as reproduced
on the user's hardware.

The fix removes the duplicate CSS entrance animation and cancels stale Web
Animations when entering/leaving a scene. The heading parent has an explicit
responsive width; its observer ignores height-only changes. Heading keys use
whole device pixels, text, size, alignment and DPR. A bounded 16-entry cache
stores complete glyph rasters, which are copied atomically to the visible
canvas. Repeated same-heading calls leave the canvas intact. Resolution changes
are observed separately, and repeated scene backgrounds keep their existing
image source instead of reloading it. Background, shade and content now use
explicit positive stacking layers.

Inactive menu/game DOM layers are hidden during cutscenes. The menu's left-side
lettering is baked into menu.jpg, so the cutscene shade masks that region while
retaining the original coffee/cafe artwork on the right. The image file and
normal menu are unchanged. The 3D view is not drawn while hidden or while a
story scene owns the screen; gameplay rendering resumes normally before the
cutscene closes. Physics, timing, inputs, saves, audio and map updates are
unchanged. The approved two-line desktop title layout is retained.

Run `node tools/story-motion-review.mjs` for real-frame validation, or add
`--before` to serve the saved before-source files for comparison. Outputs are
in `.local-review/story-flicker/`: open `index.html` for timed frame playback,
`after.json` for summaries, or each run's `timeline.json` for per-frame
dimensions, bitmap hashes, opacity, animations, observer callbacks, canvas
clears/resizes/draws and main-loop counts. The tool uses native animation
frames throughout; it does not manually step the story or replace the loop.

The final pass covered 14 runs, 174 captured screen frames and 1,675 sampled
animation frames: desktop/mobile/retina title cards, every chapter and ending,
the real opening-to-title-to-chapter queue, 30 repeated heading assignments,
and live viewport/DPR changes. All 12 static runs kept one settled layout and
bitmap hash, opacity 1, no hidden bitmap frames, and zero settled canvas clears,
resizes or redraws. Each entrance had one opacity animation; each main frame
had one gameplay-loop callback and zero hidden 3D draws. Cached title revisits
used zero glyph raster draws. Viewport/DPR changes caused one bitmap publish
per actual change. Menu visibility/inert cleanup passed.

Story and release regression each passed eight full-route pairs / 41,528
identical steps. The normal browser suite passed all 16 gameplay pixel fixtures,
42 refreshed still previews, native file:// launch, controls, reduced motion,
accessible fallbacks and audio, with zero errors or missing resources.
Capture cadence varies with the headless browser; this is a timed frame
sequence plus animation-frame instrumentation, not a claimed 60-FPS video or
physical-device playtest.

This revision edits `js/story-heading.js`, `js/story.js`, `js/render.js`,
`css/story.css`, the two existing story checks and this document, and adds
`tools/story-motion-review.mjs`. Before-source copies and checksum evidence
remain in `.local-review/story-flicker/`. All artwork and the remaining existing
runtime files match that before snapshot. This describes the historical local
review; publication status is recorded in [the final checkpoint](story-presentation-checkpoint.md).

## Gameplay, save and audio preservation

The temporary `story` state stops the existing physics/scenery/guidance steps.
The frame loop keeps consuming its fixed-step accumulator while those steps
return early, so reading time creates no catch-up debt. Routes initialize only
when the queue completes: time zero, full coffee and the original single route
seed draw. Story text, transitions and chatter never use gameplay or audio RNG.
The existing audio bus follows its normal non-playing fade; no new music,
notification bleeps or voice-over are introduced.

The typewriter and exit clock also stop on window blur or hidden tabs. A pending
Skip cannot start driving until focus returns. Normal gameplay blur-to-pause
and cleared inputs retain the approved behavior.

| Rule | Preserved behavior |
| --- | --- |
| Duration | 32 / 38 / 48 / 55 seconds of driving |
| Pass | Coffee at least 0.40 |
| Grades | S ≥ .95, A ≥ .80, B ≥ .60, C ≥ .40; otherwise F |
| Campaign | Average of four best successful route records; no ending until every route passes |
| Failure | Existing result/retry flow, best-record preservation, no F romantic ending |
| Save | Existing keys, formats, migrations and unlocks unchanged; Start never erases records |
| Driving | Exact published equations, events, turns, lane changes, map, speed, assistance, controls and scenery |

New isolated preferences: `coffee-story-text-v01` (`typewriter` / `instant`) and
`coffee-passenger-dialogue-v01` (`off` / `on`). Blocked storage is harmless.
No persistent story-completion flags or changes to campaign data are needed.

Optional passenger dialogue is off by default; enable it in menu Settings.
Captions observe actual active throttle/brake/bump/turn/lane events. They appear
below the controls/routes, outside scenery, coffee, minimap, assistance and
warnings. Six-second display, 13-second cooldown and at most three per route
use simulation time; pause hides the caption and stops its clock. They are
non-interactive, make no sound and do not alter any event.

## Validation and previews

Run from the root with Node and the full baseline Git history:

```powershell
node tools/story-check.mjs
node tools/release-check.mjs
node tools/map-turn-check.mjs
node tools/story-review.mjs
```

The browser tool currently expects default Windows Chrome. It writes only
ignored `.local-review/story-mode/` evidence. Open that folder's `index.html`
for the actual opening, every chapter and S/A/B/C ending on desktop and mobile.
`regression.json` and `browser.json` record measured outcomes.

The narrative regression checks 50 untouched approved runtime/assets, the exact
authorized renderer adapter/label/hidden-view diff, old saves,
blocked storage, input isolation, frozen coffee/time/scenery/RNG, read versus
skip, every grade boundary and exact original ending text. Eight paired full
routes (both cups, chatter on/off) cover 41,528 identical simulation steps.
The existing release and map-turn suites remain active; only their presentation
adapter allowances and explicit scene dismissal are updated.

Browser validation compares full gameplay pixels after applying only the
authorized Route 1–3 countdown-label substitution to the baseline, all four
routes/cups/lighting states, native file:// launch, keyboard focus/reveal/skip,
touch, Still/reduced motion, next-route buttons, software fallbacks and stereo
audio. Mobile evidence is browser emulation, not a physical-phone or human
playtest.

Final results on 2026-12-08: narrative regression passed eight paired routes /
41,528 steps and all grade/save/freeze/blur checks. Release regression passed
another 41,528 natural paired steps. Map-turn regression passed 62,292 paired
steps, 306 forecasts, 17,769 direction and 5,694 lane-kinematics checks. Chrome
passed 16 full gameplay pixel comparisons with the label substitution and generated 42 previews
(opening history, both narration beats, title, all chapters and endings on
desktop/mobile, compact/retina headings, all four countdowns, native offline
opening and two software cup views).
Keyboard/touch, focus trapping, blur during Skip, Still motion, next-route flow,
native offline launch and both stereo ambience loops passed. Zero JavaScript
errors and failed resource requests. Five additional viewport sizes, from
320 × 568 to tablet and short landscape, passed typewriter scroll following,
manual history reading, new-message following and accessible 44 px controls.
Minimal, Still and OS reduced motion passed immediate-text checks. Cinematic
headings retain their semantic accessibility names and a visible fallback when
the atlas is unavailable. All chapter/ending/title headings were checked at
320 px, 390 px at 2× pixel density and tablet width, including glyph-edge
clipping. Native file:// checks use heading geometry and a screen capture:
Chrome allows local-atlas drawing but blocks canvas pixel readback in that mode.
The localhost checks read pixels for ink presence and clipping.

## Changed files

- New runtime: `js/story-data.js`, `js/story.js`, `js/story-heading.js`, `css/story.css`.
- Integration: `index.html` adds the separate narrative/caption layers and
  classic links; `js/main.js` adds scene lifecycle/update hooks; `js/ui.js`
  routes menu/selection actions through chapters and isolates scene keys;
  `js/endings.js` queues the grade scene and next-route introduction;
  `js/render.js` shares its bitmap context/measurement and varies the stop label.
- Documentation: this file, `docs/story-script.md`, README entry.
- QA: new `tools/story-check.mjs`, `tools/story-review.mjs`, `tools/story-motion-review.mjs`; existing
  `tools/release-check.mjs` and `tools/map-turn-check.mjs` account for scenes.

No approved asset, physics, cup, control, event, map, lighting or audio source is
edited. Renderer changes are limited to the context/measurement adapter and
countdown label and hidden-view guard described above. Existing local
experiments remain untouched.

For the manual-feedback revision specifically, only `index.html`,
`css/story.css`, `js/story-data.js`, `js/story.js`, both story tools, both story
documents and the README launch description changed from the existing local
story framework. Before-revision copies are in
`.local-review/story-feedback/before/`. SHA-256 comparisons with that snapshot
confirm every asset and every other JS/CSS file is unchanged. Release and
map-turn measurements are copied into `.local-review/story-feedback/`.

The subsequent cinematic-lettering revision changes `index.html`,
`css/story.css`, `js/story.js`, `js/render.js`, the two story tools and project
documentation, and adds `js/story-heading.js`. Its before-source copies and
preservation evidence are in `.local-review/story-lettering/`; that folder also
contains the updated screenshot gallery. All artwork, the approved conversation
and the remaining existing runtime files match the before-revision hashes.

## Safe recovery

The previous minimap checkpoint remains preserved at the baseline below.
Preserve newer edits before restoring any file. To inspect
the baseline without changing this working tree, use a separate directory:

```powershell
git worktree add --detach ../coffee-before-story 002764b93990f001ef074cb54be20d40be8232c1
```

The complete pre-story local state is additionally saved at
`.local-review/checkpoints/before-story-mode/` (161 files, including local
experiments). Verify with:

```powershell
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-story-mode
```

Its `files/index.html` plays independently. Copy desired files into an empty
directory for recovery; avoid destructive reset/clean commands. No source
checkpoint, commit or remote branch is overwritten by this feature.
