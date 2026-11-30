# Don't Spill the Coffee!

**Four routes. One cup of coffee. One chance at love. And Newton's laws standing in your way.**

A first-person, 2D physics-based arcade simulation with narrative elements, developed as a collaborative college Physics project. You promised to bring your crush coffee at campus. Survive a reckless Filipino jeepney commute by balancing an open takeaway cup against acceleration, braking, turns and potholes. The quality of your delivery determines the ending.

## Play locally

No npm packages, build tools or internet connection are required to play.

```bash
git clone https://github.com/sabdullahprince0-stack/dont-spill-the-coffee.git
cd dont-spill-the-coffee
```

Open `index.html` in Chrome or Edge, or open the folder in VS Code and use Live Server. Keep the `assets/`, `css/` and `js/` folders alongside the HTML. Direct `file://` opening works without a server or internet connection.

| Control | Action |
| --- | --- |
| A / Left arrow | Tilt left |
| D / Right arrow | Tilt right |
| W / Up arrow | Tilt forward |
| S / Down arrow | Tilt backward |
| R | Restart current route |
| P | Pause / resume |
| I | Toggle Physics Monitor |
| Counterbalance guide button | Show recommended W/A/S/D taps near the cup, including diagonals; on by default, remembers opt-out |
| On-screen direction pad | Four-way touch balancing; two fingers can combine directions |

Sound and motion settings are available in the menu and during gameplay. Gentle, Minimal and Still motion modes do not change the simulation difficulty.

Coffee now responds independently along X (right/left) and Z (forward/back), with Y vertical. Acceleration pushes coffee backward, braking pushes it forward, left turns push it right, and right turns push it left. Lean the cup toward the acceleration or turn using brief corrections. Diagonal inputs combine both axes without increasing the maximum total lean. Holding a direction still risks spilling. The circular rim model evaluates the combined liquid slope, including diagonal overflow.

The liquid is drawn as a tilted plane meeting the tapered cup interior, with a darker connected fill below it. Wall exposure and soft contact/ripple cues follow the measured slosh vector. Forward means toward the windshield/far rim; backward means toward the passenger/near rim. These cues do not alter forces, controls, coffee amount, spill thresholds or particle trajectories. The volume-rendering refinement has been manually playtested and approved; see [volume review notes](docs/liquid-volume-review.md) and [earlier readability notes](docs/slosh-readability-review.md).

The Counterbalance guide shows faded W/A/S/D keys beside the cup to prepare for scheduled disturbances, then brightens them when a brief corrective tap becomes beneficial. **PREPARE ONLY means wait; TAP TO BALANCE means tap, then release.** It forecasts actual liquid displacement/velocity and cup orientation through the known driving, turning and bump envelopes, including overlaps. It targets about 600 ms of notice before force onset when the scheduler reveals the event in time; later routes and chains provide much less notice. It never changes event timing or consumes randomness to guess unrevealed events. Near equilibrium it hides unless a known disturbance warrants preparation. Toggle it in Settings or during gameplay; `coffee-counterbalance-v01` stores only this preference (`on`/`off`), separately from progress. See [timing measurements and forecast limits](docs/counterbalance-review.md).

Turns run alongside driving events, with radius and frequency configured per route. The Final Delivery retains the original campus route's tight turns and event timing. The monitor shows both slosh angles, both accelerations, effective turning radius and signed yaw rate. See [the turning model and validation notes](docs/lateral-turning-review.md).

Exterior scenery follows the simulated jeepney velocity at the fixed 120 Hz timestep, so full throttle speeds up the scenery and braking slows it down. Gentle and Minimal retain their existing scrolling scales; Still stops scenery movement. Potholes produce a small, damped exterior movement using the existing vertical acceleration, separately from the interior's camera shake. This presentation state lives in the renderer and never feeds back into gameplay. The renderer stops scrolling at zero velocity; normal gameplay keeps its existing minimum speed of 3 m/s.

