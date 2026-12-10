# Supplied Canva main menu

This menu was manually approved and is included in the frozen `v1.0.0` release. Open root `index.html` directly, including offline
with `file://`, or use the existing Live Server workflow. No build step, new
dependency, font download or network service is required.

## Artwork and selection

The supplied file was `assets/main-menu.png.png` (1920 x 1080). That original is
preserved; `assets/main-menu.png` is a byte-identical copy at the requested path.
No `assets/main-menu-background.png` was supplied. The full export provides the
exact logo, tagline, painted scene, colors and composition. It is fitted uniformly
at 16:9, with surrounding space when the viewport has a different aspect ratio.

`node tools/build-menu-art.mjs` derives three small control textures from the
export: `assets/menu-surface.png`, `assets/menu-selection.png` and
`assets/menu-labels.png`. Only the button region is reconstructed. The caramel
texture moves to the selected action; the labels retain the supplied raster
letter shapes. The original export is never overwritten. No raw font files are
added. The optional clean background can supply the button-area backing if it
is later placed at `assets/main-menu-background.png` with the same dimensions.

Selection responds to pointer hover, keyboard focus and arrows/Home/End. Enter
and Space retain native button activation. A thin outline indicates focus or
pressing; there are no menu motion animations. Compact screens keep the whole
artwork and provide a separate 44px-minimum action deck below it. The miniature
image button regions are then removed from tab order and accessibility exposure.

If derived textures fail, the complete PNG and accessible button regions remain.
If the primary PNG fails or has unexpected dimensions, the original functional
cafe menu is restored.

## Actions and credits

- START GAME delegates to the existing Start Journey confirmation and story
  opening. It begins at Route 01 and preserves saved best results and unlocks.
- ROUTE SELECT reuses the existing route-button construction and unlock rules.
  Continue journey uses the original continuation handler, including completed
  campaign choices and View ending.
- SETTINGS opens the existing preferences interface.
- CREDITS uses the project description and AI-assistance disclosure already in
  README, the supplied menu/Route 04 artwork, and the verified audio creator
  kevp888 (Kevin Luce), source and CC BY 4.0 attribution in
  `assets/audio/jeepney/CREDITS.md`. The confirmed sole developer is Prince Mikael
  O. Sabdullah, responsible for game design, programming, visual direction,
  environment art and physics implementation. Group development attribution is
  omitted; applicable asset, font, audio and AI acknowledgments remain.

`js/menu.js` and `css/menu.css` isolate the skin. `js/ui.js` shares route-button
creation and exposes the cafe route panel; existing gameplay and story actions
remain authoritative. `index.html` adds the skin markup and ordered classic
script/style links. The earlier local spatial campus renderer, paintings and
gameplay files are unchanged by this menu work.

## Panel typography

`js/panel-typography.js` and `css/panel-typography.css` reuse the bundled
`assets/hud-lettering.png` and embedded glyph metrics for Route Select, Settings
and Credits. Panel headings, action labels, route names/grades, setting labels
and options, credit section labels and the developer name use Hogfish lettering.
Pause-menu Settings and its route choices use the same presentation. No new font
files or downloads are required.

The original strings remain available to screen readers, button actions retain
their original elements, and native text remains the fallback if the atlas or
canvas is unavailable. Numerals, punctuation, descriptions, instructions, credit
responsibilities and acknowledgment details keep the existing readable font.
Word boundaries allow wrapping; the lettering inherits each panel's colors.
The panel structure and navigation are unchanged.

The pre-typography working tree is preserved at
`.local-review/checkpoints/before-panel-typography/` (207 files). This update
does not modify existing gameplay, physics, story, scenery or persistence code.
The browser review checks letter ink bounds, canvas containment, horizontal
overflow and native body/numeric fonts on desktop, emulated mobile, fullscreen
and offline panels, including pause Settings. Actual captures remain in the
menu gallery below.

## Validation and recovery

The complete pre-menu working tree is preserved at
`.local-review/checkpoints/before-canva-main-menu/` (197 files). Earlier scenery
and presentation checkpoints remain intact.

Run from the repository root:

```text
node tools/menu-check.mjs
node tools/menu-review.mjs
```

The regression check protects 194 existing files byte-for-byte, including the
spatial arrival implementation and original paintings. It checks six save and
migration cases, route locks, Start without save erasure, credits and four paired
full-route simulations: 20,764 identical fixed steps, with equal gameplay,
scenery, random-call counts and sampled audio state.

The actual Chrome review checks all four native menu actions, keyboard controls,
modal focus/Escape, completed-campaign continuation, preferences, fullscreen,
offline loading, and intentional image/control-texture failure. Seven desktop
and emulated mobile layouts retain 16:9 artwork and reachable 44px-minimum
actions. There were no script exceptions or unexpected missing resources;
the absent optional clean background and deliberately failed assets are recorded
separately. Mobile coverage is browser emulation, not a physical-device playtest.

At 1920 x 1080, pixels outside the control area exactly match the reference.
Inside that area the initial selected state differs by at most 6/255 per color
channel (mean absolute difference 0.036), due to the derived transparent labels
and backing.

Actual screenshots, measured browser results and regression results are in
`.local-review/canva-menu/`. Open its `index.html` for the gallery, or open root
`index.html` for manual approval. The gallery includes desktop, portrait,
landscape, keyboard selection, all four actions, fullscreen and both fallbacks.
Generated review evidence stays outside production assets.
