# Final polish — Phase 1

Status: implemented on `feat/final-polish`, awaiting manual visual/audio approval.
Phase 2 has not started. Changes are uncommitted; nothing has been published.

## Stable backup

The baseline is the verified presentation merge
`7d5c5acfac8bc0035dae9524304fa83dfcf0e0d1`. Before editing, the existing release
verifier passed all 81 manifest files, local paths and both licensed audio
payloads. Its runtime matches `feat/story-mode` (`976d656`); the merged tree also
retains `assets/menu-v4.jpg`.

- `main` remains at that merge.
- Local branch `stable/presentation-v1.0.0` preserves the same merge.
- An additional tracked-tree archive and extracted comparison build are in
  `.local-review/final-polish-phase1/merged-presentation-7d5c5ac.zip` and
  `.local-review/final-polish-phase1/baseline/`.
- `dist/Dont-Spill-The-Coffee-v1.0.0-presentation.zip` was never written to.
  Its SHA-256 remains
  `e74922e5d771e1e81fe8e5695b97b99477f7448e40d356acfd42d67f5b791fa9`.

The pre-existing untracked experiments and tools remain untouched.

## Implementation

- `js/ui-polish.js`: shared 120 ms press, 160 ms exit and 220 ms entrance timing,
  using `cubic-bezier(.22,.61,.36,1)`; transition locks; rapid-click protection;
  quiet synthesized ceramic taps and selection ticks.
- `css/ui-polish.css`: subtle hover/focus lift, press feedback, sliding painted
  menu selection and fades. Existing Hogfish bitmaps, paintings, layout and
  coffee colors remain the visual source.
- `js/ui.js`: menu-panel fades, restoration of focus after Back, focus retention
  when changing settings, inert background menu, disabled-route focus filtering,
  and synchronization with sound and motion preferences.
- `js/menu.js`: prevents hover/focus selection changes during transitions.
- `js/story.js`: shared entrance/exit timing and keyboard feedback, full-scene
  fade out and gameplay fade in. Story text, scene order and endings are unchanged.
- `index.html`: links the new local stylesheet and ordered classic script.
- `tools/final-polish-review.mjs`: development-only browser validation and gallery.

Interface animation switches off for OS reduced motion and the game's Minimal
and Still settings, including changes made while an animation is running.
Feedback uses the existing Web Audio context with a separate quiet bus; it
consumes no random numbers, honors Sound off, and stops on blur/visibility loss.
Hover does not create an audio context. Gameplay balance buttons retain their
existing hold/release behavior.

No physics, route parameters, scenery, artwork, story data, storage keys, grade
thresholds or persistence implementation changed. No dependencies, font files,
network assets, modules, build system or server requirement were added.

## Validation and review

The generated review is
`.local-review/final-polish-phase1/index.html`, with measured evidence in
`report.json` (42 checks, 28 stills and five transition clips). Additional
progression/ending checks are in `flow-review.json`. Open the gallery locally,
or double-click the root `index.html`
to review the candidate at its normal speed. The gallery links the preserved
baseline as well.

Checks performed in an isolated Chrome profile, separate from the player's saves:

- Syntax of every production JavaScript file; relative entry paths; main script
  loaded last. Protected source and all tracked approved assets match the backup.
- Native desktop mouse and keyboard navigation, hover/press states, dialog focus,
  locked routes, repeated activation and gameplay shortcuts during transitions.
- Story introduction/skip to Route 1, pause/resume and blur clearing held input.
- Sound off immediately silences interface voices and suppresses further cues;
  Sound on restores them.
- Portrait 390 × 844, small phone 320 × 640 and landscape 844 × 390 emulation:
  menu, Route Select, Settings, Credits, introduction, gameplay, native touch
  cup input and release. Checked visible controls for horizontal overflow.
- OS reduced motion and saved Minimal/Still settings disable UI animation.
- Direct `file://` launch with browser networking disabled, including starting
  a route without changing existing saved progression.
- v03 and v1 migration match the stable build and preserve legacy keys.
- Continue resumes the highest unlocked route; Start retains records. All four
  successful endings transition to their summaries; failure preserves the
  previous best and unlock state without opening a campaign ending.
- Twelve seeded paired replays across all four routes (neutral, sustained hold,
  corrective taps): 62,292 identical fixed steps. Compared velocity, distance,
  accelerations, tilt, slosh, coffee, events, droplets, completion times and saves.

The browser also reports a known optional `assets/main-menu-background.png`
probe. This file is absent in both builds; the approved `menu-surface.png`
fallback is retained. Expected probe failures are listed separately from
unexpected asset failures in the report. The browser's automatic localhost
favicon request during the offline switch is also recorded separately. There
were no runtime exceptions or unexpected game-asset failures.

Panel/entrance clips use browser animation playback at 20% speed for inspection;
the story-to-driving clip runs at normal speed. These are sampled actual Chrome
frames, not a frame-perfect recording. Mobile checks use emulation. Physical-phone
testing, human gameplay and human audio listening are not claimed by this review.

Before approving Phase 2, review normal-speed transitions and sound in the
candidate, fast repeated clicks/keys, keyboard Back/focus, muted feedback,
reduced motion and a physical phone if available. Leave the stable ZIP intact.
