# Phase 1 immersive jeepney audio — manual review candidate

Branch: `feat/immersive-jeepney-audio`, created from fetched `origin/main` at `2c4cb68` on November 30, 2026. No commit, push, merge or publication was performed. Human listening and comfort approval are pending.

## Implementation and asset review

Inspected all six prepared Ogg assets, the pack README, manifest and CREDITS. The [creator's listing](https://freesound.org/people/kevp888/sounds/832290/) confirms Kevin Luce / kevp888, CC BY 4.0, XY stereo, and recording near the rear of a jeepney in Batangas. Only `stopped-ambience` and `moving-ambience` are integrated. Their prepared bytes, sizes and SHA-256 hashes match the [runtime manifest](../assets/audio/jeepney/manifest.json). Real Chrome decodes both as stereo at 18.8 s and 11 s respectively; the channels contain different signals. No mono conversion, stereo panner or playback-rate change is applied to these recordings.

All six files pass Ogg page-boundary, Vorbis identification, byte count, channel count, sample rate and final-granule duration checks against the supplied manifest. The local audit is saved in `.local-review/immersive-jeepney-audio/pack-inspection.json`; inspecting container data does not constitute listening or license clearance.

The idle clip has an unresolved source-specific license. It remains in `.local-review/jeepney-audio-pack/`, along with the unverified mixed horn/acceleration excerpts and unused alternate bed. No pending-license audio is loaded, copied into runtime assets or attributed under the field recording's license. Traffic horns are synthesized instead. Field recordings can contain incidental speech and distant traffic; subjective listening is still required before approving their use.

`assets/audio/jeepney/*.js` wrap the two exact Ogg byte streams as base64 in ordered classic scripts. This adds approximately 675 KB of script data and avoids `fetch`, file-origin CORS and media-element routing restrictions. Web Audio decodes once after the existing Start/unmute gesture and runs two continuously looping sources. The supplied circular loop crossfades are already baked into the recordings. Missing data or an unsupported decoder keeps the procedural bed; no server, dependency, external request or new preference is needed. Browsers without Ogg decoding receive the procedural fallback.

`js/ambience.js` crossfades the stereo beds using an equal-power blend of speed / 14 m/s, clamped to 0–1, smoothed with a 0.22 s time constant (about 0.66 s to reach 95%). Stationary/moving gains compensate for the quieter stationary recording while retaining peak headroom. Gameplay retains its 3 m/s minimum, so normal braking approaches the stationary bed rather than stopping the simulated jeepney. The zero-speed mix is also checked with a presentation fixture.

`js/audio.js` keeps the original velocity/longitudinal-acceleration engine response, quietly underneath the diesel field recording. If recordings fail, the original synthesized engine and road levels remain available. Short off-centre dual-tone traffic horns fire once at active braking onset in Routes 2–4 above 5 m/s, with a seven-second cooldown. Warning intervals, throttle and potholes do not trigger these horns. Resuming the same event does not retrigger it. Horns are atmospheric surrounding traffic, not a new input or guide cue.

Loop gains fade on pause/menu/results, mute and visibility loss. A visibility listener also works when animation frames are suspended. Retry and route reset duck the bed briefly and fade/cancel old one-shots, including delayed rattles and ending notes. The same loops are reused. One-shot panners and sources disconnect when finished. Result notes keep the existing brief arrival/failure cue.

`js/immersion.js` reads existing acceleration and velocity into private camera state at the renderer's existing 120 Hz update. Gentle adds at most 1.1 canvas pixels horizontally, 2.5 vertically and 0.0015 radians of roll; engine vibration is under 0.14 px. Vertical motion combines a damped suspension response to existing pothole/rough-road acceleration with eased longitudinal passenger sway. Minimal scales these additions to 25%. Still clears and bypasses them, including any residual cabin roll. Pause freezes the view; retry resets it. Existing scenery scrolling, driving gain and tinting retain their parameters.

The camera transforms only the exterior and cabin. Cup drawing, `cupPoint`, liquid geometry, droplet coordinates, HUD and guide remain in their approved coordinate system. This matters because droplet spawning reads `cupPoint`. Nothing is written back into the simulation; no new randomness is consumed by the camera.

## Changes

- New: `js/ambience.js`, `js/immersion.js`, two encoded audio scripts plus `assets/audio/jeepney/CREDITS.md` and `manifest.json`.
- Updated: `js/audio.js` for mixing, lifecycle and horns; `js/render.js` for camera hooks; `index.html` for ordered script links; `js/ui.js` for audio attribution; one CSS declaration to wrap attribution URLs on mobile.
- Tests: added `tools/immersive-audio-check.mjs` and `tools/immersive-audio-review.mjs`. The shared test AudioParam mock now supports cancellation. The campaign test's original audio/source equality assertion was updated for this intentional audio feature; it still compares all control markup/styles after removing only the four explicit script links and credit URL wrapping, and retains its complete original physics/campaign replays.
- Documentation: README and this review note.

`config.js`, `state.js`, `assets.js`, `routes.js`, `physics.js`, `counterbalance.js`, `endings.js` and `main.js` have no source changes. All 25 existing artwork/data files match main's SHA-256 checksums. Asset filenames, campaign storage and all control bindings remain unchanged.

## Automated validation

Passed:

- JavaScript syntax checks, entry paths and `git diff --check`.
- Existing `turning-check`, `slosh-readability-check`, `counterbalance-check`, `predictive-guide-check`, `release-check`, `scenery-event-check` and `four-route-check` tools. These include frame-rate independence, sustained-tilt risk, short corrective taps, saves/migration, grade thresholds, ending text, guidance, motion modes and monitor values.
- Exact main comparison: **24 complete replay pairs / 124,584 identical fixed steps** against `2c4cb68`, across all four routes, two seeds and three motion modes with neutral/corrective input. Physics, two-axis liquid state, particles, timing, gameplay randomness, guidance, delivered amounts, saves and unlocks all match. The existing campaign test also passes **48 pairs / 249,168 steps** against its earlier campaign baseline.
- Existing `render-smoke-check`: real native menu/game startup over offline `file://` and localhost, no missing resources or console errors.
- Existing `four-route-review`: offline Chrome desktop/mobile emulation, native keyboard and multitouch, pause/retry, settings/monitor, migration/reload and all four ending fixtures; no console/resource errors.
- Existing `turning-review`: accessibility/focus, native controls, guidance, liquid masks/directions, combined events, all routes, portrait/landscape mobile emulation, scenery loops, Still and audio fades.
- Existing `liquid-volume-review`: nine synthetic directions, low fill and before/after comparison, plus nine actual-force gameplay captures; no console/resource errors.
- New `immersive-audio-review`: real click/touch unlock without an autoplay bypass, offline decoding and distinct stereo channels, zero/full-speed mix settling, actual engine AudioParams, pause/resume/mute/retry/route/final-ending fades, stable loop counts and readable mobile attribution. Corrupted decoder input and missing clip data fall back without unhandled errors.

Browser evidence: `.local-review/immersive-jeepney-audio/observations.json` and screenshots; campaign evidence remains in `.local-review/four-route-campaign/`. The turning review prints its temporary demo/screenshot directory. Browser tests use isolated profiles and never read regular browser saves. Test scripts use Node 24 and Git; playing does not require either.

Historical one-axis/six-route checkpoint tests remain documented as historical in README and are not suitable regression oracles for this four-route/two-axis build.

## Manual playtest

1. Double-click repository `index.html` in Chrome or Edge. Keep `assets`, `css` and `js` beside it. Use Start or Continue and headphones at a comfortable volume. Test once offline, then optionally via Live Server. Use an isolated browser profile if you want to leave your usual progress untouched.
2. Play all four routes. Listen for a continuous rear-passenger stereo space, natural engine response during acceleration/braking, smooth movement between beds and unobtrusive horns on active traffic braking. Listen across multiple 11 s / 18.8 s loop boundaries for clicks or conspicuously repeated voices/horns. Assess whether the mix masks warnings or spill sounds.
3. Pause/resume during a brake or bump; retry repeatedly; change routes; return to the menu; mute/unmute; switch tabs. Confirm fades, no stacked engine layers, no repeated horn on resuming the same event and no delayed rattle from the previous attempt. Check final arrival and each available ending dialogue.
4. Compare Gentle, Minimal and Still. Watch acceleration/braking, both turn directions, potholes, rough road and overlaps. Confirm motion feels subtle and the cup, guide and HUD remain legible. Still should add no vibration/sway/bounce. Report any discomfort before approving the feature.
5. Test actual Android Chrome and iPhone/iPad Safari if available: first-tap audio unlock, sound preference, multitouch, portrait/landscape, background/foreground and interrupted audio. Chrome's mobile emulation is covered; physical mobile hardware and Safari/WebKit were not available in this automated review. Unsupported Ogg browsers should keep procedural sound and normal gameplay.
6. Open menu Credits and check attribution remains readable and scrollable on a narrow screen. Confirm the licensed recording is acceptable by ear, especially incidental speech and repeated background traffic.

No subjective headphone listening, human gameplay or real-device comfort approval is claimed. The feature is ready for those checks, with all changes left uncommitted.
