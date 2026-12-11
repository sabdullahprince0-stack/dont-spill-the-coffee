# Don't Spill the Coffee!

**Four routes. One cup of coffee. One chance at love. And Newton's laws standing in your way.**

A first-person physics-based arcade simulation with narrative elements, developed as a collaborative college Physics project. You promised to bring your crush coffee at campus. Survive a reckless Filipino jeepney commute by balancing an open takeaway cup against acceleration, braking, turns and potholes. The quality of your delivery determines the ending.

**Background music candidate (`feat/background-music`).** Scene music uses optional local MP3 files and works with the same offline launch. Both Settings panels have a saved Music volume slider (0% mutes). Recordings are excluded from Git pending redistribution approval; see [soundtrack setup, credits and licensing review](docs/soundtrack.md). Manual listening approval is required before merge. Run `node tools/background-music-review.mjs` for the focused offline Chromium check.

## Play locally

**v1.0.0 presentation release ? development frozen and visually approved.**
Use `main` or the immutable `v1.0.0` tag. Extract the complete presentation ZIP
and double-click `index.html`; no installation, server or internet is required.
[Download the clean offline presentation ZIP](https://github.com/sabdullahprince0-stack/dont-spill-the-coffee/releases/download/v1.0.0/Dont-Spill-The-Coffee-v1.0.0-presentation.zip).
See [release, verification and recovery notes](docs/v1.0.0-release.md).

**Approved Canva main menu.** Open root `index.html` as usual. The supplied 16:9 design retains
its original logo, tagline, artwork and raster typography, with a movable caramel
selection. Use pointer/touch, Tab, or arrow keys; Enter/Space activates a button.
Small screens have larger buttons below the complete artwork.
START GAME opens the established story opening without erasing progress;
ROUTE SELECT shows unlocked chapters and Continue journey; SETTINGS opens the
existing preferences; CREDITS shows verified project and audio information.
The original menu remains the fallback if the new artwork cannot load.
See [menu implementation and checks](docs/canva-main-menu.md).

**Route 04 arrival polish candidate (`feat/final-polish`).**
The commercial road now loops continuously through the unchanged 55-second
gameplay window. The result finalizes once, then the jeepney settles and a
separate fullscreen campus shot holds for 3.5 seconds before the existing
results and ending choices. The original UM painting is fitted without cropping
or stretching its university sign. Reduced motion keeps the shot static.
Both original paintings and the stable presentation ZIP remain unchanged.
See [arrival timing, validation and manual review](docs/route04-arrival-cinematic.md).
Run `node tools/arrival-cinematic-review.mjs` for this candidate's review.
The [previous panorama implementation](docs/route04-two-part-scenery.md) and
its exact-source checks describe the preserved presentation build.

**Final presentation: `v1.0.0` (manually approved).**
Open root `index.html` and select Start Journey → Begin journey for the phone
opening, narration, title card and chapter introductions. Enter/Space reveals
then advances; Esc/Skip
goes to driving. Continue, next-route chapters and the existing View ending flow
include the story. Optional passenger dialogue is off in Settings by default.
See [script](docs/story-script.md), [framework/checks/recovery](docs/story-mode.md)
and [checkpoint checks and recovery](docs/story-presentation-checkpoint.md).

Gameplay now uses an immersive viewport automatically. Use the in-game
Fullscreen button for native browser fullscreen. Escape opens the pause menu;
Resume or P resumes. Settings and route selection are in the pause menu.
Resizing or entering/exiting fullscreen pauses the delivery until resumed.
The painting/cup/HUD keep their aspect ratio; touch controls respect safe areas.
See [fullscreen behavior and validation](docs/fullscreen-presentation.md).

No npm packages, build tools or internet connection are required to play.

**Presentation build: `main` or `v1.0.0`.** The release
contains the complete game, including approved side-facing gameplay, persistent
travel momentum, environmental lighting, repaired cabin framing, both cups,
the functional minimap, map-driven turns/Highway lane changes, Route 03 panorama,
story scenes, fullscreen/pause menus and faster cup controls.
[Download the latest playable ZIP](https://github.com/sabdullahprince0-stack/dont-spill-the-coffee/releases/download/v1.0.0/Dont-Spill-The-Coffee-v1.0.0-presentation.zip),
extract the entire folder, then open its `index.html`. Alternatively:

```bash
git clone --branch v1.0.0 --single-branch https://github.com/sabdullahprince0-stack/dont-spill-the-coffee.git
cd dont-spill-the-coffee
```

See [current checks, known limitations and safe recovery](docs/story-presentation-checkpoint.md).
Optional integrity check (Node required only for development checks):
`node tools/gameplay-checkpoint-check.mjs docs/v1.0.0-manifest.json`.
The previous [minimap checkpoint](docs/presentation-checkpoint.md) and its
manifest remain available at `002764b`. Previous checkpoints remain historical
references; `main` now contains the final presentation release.

The manually approved Side-facing gameplay checkpoint and safe recovery steps
are recorded in [stable gameplay checkpoint](docs/stable-gameplay-checkpoint.md).
When checking out that historical checkpoint, verify its exact runtime/assets with
`node tools/gameplay-checkpoint-check.mjs`.

Environmental Lighting (On by default) illuminates the cabin
and both cups. Toggle it in pause Settings. Lighting follows scenery
travel, uses reduced contrast in Minimal and static route ambience in Still.
See [visual comparisons, validation and recovery](docs/dynamic-environmental-lighting.md).
Lighting and the repaired cabin frame have received manual visual approval.
See the [stable lighting checkpoint and recovery instructions](docs/stable-lighting-checkpoint.md).
When checking out the historical lighting checkpoint, verify it with
`node tools/gameplay-checkpoint-check.mjs docs/stable-lighting-manifest.json`.

Open `index.html` in Chrome or Edge, or open the folder in VS Code and use Live Server. Keep the `assets/`, `css/` and `js/` folders alongside the HTML. Direct `file://` opening works without a server or internet connection.

| Control | Action |
| --- | --- |
| A / Left arrow | Tilt left |
| D / Right arrow | Tilt right |
| W / Up arrow | Tilt away toward the opposite bench |
| S / Down arrow | Tilt toward you |
| R | Restart current route |
| P | Pause / resume |
| Escape | Pause / back in pause menus; exit fullscreen without resuming |
| I | Toggle Physics Monitor |
| Space / Center cup | Smoothly return upright |
| Fullscreen button | Enter / exit native browser fullscreen; Resume when ready |
| Controls button | Show / hide pointer pad (automatic on touch devices) |
| Pause → Settings | Motion, cup style, lighting, minimap, sound, monitor, assistance, passenger dialogue and routes |
| Enter / Space in story | Reveal the current line, then advance |
| Escape / Skip in story | Skip scenes to driving, or return to the ending summary |
| On-screen direction pad | Four-way touch balancing; two fingers can combine directions |

Sound and motion settings are available in the menu and during gameplay. Gentle, Minimal and Still motion modes do not change the simulation difficulty.

On `feat/final-polish`, **Cup Sensitivity** in main-menu and pause Settings ranges
from 50–250% in 10% steps, with a current percentage and Reset to default. The
default is 150% (115.2°/s); 100% is the original 76.8°/s. Changes apply immediately
and persist across sessions. Release retains the angle. When opposite inputs
overlap, the newest press wins; releasing it resumes an older press still held.
Keyboard and touch share the rate and reversal behavior, normalized diagonals,
the 1.05-radian limit and unchanged manual Center cup. Faster movement can still
excite slosh. See [sensitivity settings and manual approval](docs/cup-sensitivity.md),
[the initial responsiveness audit](docs/responsive-cup-polish.md) and
[historical presentation measurements](docs/control-responsiveness.md).

Scenery now retains momentum across driving events: throttle progressively builds
speed, cruise keeps it, and braking reduces it until another acceleration. Engine
pitch and ambience follow that sustained travel speed. Physical vehicle speed,
brake eligibility and coffee physics remain authoritative and unchanged. See
[continuous rendered-speed graphs, gameplay clips and implementation notes](docs/persistent-travel-speed.md).

**Permanent Side-facing perspective:** sit on the left passenger bench facing
the opposite windows, with the front of the jeepney to your left. A/D counter
throttle/braking; W/S counter turns (away from / toward you). Cup tilt, liquid,
spills, ghosts and warning keys share that camera basis while the authoritative
vehicle/liquid simulation stays in vehicle coordinates. Angle Retention, both
handless 3D styles and cabin motion remain available. The Forward comparison
and its header/Settings controls are retired. Stale perspective preferences are
ignored without altering campaign progress or deleting recovery data. The cabin reconstruction reuses existing painted materials
and exposes more of the original panoramas. See [implementation, exact future
artwork requirements and regression checks](docs/side-facing-perspective.md).

**Handless 3D and Angle Retention remain the approved presentation and controls. Clean 3D is the default; Retro 3D remains selectable.** Hold WASD/arrows or the touch directions to gradually adjust pitch and roll; release to maintain that angle. Opposite inputs make gradual corrections. Space or **Center cup** smoothly returns upright. Cup Style appears in pause Settings and changes appearance only. An explicit choice persists through retries/routes and reloads in `coffee-cup-style-v01`; missing/invalid/blocked storage falls back to Clean. Original controls and Original 2D remain retired. Both styles support WebGL and local software 3D fallback. Existing force ranges, liquid damping, spill thresholds and route parameters are unchanged; driving-event selection is now speed-aware.

The complete pre-change game is hash-verified at `.local-review/checkpoints/before-speed-aware-driving/` (118 files). Open its `files/index.html` to recover the previous travel scale and event scheduler. The earlier `.local-review/checkpoints/before-permanent-side-speed/` still includes the Forward/Side comparison and previous cup defaults. Older checkpoints remain intact with original assets, code, docs/tools, hashes, Git status/diff and recovery instructions; no checkpoint commit was made.

The root game retains the faceted Retro cup and adds a cleaner 48-sided cup with warm matte paper, a refined sleeve/emblem, smoother shading and higher-resolution WebGL rendering. Both use the same anchor, proportions, liquid plane/depth mapping, spill visualization and physics inputs. Neither has hand layers, grip masks or hand contact shadows. Original artwork is retained for recovery. The current ghost still follows the stable force-equilibrium target with bounded momentum hints, smoothing and a dead zone. See [current prediction/style review and manual playtest notes](docs/predictive-guidance-clean-cup.md) and [the earlier stability diagnosis](docs/stable-counterbalance-guidance.md).

Phase 1 jeepney immersion adds stereo rear-passenger ambience that blends from stopped to moving with velocity, a responsive engine layer, and traffic horns on active braking events in Routes 2–4. Passenger motion adds small engine vibrations, damped suspension bounce and acceleration/turn sway; Minimal reduces these additions to 25%, and Still disables them. The cup, liquid and angle-retention controls retain their approved behavior. Audio fades across pause, retry, route changes and endings. Unsupported audio decoding falls back to the procedural soundscape. See [implementation, validation and manual playtest steps](docs/immersive-jeepney-audio.md).

Coffee responds independently along X (right/left) and Z (forward/back), with Y vertical. Acceleration pushes coffee backward, braking pushes it forward, left turns push it right, and right turns push it left. Adjust the cup toward the acceleration or turn, maintaining and correcting the angle as forces change. Diagonal inputs combine both axes without increasing the maximum total lean. Holding a direction too long still risks spilling. The circular rim model evaluates the combined liquid slope, including diagonal overflow.

Both 3D styles use a clipped liquid plane, visible depth and wall-contact cues driven by the measured slosh vector. W tilts toward the opposite bench/far rim; S tilts toward the player/near rim. Vehicle forward is to the player's left. These cues do not alter forces, controls, coffee amount, spill thresholds or particle trajectories. Earlier 2D volume/readability reports and assets remain historical references.

Beginner assistance shows a solid current ghost and an immediately visible dashed preparation ghost when the incoming warning appears. The dashed pose uses scheduled forces, including overlapping lateral/longitudinal events; it ignores liquid oscillations. **Prepare for the dashed cup, but keep matching the solid cup until the next force change.** Current arrows and green/yellow/orange/red alignment feedback always refer to the solid target. Circle markers show your angle and diamonds show the current target. The preparation outline fades out over 200 ms at force onset while active guidance follows the real forces. Feedback/warning space remains reserved to avoid layout jumps.

Standard keeps preparation angles and compact alignment feedback without ghost cups. Immersive hides counterbalance indicators. Assistance stays independent of motion, controls, audio and cup style; it never moves the cup. `coffee-assistance-v01` and legacy opt-out compatibility are unchanged. Preparation uses the full already-revealed warning window, with no confirmation delay. Warning intervals remain about 0.24–0.72 s; event selection is now speed-aware. Rejected brake candidates are replaced before publication, so their warnings and ghost targets never appear. Closely spaced warnings share one combined preparation pose; unrevealed events are not guessed. See [earlier latency measurements](docs/predictive-guidance-clean-cup.md) and [current scheduler validation](docs/speed-aware-driving.md).

Turns run alongside driving events. The current shared map program schedules
road bends and roundabouts; Highway uses paired lane changes on its straight
road. Physical-radius calibration is retained. The monitor shows both slosh
angles, both accelerations, effective turning radius and signed yaw rate.
See [current turning model and validation](docs/map-driven-turning.md);
[earlier random-turn model](docs/lateral-turning-review.md) is historical.

Exterior scenery follows the simulated jeepney velocity at the fixed 120 Hz timestep, so full throttle speeds up the scenery and braking slows it down. Gentle and Minimal retain their existing scrolling scales; Still stops scenery movement. Potholes produce a small, damped exterior movement using the existing vertical acceleration, separately from the interior's camera shake. This presentation state lives in the renderer and never feeds back into gameplay. The renderer stops scrolling at zero velocity; normal gameplay keeps its existing minimum speed of 3 m/s.

At 8 m/s, Gentle now targets **60 canvas px/s cruising, 150 Full Throttle and
16.8 braking** at the 900px reference resolution. A smooth monotonic velocity
curve preserves speed response while keeping high-speed paintings readable;
throttle/brake gains are 2.5× / 0.28× with 70 ms entry and 220 ms recovery.
Minimal retains its gentler travel ratio and reduced camera movement; Still
freezes the view. Positive travel stays left to right, accumulated phase never
rescales, and existing seamless loops, road parallax and cabin motion remain.
Engine audio shares the new perceived pace. No motion blur is added.

Braking eligibility uses actual speed, a 120 Hz velocity projection and recovery
time. It requires at least 7 m/s now and at force onset, enough speed to remain
above 4.5 m/s through braking/lag, and a 1 s recovery after the previous brake.
Ineligible brakes become acceleration pulses with the original duration,
strength and event slot. Turning remains independent. This intentionally changes
natural replays while leaving liquid/spill equations unchanged. See [rendered
measurements, sequence/challenge differences and manual playtesting](docs/speed-aware-driving.md).

Routes 01–03 use `assets/route01-custom.png`, `assets/route02-custom.png` and
`assets/route03-custom.png`, scaled uniformly behind the jeepney windows with a
narrow blended loop overlap created in memory. The supplied PNGs stay unchanged,
with no additional scenery tint or mirroring. Route 02 depicts City Traffic in
Buhangin. Route 03 uses the supplied hand-painted nighttime panorama inspired by
Davao's Diversion Road, retaining its painted streetlight illumination. Its
working-tree upload, `assets/route3.png`, is preserved; the canonical Route 03
file is byte-identical. Original `street.jpg`, `street-2.jpg` and `street-5.jpg`
remain the respective loading/failure fallbacks. The Final Delivery retains its
original Route 06 art. All route lighting profiles remain unchanged; Province
and Mountain assets remain archived. See [Route 03 integration and checks](docs/route03-panorama.md).

## Routes

| Route | Environment | Duration |
| --- | --- | ---: |
| 01 — The Neighborhood | Personalized Filipino neighborhood at dusk | 32 s |
| 02 — City Traffic | Urban blue hour | 38 s |
| 03 — Highway Madness | Diversion Road-inspired nighttime highway (original Route 05) | 48 s |
| 04 — The Final Delivery | Nighttime campus district (original Route 06) | 55 s |

Deliver at least 40% of the coffee to pass. Each route starts with a full cup. The game stores the best result for each route locally; failed attempts cannot overwrite a successful best result. Complete all four routes successfully to unlock an ending based on the mean of their best scores.

| Grade | Coffee remaining / overall score | Ending |
| --- | --- | --- |
| S | 95–100% | The Perfect Delivery |
| A | 80% to less than 95% | A Little Closer |
| B | 60% to less than 80% | It's the Thought That Counts |
| C | 40% to less than 60% | The Friendzone |
| F | Less than 40% | Failed route; retry |

F is not an unlocked campaign ending in V0.7.

## Progress compatibility

The four-route campaign writes `{unlocked, best}` to `coffee-delivery-v04`. On first load it maps `coffee-delivery-v03` scores from original zero-based slots `[0, 1, 4, 5]` without rounding. Original unlocks 0/1/2/3/4/5 become 0/1/2/2/2/3, so players on removed routes advance to Highway Madness. Scores from removed routes never affect the ending. `coffee-delivery-v1` unlocks still migrate; its incompatible scores remain excluded as before. Old keys are left untouched, and a valid four-route save takes precedence on subsequent loads. Invalid scores are ignored and storage failures remain harmless. Motion, sound and guide preferences keep their existing keys.

Potholes and rough-road events remain on the retained routes. Their duration, driving intensity, bumps, turning configuration, warning times and chaining probabilities are unchanged. The campaign is linear; branching routes are not implemented.

## Physics applications

| Course unit | Current implementation |
| --- | --- |
| Unit 1 — Mechanics: Motion and Newton's Laws | Vehicle speed, acceleration and distance; independent longitudinal/lateral inertia-inspired slosh; signed centripetal acceleration v²/r and yaw rate v/r. |
| Unit 2 — Work, Energy, and Momentum | Specific kinetic energy (J/kg) is displayed in the monitor. Explicit work and momentum calculations remain planned. |
| Unit 3 — Gravitation and Fluid Mechanics | Gravity (9.81 m/s²), effective gravity on both axes, liquid surface inclination and combined overflow around one circular rim. |
| Unit 4 — Oscillations, Waves, and Thermodynamics | Damped liquid oscillations are simulated. Cooling is planned, not implemented. |

The simulation uses a fixed 120 Hz timestep. The fluid model is an educational approximation, not a full fluid dynamics solver. Visual splash particles are stylized, and their screen-space acceleration should not be presented as a calibrated physical measurement. Sound synthesis is primarily for atmosphere. Press I to inspect live simulation values.

## Project structure

The game extends the V0.7 baseline using plain HTML, CSS and ordered classic scripts. The scripts share one explicit `window.CoffeeGame` namespace; mutable values live in `CoffeeGame.state`. Keep the script order in `index.html`, with `main.js` last. No ES module imports, runtime JSON fetches, dependencies or build step are required.

| File | Responsibility |
| --- | --- |
| `index.html` | Markup, accessible labels, existing DOM IDs and local stylesheet/script links |
| `assets/` | Approved artwork, Route 01–03 custom panoramas, HUD metadata and licensed audio in `audio/jeepney/` |
| `css/styles.css` | Base game styles, including responsive layout |
| `css/story.css` | Story layout, native UI typography and responsive bitmap heading sizes |
| `css/presentation.css` | Immersive viewport, pause/settings dialog, touch layouts and safe areas |
| `css/menu.css`, `js/menu.js` | Supplied Canva main-menu composition, accessible selection and compact-screen actions |
| `js/config.js` | Namespace, physical/model constants, motion modes and clamp helper |
| `js/state.js` | Shared state, preferences, save migration and progress persistence |
| `js/assets.js` | Base images, readiness and embedded HUD glyph metadata |
| `js/routes.js` | Four route parameters and matching artwork/lighting |
| `js/ambience.js` | Offline-compatible stereo loop decoding and speed crossfade |
| `js/audio.js` | Audio lifecycle, responsive engine, event SFX and separate random stream |
| `js/physics.js` | Driving/turn events, independent X/Z slosh, circular-rim overflow and droplets |
| `js/driving-events.js` | Speed/recovery brake eligibility and read-only velocity projection, before warnings publish |
| `js/cup-controls.js` | Approved angle-retention orientation integration and smooth upright return |
| `js/counterbalance.js` | Read-only forecasts, momentum-aware target angles, balance feedback and assistance preferences |
| `js/immersion.js` | Bounded passenger camera response, separate from simulation state |
| `js/lighting.js` | Route ambient profiles, distance-driven material light/shade, cup shading and lighting preference |
| `js/perspective.js` | Fixed left-bench passenger coordinates and accessible input descriptions |
| `js/cup3d.js` | Shared Retro/Clean model factory, identical liquid solver, style materials, WebGL and software rendering |
| `js/cup3d-bridge.js` | Presentation-only style toggle/cache, shared cup/ghost projection, read-only state mapping, spills and renderer-failure status |
| `js/render.js` | Canvas scenery, 3D composition, current alignment and separate warning displays, raster HUD lettering |
| `js/endings.js` | Grade thresholds, precise campaign average, results and dialogue |
| `js/story-data.js`, `js/story.js`, `js/story-heading.js` | Story script/player and accessible headings drawn with the original HUD glyph renderer |
| `js/ui.js` | Menus, route buttons, settings, monitor and input wiring |
| `js/presentation.js` | Uniform viewport fit, pause/focus management and user-activated native fullscreen |
| `js/main.js` | Initialization, route reset and animation loop |
| `tools/` | Development-only browser, scenery and physics checks using Node built-ins |

Route-specific image creation stays with its route mapping. Droplet spawn positions still use the renderer's cup geometry, as in V0.7. Cross-file callbacks run after all scripts load. The HUD metadata remains embedded in JavaScript so local JSON loading is unnecessary. See [AGENTS.md](AGENTS.md) for invariants and [the refactor review](docs/refactor-review.md) for the inventory and validation evidence.

Optional development checks (Node 24 and Git; neither is needed to play):

For the current local menu revision, run `node tools/menu-check.mjs` and
`node tools/menu-review.mjs`. They compare against the preserved working tree
with the spatial Route 04 arrival already present. Browser screenshots and
measured results are generated in `.local-review/canva-menu/`.
The exact-source checks below describe the published checkpoint.

```bash
node tools/gameplay-checkpoint-check.mjs docs/story-presentation-manifest.json
node tools/release-check.mjs
node tools/story-check.mjs
node tools/fullscreen-check.mjs
node tools/control-responsiveness-check.mjs
node tools/story-review.mjs
node tools/fullscreen-review.mjs
node tools/control-responsiveness-review.mjs
```

The integrity check works in an extracted ZIP without Git or review snapshots.
The replay checks require the repository history. Browser comparisons require
Chrome at the path in each tool; fullscreen and controls comparisons also use
the preserved local before-layout snapshots. A standalone extracted build can
be browser-checked with `node tools/control-responsiveness-review.mjs --build <folder>`.
Generated evidence stays in ignored `.local-review/` folders. The
remaining tools below document earlier feature boundaries and may expect retired
Forward/Retro defaults or older renderer/audio hashes; run them against their
recorded checkpoints when reproducing historical results.

```bash
node tools/stable-guidance-check.mjs
node tools/predictive-cup-check.mjs
node tools/guidance-stability-study.mjs
node tools/turning-check.mjs
node tools/predictive-guide-check.mjs
node tools/release-check.mjs
node tools/scenery-event-check.mjs
node tools/four-route-check.mjs
node tools/immersive-audio-check.mjs
node tools/retro-cup-check.mjs
node tools/render-smoke-check.mjs
node tools/four-route-review.mjs
node tools/retro-cup-review.mjs
```

The stable-guidance check protects the complete pre-cleanup checkpoint, original artwork/audio, vehicle/liquid physics, approved controls, cup geometry and particle spawn coordinates. It measures wave/noise suppression, force-target accuracy, bounded momentum hints, response time, two-axis tolerance/hysteresis, separate current/upcoming guidance and assistance preferences. Complete replay pairs compare with the approved Angle Retention checkpoint, including centering, physics, particles, RNG, scores and progression. Actual main-loop tests cover 20/30/60/120/144 FPS plus variable frame timing. Measurements and matched traces stay in `.local-review/stable-guidance/`.

The predictive checks retain 1,206 forecast/live integration comparisons and current-arrow/solid-target checks. The new style/prediction check verifies first-warning-frame preparation, accurate combined-force targets, stability under liquid oscillations, grouped overlapping warnings, cancellation/handoff, unchanged gameplay during style switching, exact Retro mesh parity, matching liquid/projection behavior and a measured warning-window feasibility study. These checks never introduce new player inputs into the shipped game.

The release, turning and scenery checks cover natural events/overlaps/chains, control signs, combined forces, stability, saves/migration, grades/endings, monitor refresh, motion independence and comfort bounds. The campaign and immersion checks retain original-main asset/config/route protection while comparing physical replays against the approved retention checkpoint. Guidance is intentionally different. Original-control equality with main is historical evidence retained in the earlier checkpoint, not the current control oracle.

The startup smoke test opens the actual root menu/game through offline `file://` and localhost. The four-route browser review tests native controls, pause/retry, migration/reload, settings/monitor and ending fixtures. The cup review captures both styles on desktop/mobile; checks native style toggles, shared projections, the first painted natural warning/preparation frame, handoff, retention controls, both software fallbacks, context loss and safe renderer failure. Artifacts stay local and browser profiles are isolated. Mobile coverage is emulation, not physical-device approval.

Current continuous rendered-speed graphs, uninterrupted gameplay/audio comparisons and full-route traces are at `.local-review/persistent-travel/`. Earlier event-selection/challenge measurements remain at `.local-review/speed-aware-driving/`. Older cup screenshots remain at `.local-review/retro-cup/review-predictive-clean/`; timing/reachability data remain at `.local-review/predictive-clean/validation.json`. Earlier galleries and tools remain historical evidence in recoverable checkpoints. Use the persistent-speed and release commands above for the current revision. The sustained-balance experiment under `experiments/` stays archived and does not retune the current game.

## Contributing

After cloning once, start each task from an up-to-date main branch:

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/your-task
```

Make and test your changes, then stage only the files relevant to your task:

```bash
git status
git add path/to/changed-file
git commit -m "feat: describe your change"
git push -u origin feature/your-task
```

Open a pull request on GitHub targeting `main`. Explain your changes, the physics involved (if applicable), and your test results. Ask a teammate to review before merging. Do not force-push or overwrite someone else's work. Collaborators should agree on module ownership and avoid editing the same code simultaneously. For a public repository, cloning and pulling do not require an invitation; pushing requires appropriate access.

## Roadmap

The root game includes a functional journey minimap on the feature branch, with
a desktop inset, separate mobile strip and an On/Off setting. See
[minimap behavior, route continuity and playtest checks](docs/functional-minimap.md).
Map-driven turns and the Highway lane-change exception are now implemented for
manual playtesting; see [maneuvers, measurements and recovery](docs/map-driven-turning.md).

- [x] Four-route campaign, preserving the approved physics and difficulty of retained routes
- [x] Painterly graphics, route lighting, HUD and reduced motion
- [x] Procedural soundscape and interactive menu
- [x] Physics Monitor and overall-grade text endings
- [x] Separate the codebase without changing behavior
- [x] Independent longitudinal/lateral slosh, turning and four-directional controls
- [x] Improved liquid readability and predictive counterbalance guidance
- [x] Document and manually playtest the approved two-axis implementation
- [ ] Add educational work and momentum calculations
- [ ] Consider route-dependent coffee cooling and secondary dialogue, subject to team approval
- [ ] Design character art and illustrated grade-dependent cutscenes
- [ ] Complete team credits and asset licensing review

## Credits and asset use

College Physics group project. Final member names and responsibilities should be filled in by the team based on actual contributions. The project has used AI image-generation assistance under its art direction; programming also used AI assistance. The supplied hand-painted Route 03 panorama is preserved without regeneration or image editing. The HUD uses rasterized Hogfish DEMO lettering. Confirm typography licensing and review storefront branding before public distribution. No project license is asserted here; agree on one with the group before granting reuse rights.

Jeepney ambience: “250802_084244_PH_Jeepney_sounds” by kevp888 (Kevin Luce), [Freesound](https://freesound.org/people/kevp888/sounds/832290/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Excerpted, filtered, gain-adjusted, resampled, loop-crossfaded and encoded; no endorsement implied. See [audio credits and exact source metadata](assets/audio/jeepney/CREDITS.md). Unverified idle and candidate event recordings remain local and excluded.
