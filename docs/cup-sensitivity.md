# Cup Sensitivity — manual approval candidate

Implemented on `feat/final-polish`. Changes are uncommitted and await manual
approval. The stable presentation build remains untouched.

## Behavior and controls

Cup Sensitivity is available in main-menu Settings and Pause → Settings. Both
panels share a native slider, current percentage and Reset to default button.
The slider ranges from **50% to 250% in 10% steps**. Its default is **150%**.
Changing it updates the shared controller immediately, including on the next
held-input step, without restarting a route or changing its current angle.

| Sensitivity | Directional tilt speed | Per 120 Hz step |
| --- | ---: | ---: |
| 50% | 38.4°/s | 0.32° |
| 100% — original baseline | 76.8°/s | 0.64° |
| 150% — default | 115.2°/s | 0.96° |
| 250% | 192°/s | 1.60° |

Only manual directional tilt speed changes. Release retains the angle;
newest-held-direction priority, rapid reversals, normalized diagonals and the
1.05-radian combined limit remain. Keyboard, arrows and pointer controls use
the same rate. Center cup retains the previous fixed 115.2°/s speed cap and
112.5 ms exponential finish, so sensitivity does not change that explicit
return-to-upright action. No automatic balancing was added.

The read-only coach already uses the shared control integrator/rate, so its
forecasts follow the selected sensitivity. Vehicle forces, event timing, liquid
inertia/oscillation/spill equations, scoring, route difficulty parameters,
progression, story and the approved arrival cinematic are unchanged.

The range control supports native arrows, Home and End, mouse and touch drag.
It has a 44px hit area and visible keyboard focus. Labels/reset buttons use the
existing Hogfish DEMO raster atlas; percentages retain the existing readable
numeric UI font. Colors use the warm coffee palette. It adds no decorative
motion or external assets. Reset moves focus back to the slider and is disabled
when already at the default. Both dialogs' focus traps include the new input.

## Persistence and migration

The project stores settings as independent versioned localStorage preferences.
The new preference follows that pattern:

```text
coffee-cup-sensitivity-v01: "150"
```

Only the selected percentage is stored. Missing values migrate to 150%, matching
the previous fixed 115.2°/s controller. Non-numeric, non-finite, out-of-range and
off-grid stored values also fall back to 150%. Valid settings survive reloads;
the normalized percentage is saved immediately. Storage errors are caught and
the setting remains usable in memory when storage is blocked.

Existing sound, motion, assistance, cup style and progress keys are not rewritten
by migration. No progress schema or legacy save conversion changed.

## Files

- `js/cup-controls.js`: preference validation/persistence, dynamic shared rate,
  setter/reset API and independent unchanged Center cup rate.
- `index.html`, `css/sensitivity.css`: accessible range controls in both panels,
  warm styling and mobile sizing.
- `js/ui.js`: immediate input/reset binding, percentage synchronization, Settings
  visibility and focus handling.
- `js/presentation.js`: pause Settings focus and range-aware focus trapping.
- `js/panel-typography.js`: Hogfish decoration of new headings/reset buttons.
- `tools/cup-sensitivity-check.mjs` and
  `tools/cup-sensitivity-browser-review.mjs`: validation and screenshot generation.

All other existing runtime, style and asset files match the verified pre-change
checkpoint, including the cinematic, all paintings and the liquid/vehicle model.

## Validation actually performed

**Nine control/storage checks** passed:

- 50%, 150% and 250% rates, immediate held-input application, reset, exact angle
  retention, normalized diagonals and maximum angle.
- Identical explicit Center cup trajectories at all three values.
- Missing/invalid/off-grid/out-of-range setting migration, valid settings,
  untouched prior settings/progress, and blocked-storage fallback.
- Eight paired route/policy replays at 150%: **41,528 comparisons** of the entire
  simulation state against the previous build, identical at every fixed step.
- Neutral physics/scoring at 50/150/250% across all four routes:
  **20,764 comparisons** of the three settings' complete simulation states.

**34 Chrome UI/input checks and nine screenshots** cover:

- Native arrows/Home/End, 10% increments, percentage output, reset, keyboard
  focus and Tab/Shift+Tab trapping in both Settings panels.
- Saved prior preferences and progression, immediate paused-route updates,
  document reload persistence, malformed storage and blocked-storage use.
- Actual touch dragging changes the value before finger release. Keyboard and
  native multitouch at all three values have equal rates, normalized diagonals,
  immediate opposite-input reversals, key-repeat priority and release/cancellation
  retention.
- Desktop 1440 × 900, portrait 390 × 844, small phone 320 × 640 and landscape
  844 × 390: Hogfish labels, visible percentages, 44px range hit areas and no
  horizontal overflow. Long pause settings remain vertically scrollable.
- Direct `file://` launch and persistence with browser networking disabled.
- The original campus reveal and frozen transition to results at maximum
  sensitivity.
- No runtime exceptions or unexpected resource failures. The pre-existing
  optional missing menu-backing probe is recorded separately.

Automated browser checks use an isolated temporary profile and mobile emulation.
Physical-phone testing and human approval are still manual. Previous exact-source
review tools describe their recorded revisions; use the commands below for this
candidate.

## Review and reproduction

Open [the screenshot review](../.local-review/cup-sensitivity/index.html),
[control/storage evidence](../.local-review/cup-sensitivity/controls.json) and
[browser evidence](../.local-review/cup-sensitivity/browser.json).
Double-click root `index.html` to play without a server.

For manual approval, try the slider and reset in both Settings panels. Compare
50%, 150% and 250% using small taps, diagonals and rolling reversals; change the
value during a paused route and resume. Close/reopen the game to confirm your
setting, then check the same controls on a physical phone.

```text
node tools/cup-sensitivity-check.mjs
node tools/cup-sensitivity-browser-review.mjs
node tools/checkpoint.mjs --verify .local-review/checkpoints/before-cup-sensitivity
```

The complete prior build is preserved in that **228-file checkpoint**. `main`
and `stable/presentation-v1.0.0` remain at
`7d5c5acfac8bc0035dae9524304fa83dfcf0e0d1`. The presentation ZIP remains SHA-256
`e74922e5d771e1e81fe8e5695b97b99477f7448e40d356acfd42d67f5b791fa9`.