Active full-throttle events target 1.9 times the cruising visual rate at the same vehicle velocity; braking targets 0.45 times. The visual gain is eased, with a 0.1 s response time and a gentler return to cruising. Warnings do not activate the gain. Scrolling stays continuous, with comfort caps of approximately 78 canvas pixels/s in Gentle and 28 in Minimal. Turns add bounded scenery panning and subtle cabin sway; Still freezes scenery offsets. These visual effects never feed back into physics. The [earlier scenery checkpoint measurements](docs/scenery-response-review.md) document the original visual gain tuning.

Routes 01 and 02 use `assets/route01-custom.png` and `assets/route02-custom.png`, scaled uniformly behind the jeepney windows with a narrow blended loop overlap created in memory. The supplied PNGs stay unchanged, with no additional scenery tint or mirroring. Route 02 depicts City Traffic in Buhangin, including its painted signage and billboard. The original `assets/street.jpg` and `assets/street-2.jpg` remain their respective fallbacks while a panorama is loading or if it cannot load. Highway Madness and The Final Delivery keep the original Route 05/06 artwork and lighting. Province and Mountain assets remain archived in the repository.

## Routes

| Route | Environment | Duration |
| --- | --- | ---: |
| 01 — The Neighborhood | Personalized Filipino neighborhood at dusk | 32 s |
| 02 — City Traffic | Urban blue hour | 38 s |
| 03 — Highway Madness | Nighttime expressway (original Route 05) | 48 s |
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
| `assets/` | Approved artwork, Route 01/02 custom panoramas and HUD metadata |
| `css/styles.css` | All styles, including responsive layout |
| `js/config.js` | Namespace, physical/model constants, motion modes and clamp helper |
| `js/state.js` | Shared state, preferences, save migration and progress persistence |
| `js/assets.js` | Base images, readiness and embedded HUD glyph metadata |
| `js/routes.js` | Four route parameters and matching artwork/lighting |
| `js/audio.js` | Procedural Web Audio soundscape and its separate random stream |
| `js/physics.js` | Driving/turn events, independent X/Z slosh, circular-rim overflow and droplets |
| `js/counterbalance.js` | Read-only tap forecasts, guide stability and its optional preference |
| `js/render.js` | Canvas scenery, cup/liquid geometry and raster HUD lettering |
| `js/endings.js` | Grade thresholds, precise campaign average, results and dialogue |
| `js/ui.js` | Menus, route buttons, settings, monitor and input wiring |
| `js/main.js` | Initialization, route reset and animation loop |
| `tools/` | Development-only browser, scenery and physics checks using Node built-ins |

Route-specific image creation stays with its route mapping. Droplet spawn positions still use the renderer's cup geometry, as in V0.7. Cross-file callbacks run after all scripts load. The HUD metadata remains embedded in JavaScript so local JSON loading is unnecessary. See [AGENTS.md](AGENTS.md) for invariants and [the refactor review](docs/refactor-review.md) for the inventory and validation evidence.

Optional development checks (Node 24 and Git; neither is needed to play):

```bash
node tools/turning-check.mjs
node tools/slosh-readability-check.mjs
node tools/counterbalance-check.mjs
node tools/predictive-guide-check.mjs
node tools/release-check.mjs
node tools/scenery-event-check.mjs
node tools/four-route-check.mjs
node tools/four-route-review.mjs
node tools/turning-review.mjs
node tools/render-smoke-check.mjs
node tools/liquid-volume-review.mjs
```

The physics check covers direction signs, independent and combined disturbances, circular-rim capacity, diagonal spilling, deterministic replay, frame-rate independence, numerical stability, controls, unchanged artwork and existing saves. It also compares the original longitudinal driving and pothole formulas after moving longitudinal acceleration to Z.

The readability check verifies opposite-wall exposure, liquid geometry signs and read-only drawing, then compares complete deterministic route runs with guide toggles and liquid drawing. Its optional `--baseline previous-render.js` argument compares against a saved earlier renderer. If an accompanying `hashes.json` exists, it also checks that the physical source files are byte-identical to that snapshot.

