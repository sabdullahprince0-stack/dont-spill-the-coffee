# Visual identity consistency pass

This pass was manually approved and is included in the frozen `v1.0.0` release. The approved Canva main menu and existing
canvas HUD are the references; this is a presentation adjustment, not new art
or a gameplay change.

## Shared treatment

`css/identity.css` defines the shared espresso, caramel, warm cream, muted text,
border, hover and focus colors. Existing panel compositions and text scales
remain; menus, pause, story actions and results share dark painted-paper colors,
subtle 4px corners, caramel borders and 2px cream keyboard-focus outlines.
Primary actions retain dark text on pale cream for contrast. Related button
groups share an 8px gap. There are no new animations.

| Token | Value | Purpose |
| --- | --- | --- |
| `--coffee-espresso` | `#211b15` | Dark surface / primary-action text |
| `--coffee-ink` | `#100d0b` | Readable small text over selected caramel controls |
| `--coffee-caramel` | `#a77342` | Selected accents |
| `--coffee-cream` | `#f0dcb8` | Foreground lettering |
| `--coffee-muted` | `#d4bfa0` | Readable secondary paragraphs |
| `--coffee-border` | `#90613b` | Warm panel/button borders |
| `--coffee-focus` | `#f0dcb8` | Visible keyboard focus |

`js/panel-typography.js` extends the existing atlas-based Hogfish treatment to
pause/results, story action buttons and prominent labels, compact menu actions,
gameplay menu controls and the Physics Monitor heading. The existing story-title
renderer and canvas HUD already use the bundled Hogfish atlas and remain intact.
Native readable sans-serif remains on descriptions, dialogue, instructions,
acknowledgment details and numerical values. Original strings and accessible
button names are retained; failed atlas/canvas loading retains native text.

Typewriter dialogue and frequently refreshed monitor values are not observed or
rewritten by the lettering helper. Existing buttons and their handlers remain.
Only labels/presentation are enhanced. Scientific symbols, arrows and numeric
values remain native text. Minimap styling is excluded.

## Screen audit

| Screen | Treatment |
| --- | --- |
| Main menu | Approved full-size Canva image, selection textures and composition preserved; compact action labels use the shared lettering |
| Route Select / Settings / Credits | Existing Hogfish labels retained; shared panel material, borders and focus treatment; sole developer attribution unchanged |
| Start confirmation / completed-campaign choices | Hogfish headings/actions replace inconsistent native display text |
| Opening phone / narration / title card | Original text and existing cinematic title renderer retained; surrounding action labels and colors aligned |
| Chapters 01–04 | Original title lettering and backgrounds retained; chapter/speaker labels and navigation consistent |
| Pause / return confirmation / pause Settings | Hogfish headings and all navigation/actions; common panel, border and primary-button treatment |
| Controls / instructions / monitor | Hogfish menu/center/direction labels and monitor heading; readable instructions and numbers; control placement and input code unchanged |
| Complete / failed / campus delivery | Hogfish result headings/actions; result sheet uses viewport space instead of the miniature mobile canvas; long content scrolls |
| Final S/A/B/C stories and summaries | Existing title art/dialogue/grades retained; action typography and panels aligned; four saved scores use a readable two-column summary |
| Gameplay HUD | Canvas lettering/art unchanged; surrounding menu controls match; guidance instructions use readable sans-serif; semantic warning colors preserved |

The result overlay remains inside its existing DOM location and retains all its
handlers. Its CSS uses the viewport, as the existing pause and menu dialogs do,
so portrait/short screens can read and scroll results without reducing font
sizes. No canvas, cup, scenery or minimap dimensions are changed.

## Preservation and review

The complete pre-pass working tree is preserved at
`.local-review/checkpoints/before-visual-identity/` (209 files). Earlier
checkpoints remain intact. Existing gameplay, physics, UI actions, story script,
story player, audio, saves, renderer, cup, minimap and all asset files are
protected by checksums against this checkpoint.

Development checks:

```text
node tools/identity-check.mjs
node tools/menu-check.mjs
node tools/release-check.mjs
node tools/identity-review.mjs
```

The identity browser review compares the approved desktop menu pixels and 16
gameplay canvas fixtures against the preserved pre-pass build, then captures
each screen on desktop, portrait, short landscape, a small phone, native
fullscreen and offline `file://`. It checks letter ink bounds, text containment,
horizontal overflow, overlapping buttons, readable body fonts, button contrast,
last-action scroll reachability and native navigation/focus behavior. Mobile
coverage uses Chrome emulation, not physical-device approval.

Actual browser screenshots and measurements are generated under
`.local-review/visual-identity/`. Open its `index.html` to review the complete
gallery, or root `index.html` to play. These artifacts stay outside production
assets and source history. Review the recorded results before describing this
pass as manually approved.

The completed automated review measured 30 screens in six contexts (180 screen
checks), with 212 actual Chrome captures including scrolled controls. It found
no unintended clipping, horizontal text overflow, overlapping actions, low
button contrast or unreachable final actions. Deliberately clipped screen-reader
text is excluded from visual-overflow checks. There were no script exceptions
or unexpected missing resources; the absent optional clean menu background is
handled separately.

The desktop Canva composition, 16 matched gameplay/cup/scenery/lighting canvas
fixtures and 16 minimap fixtures were pixel-identical to the pre-pass build.
Native settings, Credits/Escape, keyboard focus, pause/settings/Back/resume and
all four pointer directions passed. The preservation check protects 206
pre-existing files, including all artwork and every gameplay/story/audio/action
script; the only existing runtime changes in this pass are the new stylesheet
link and the lettering helper's expanded coverage. The menu/release regressions
also passed: 12 paired full-route replays, 62,292 identical fixed steps, save
migration/progression, grade boundaries, ending dialogue and monitor refresh.

The compact menu's selected text uses deep espresso over caramel (4.77:1
contrast). Direction-button horizontal padding keeps arrows and letters on one
line inside the unchanged hit areas. These are text-readability corrections;
the approved menu image, input bindings and control positions are unchanged.
