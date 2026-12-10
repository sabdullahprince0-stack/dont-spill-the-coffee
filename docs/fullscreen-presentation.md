# Immersive gameplay presentation

Approved presentation build on `feat/story-mode`. Open root `index.html` directly,
including file://; no build, packages or server are needed to play.

Gameplay automatically occupies the available viewport. The original 900×506
canvas is scaled uniformly to the largest uncropped rectangle inside its play
area. Its bitmap dimensions, cabin projection, scenery, cups and HUD drawing
are unchanged. Ultrawide screens retain side gutters. Portrait screens retain
the landscape painting and use spare space for touch controls, guidance and
the minimap; turning the device to landscape provides a wider game view.

The external page title/settings bar and route strip no longer surround the
game. Pause, Fullscreen and Controls are compact in-game actions. Desktop uses
keyboard controls by default; Controls enables the original pointer pad. Touch
devices show that pad automatically. Small landscape screens use side rails so
the pad, map and warnings do not cover the painting or its corner HUD. Portrait
screens use a lower deck. Safe-area insets protect notches and home indicators.

## Pause and settings

Escape opens the pause menu and returns from Settings to the menu. It never
resumes gameplay, avoiding a race with the browser's fullscreen Escape action.
Resume or P resumes. The menu includes Resume, Restart Route, Settings,
Fullscreen and Main Menu. Main Menu confirms before abandoning an unfinished
route; completed records remain saved. Restart Route intentionally starts a
fresh attempt, as R did before.

Settings contains the original motion, cup style, lighting, minimap, sound,
Physics Monitor and assistance controls, plus passenger dialogue and on-screen
controls. Existing IDs, handlers, storage keys and values remain in use. Route
selection and the approved control instructions are available there too.
The Physics Monitor still toggles with I and refreshes every 0.1 seconds; it is
now an optional overlay instead of shrinking the game into a webpage.

The pause dialog traps keyboard focus, makes the play area/menu actions inert,
uses labeled buttons with at least 44-pixel touch targets, and returns focus to
the game when resumed. Direction/centering input is ignored while paused.
Pausing clears held keys and pointers, while retaining cup angle, angular
velocity, coffee amount and the simulation's other physical values.

## Browser fullscreen and timing

Native fullscreen is requested only by a Fullscreen button, synchronously
inside that user action. The document root is the fullscreen target so story,
pause and ending overlays remain present. No keyboard lock is requested.
Standard and WebKit-prefixed entry/exit methods are supported. Where the API
is absent, disabled or rejects the request, immersive layout remains available
and the delivery stays paused with a brief status message.

Browser fullscreen requires user activation and may reject a request depending
on document state or permissions; see the [Fullscreen API reference](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen).
No permission overrides or automatic fullscreen requests are part of the game.

Fullscreen entry/exit, window/orientation/visual-viewport size changes, and the
existing blur handler pause an active route. They leave it paused until Resume.
Both the Escape handler and fullscreenchange event can pause safely without
toggling the route back into play. Main Menu exits native fullscreen.

On Resume the existing animation loop resets only its wall-clock timestamp and
accumulator. Paused wall time cannot become catch-up steps. The fixed 120 Hz
integrator, frame-delta cap during play, random streams, route durations, event
schedules, liquid equations and all gameplay values remain unchanged. Resizing
sets CSS dimensions only; it never resets the game canvas or cup renderer.

## Implementation

- `js/presentation.js`: viewport fitting, pause dialog, focus/inert handling,
  explicit fullscreen requests, viewport events and input gating.
- `css/presentation.css`: screen-sized shell, uniform stage sizing, scaled HUD
  map, responsive touch/map/guidance areas, safe insets and pause styling.
- `index.html`: immersive shell, pause/settings markup and ordered local links.
- `js/ui.js`: delegates pause and Escape to the presentation controller; retains
  existing settings handlers, menu/story flows and native input bindings.
- `js/main.js`: enters the presentation at route start and exposes a clock reset
  for Resume; keeps the approved update loop and physics calls.
- `tools/fullscreen-check.mjs`, `tools/fullscreen-review.mjs`: model replay,
  actual browser comparison and native fullscreen checks.
- `README.md`: launch/controls and actual file structure.

No existing artwork, audio, physics, driving, lighting, turn program, minimap,
counterbalance, rendering, story script or story-player file was edited. Before
sources and hashes are in `.local-review/fullscreen/before/`. Unrelated local
work remains untouched. Final publication is recorded in
[the presentation checkpoint](story-presentation-checkpoint.md).

## Validation actually run

```powershell
node tools/fullscreen-check.mjs
node tools/fullscreen-review.mjs
node tools/fullscreen-review.mjs --native-only
node tools/story-check.mjs
node tools/release-check.mjs
node tools/story-review.mjs
```

The deterministic fullscreen check verified 59 unchanged runtime/asset files
and eight paired full routes against the pre-fullscreen local snapshot: 41,528
identical steps, including repeated pauses during turns/forces and a long
wall-time gap before Resume. Coffee, angles, slosh, velocity, particles, event
schedules, RNG and progression matched. Held input is intentionally cleared.
The story and release suites each passed another eight full-route pairs /
41,528 steps, preserving save migration, grades, endings, audio and monitor.

Actual Chrome captures compare the prior embedded layout with the new shell at
1440×900, 1920×1080, 2560×1080, 1366×768, 1280×600, 390×844, 320×568,
768×1024, 844×390 and 568×320. All 10 layouts retain identical canvas pixels
and the original bitmap dimensions. Geometry checks allow only the browser's
normal subpixel rounding and verify no canvas clipping, offscreen touch/menu/
map/guidance areas or undersized touch targets. Sixteen additional canvas
fixtures cover all routes, both cup styles and lighting on/off.

Native Fullscreen entry was triggered with trusted mouse input on both HTTP and
offline file://; Escape exited fullscreen and the route stayed paused. Space
also activated focused pause buttons without centering the paused cup.
Paused state snapshots remained exact
through entry, exit, settings and resize events. Unavailable and rejected API
paths retained immersive layout. Focus trapping, Resume, all settings, native
touch input and offline file:// launch passed. The isolated headless page must
be focused for native fullscreen tests; the tool brings it forward and enables
focus emulation, without bypassing gesture or fullscreen permissions.

Notch/home-indicator tests used Chrome's actual
[safe-area environment overrides](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/#method-setSafeAreaInsetsOverride):
44/34 px at portrait top/bottom and 44/44/21 px at landscape left/right/bottom.
The frame, menu, map and touch targets stayed within those usable bounds.

The existing story browser review also passed all opening, narration, title,
chapter and ending previews, accessible bitmap fallbacks, reduced motion,
native keyboard/touch, software cups and stereo audio. All browser runs ended
with zero JavaScript errors and zero failed resource requests.

Open `.local-review/fullscreen/index.html` for comparisons and pause/fullscreen/
warning/notch captures. `browser.json`, `native-browser.json`, `regression.json`
and the copied story/release reports record results. Coverage is Chrome desktop
and mobile emulation, not a physical-phone or human playtest. Native browser
and OS fullscreen differences remain device-specific. Manual approval for the
current fullscreen work was granted on 2026-12-09.