The counterbalance check retains isolated angular tests, stability and preference handling, simulated brief-tap play and deterministic route equivalence. The predictive guide check compares known force envelopes and forecast spills against real physics, measures faded/active timing and verifies active inputs help without extra predicted spill. An optional `--baseline <snapshot-directory>` on the counterbalance check verifies byte-identical physics and compares full route replays against pre-task guide/renderer/UI/main snapshots. These checks are automated, not human playtests.

The turning review uses an installed Chrome and an isolated temporary profile. It tests native desktop keyboard input and mobile multitouch across all four routes, inspects the monitor, checks looping with turning pan, and saves screenshots plus an offline review demo. It captures faded/active key cues and eight liquid directions, checks the cup mask against sprite-only reference pixels, and creates a side-by-side gallery. Pass a Chrome/Edge executable as the first argument if needed; `--baseline previous-render.js` adds matched-state before/after captures. The temporary demo independently schedules throttle, braking, turns, potholes and combinations, with adjustable notice and visible first-preview/first-active timing. Its Coffee-direction presets reset the cup and use matched test-force strengths without directly setting slosh. The default 1100 ms demo notice makes both phases easy to inspect; Natural events uses the unchanged game scheduler. These test controls exist only in the temporary copy.

The startup smoke check uses actual menu-button clicks over offline file access and a temporary localhost server. It records console/resource errors and screenshots of the menu and active gameplay. All browser artifacts stay in the printed temporary folders; no test reads your regular browser saves.

The release check exercises all natural driving/turn events, chains, overlaps and recovery on eight full seeded routes. It verifies that guide/audio processing preserves simulation state and the gameplay random stream, and checks active recommendation benefit, all ending/score thresholds, progress migration, Continue/Start and monitor refresh. The browser review also checks Chrome accessibility names, keyboard focus/navigation, control semantics, sound fades and naturally scheduled events on the native animation loop. See [release validation](docs/release-validation.md) for the approved physics/guide checkpoint and [volume review notes](docs/liquid-volume-review.md) for the manually approved rendering refinement.

The liquid volume review generates a temporary offline nine-direction comparison with fill/slosh/route controls, a before/after selector and in-game captures from actual force integration. It reuses the real renderer and artwork; diagnostic poses are confined to the temporary copy. Pass `--baseline previous-render.js` to compare a saved renderer, otherwise it uses the renderer in `HEAD`. All generated files stay in the printed temporary directory.

The scenery event check measures natural throttle/brake events across all four routes, two seeds and all three motion settings using the current four-directional correction policy. It verifies speed ratios, comfort caps and Still mode, and writes measurements only to a temporary folder.

The four-route check compares 48 complete seeded runs with pre-change main (`3f03310`), including all physical state, random calls, guide recommendations, scenery and delivered amounts. It verifies migration, unlocks, failed attempts, Continue/Start, campaign scoring and unchanged asset checksums. The four-route browser review verifies actual offline desktop/mobile gameplay, controls, migration through reload and all four endings. It writes screenshots and an HTML gallery to `.local-review/four-route-campaign/` using an isolated Chrome profile. Ending captures use fixed-score fixtures; route captures use the native animation loop. See [campaign validation](docs/four-route-campaign.md).

Earlier refactor, panorama (including `route02-panorama-check.mjs`) and scenery checkpoint tools remain in tools/ for historical comparisons with the six-route build. Their one-axis state/source-equality assertions target the previous physics and are not the regression oracle for this two-axis branch. The current commands above cover the updated mechanics. No packages or build step are required.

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

College Physics group project. Final member names and responsibilities should be filled in by the team based on actual contributions. The current visuals were created with AI image-generation assistance under the project's art direction; programming also used AI assistance. The HUD uses rasterized Hogfish DEMO lettering. Confirm typography licensing and review storefront branding before public distribution. No project license is asserted here; agree on one with the group before granting reuse rights.
