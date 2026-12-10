# Retro 3D cup — isolated in-game art candidate

Historical candidate: the actual root `index.html` now defaults to [handless Retro 3D](handless-retro-cup.md). Original 2D remains available through its Cup button. The original isolated candidates are preserved for comparison.

This page records the initial candidate preserved at `retro-cup/playtest`. The newer [hand-contact and spill-readability revision](retro-cup-contact-depth.md) addresses manual feedback with layered occlusion and a shallower display. Its measured proportions and hand rig supersede the initial values below; physics remain unchanged in both versions.

Open `.local-review/retro-cup/playtest/index.html` directly in Chrome or Edge. Start normally and use **Cup: Retro 3D** in the header to switch to **Original 2D** at any time. Switching preserves the current attempt, keys, coffee, route clock and progress. No commit, push, merge or publication was performed.

At the time of this initial candidate, the normal repository `index.html` used the existing 2D renderer. All earlier uncommitted audio/assistance work was preserved. The supplied `.local-review/coffee-cup-3d-prototype.html` is unchanged, with its hash recorded in the candidate manifest.

## Comparison with the supplied prototype

The standalone Cup Lab contains a custom truncated-cone mesh, independent pitch and roll, an elevated orthographic camera, clipped liquid-plane geometry, a numerical fill-height solve, a wireframe ghost and WebGL/software renderers. These geometry/rendering ideas form the basis of the reusable renderer.

Its simulation is separate: predefined repeating forces in degrees, a ±35° per-axis input limit, 48°/s angle adjustment with release-to-maintain controls, liquid damping 5.4, initial visual fill 0.86 and an excess-height loss coefficient of 0.85. Its particles use new random calls. The game already has independent tilt/slosh axes, a fixed 120 Hz engine, dynamic event scheduling, combined input limits, different capacity/spill rules and validated campaign progression.

| Feature | Adoption in this candidate | Gameplay consequences |
| --- | --- | --- |
| True 3D cup and independent pitch/roll | Mesh transformed by existing `tiltX` and `tiltZ`, in radians | Presentation only |
| Visible depth and directional slosh | Plane cut through the inner frustum, driven by existing `amount`, `sloshX`, `sloshZ` and fill 0.87 | No new fluid integration or loss calculation |
| 3D target cup | Same mesh rings/transforms, using the existing assistance target/preview | Existing limits, feedback and advance-warning logic remain authoritative |
| Chunky spills | Existing droplets drawn as small faceted shapes with a visual lip offset | Same particles, lifetime, screen-space gravity, score and RNG |
| Angle maintained after key release | Not imported | Would intentionally change controls/tilt response and requires separate tuning |
| Longer sustained forces | Not imported from the standalone ride | Existing sustained-balance experiment can be compared separately |
| Prototype damping, fill, loss rule and random particle spawning | Not imported | Would change gameplay and save/score outcomes |

The 3D improvement can therefore be assessed separately from the prototype's different control feel. This build keeps the current recentering behavior. It does not automatically hold the ghost angle or countertilt the player.

## Art direction

- A **12-sided** tapered cup with a thick faceted lip, recessed inner wall and kraft sleeve. A typical full cup uses about **174 triangles**, including the liquid and rim.
- Warm paper, coffee and ink colors chosen to sit beside the painted hand/interior. Faces use simple directional lighting, with no PBR materials, specular sheen, smooth modern shading or bloom.
- A procedural **four-tile 64px texture atlas**, nearest-neighbor sampling, small worn-paper variations, a tiny coffee stamp and five-bit color quantization. The atlas uses deterministic integer noise; it never consumes gameplay randomness.
- Rendering at **450 × 253**, upscaled onto the existing 900 × 506 game canvas with smoothing disabled. Stable integer vertex snapping provides a crunchy silhouette without temporal jitter, wobble, scanline overlays or shaking the whole game.
- A faceted 3D wireframe ghost, using the same projection as the actual cup. Solid means current target; dashed means upcoming. Existing colors, textual feedback and circle/diamond angle tracks remain available. Standard and Immersive assistance behave as before.
- Chunky three-face droplets replace the oval presentation in 3D mode. They reuse the real engine's particle states.

The approved paintings and panorama files have not been edited, recolored or replaced. The painted hand is clipped in memory from the existing route sprite, reduced to a small display texture, and projected as a billboard through the cup's pitch/roll matrix. It is not a newly modeled hand. The cup is deliberately the first retro element; the entire game has not been restyled.

## Reusable integration

`js/cup3d.js` contains the renderer and geometry helpers. It accepts a plain presentation frame:

```js
{
  roll: tiltX, pitch: tiltZ,
  sloshX, sloshZ, amount, fill0: 0.87,
  bump: existingVisualBump
}
```

The renderer owns its mesh cache, atlas, GPU objects and software depth buffer. It has no inputs, animation loop, event generator, physics timestep, random stream or access to `CoffeeGame.state`. It uses real 3D transforms and depth testing with an orthographic camera, following the prototype's projection. Display dimensions are arbitrary visual units, not SI measurements.

`js/cup3d-bridge.js` is the candidate-only adapter. It reads current simulation/guidance values, draws the hand/ghost/particles, and owns the temporary view toggle. It does not persist a renderer preference or write simulation state. The original `cupPoint` remains untouched because physical droplet spawning reads it; visual offsets anchor those existing particles to the newly projected lip without changing their actual positions.

The builder copies the existing game into an ignored candidate folder, adds the two scripts, inserts the comparison button, and adds only three early-return hooks to the copied renderer: cup, ghost and droplets. A small candidate-only layout adjustment reserves the extra header/feedback space. Physics, input, audio, guidance, route data, endings, persistence and main-loop files are byte-identical to the source build. The generated `integration.patch` records the candidate HTML/renderer changes.

WebGL uses only local procedural texture bytes. It does not upload local-file images into GPU textures, avoiding that file-origin restriction. If WebGL cannot initialize or loses its context, the software 3D rasterizer takes over. If that renderer is also unavailable, the original 2D cup remains playable and the comparison button reports the fallback. The user can always select 2D. No package, CDN, module import, runtime fetch or server is required.

## Validation actually run

- Syntax and diff checks; protected-source hashes, all **29 current asset/data files**, and the original standalone prototype hash match their baselines.
- `retro-cup-check`: **144** finite geometry/volume cases covering both axes, combined tilt, steep slosh and low fill. Liquid vertices stay within the inner frustum and lie on the plane prescribed by the actual slosh angles. Empty and decreasing amounts change visible depth correctly.
- Node replay: **8 complete exact pairs / 41,528 fixed steps** against the source game, including view switching and presentation hooks. The test harness exercises the safe 2D fallback while geometry is tested directly.
- Real-browser replay: **8 complete exact 2D/3D pairs / 41,528 steps using WebGL**, with identical inputs, physical state, particles, RNG call counts, route completion, scores and unlocks. This exercises the actual 3D draw path and Beginner guidance.
- Offline Chromium desktop/mobile-emulation captures of upright, left/right, forward/back, diagonal, low-fill, original-2D and ghost views; real mouse/touch comparison controls and read-only drawing checks. Captures are inspected for appearance and readability.
- Explicit software rendering, WebGL context-loss recovery to software, and forced unavailability of both new backends falling back to the original 2D view. No console exceptions or missing resources.
- Existing `release-check` passes unchanged physics, all grades/endings, save migrations, Continue/Start, monitor refresh, natural events and guide/RNG isolation.
- Existing `four-route-review` passes against the candidate: actual offline desktop/mobile gameplay on all four routes, keyboard and multitouch, pause/retry, settings/monitor, migration/reload and all ending fixtures, with no console/resource errors.

The desktop software path measured approximately 11 ms per uncached draw in the isolated review. This is a development-machine measurement, not a mobile frame-rate promise. Real Android/iOS hardware, Safari, subjective comfort and gameplay preference remain manual checks.

Review evidence is at `.local-review/retro-cup/review-playtest/index.html` and `observations.json`. Native route captures are in the candidate's `.local-review/four-route-campaign/`. The browser tools use isolated profiles and do not touch regular browser saves. Static display fixtures and controlled replay input are test code only.

## Manual playtest

1. Open the candidate, start a route and switch between 2D and 3D during the same disturbance. Check how easily you judge angle, liquid direction and remaining depth. Existing WASD/arrows and touch controls apply; the standalone prototype's drag/angle-hold/Space-center controls are not added.
2. Compare roll, forward/back pitch and diagonals. Try low coffee, steep tilt, potholes, turning/braking and turning/throttle overlaps. Watch the cup grip, liquid/wall intersections and chunky spills.
3. Use Beginner for the 3D target, Standard for compact feedback and Immersive for an unobstructed cup. Compare dashed upcoming targets with solid current targets. Verify the target remains achievable and does not fight current instructions during chains.
4. Check all four route lighting contexts and custom panoramas. Judge the faceting, sleeve, paper texture, silhouette and pixel size together with the painted hand. Report any cut-off hand edge or cup/hand mismatch at extreme pitch before approving this hybrid approach.
5. Test pause/retry, sound, camera motion settings and view switching on desktop and actual phones. If performance is poor, compare the original 2D view. The software path can be forced with `?cupBackend=software` on the candidate URL; `?cupView=2d` starts directly in 2D.

## Follow-up integration plan

1. Approve the cup's silhouette, palette, texture scale, hand contact and liquid/ghost readability in this isolated candidate.
2. Keep the 3D renderer as a small read-only layer with the same protected interfaces. After approval, adopt the three rendering hooks and decide whether to retain a user-facing 2D fallback preference.
3. Compare control feel separately using the previously preserved sustained-balancing proposal. The same builder can take that source game as its second argument, so the cup art can remain identical during a tuning comparison. No new tuning was applied in this pass.
4. If the displayed taper is later made physically authoritative, deliberately calibrate capacity/volume against the existing model and replay expectations. The current numerical height solve maps amount to a visible frustum; it does not redefine the game's cylindrical capacity approximation or vertical-splash allowance.
5. Consider a properly modeled hand only after the cup direction is approved. The current painted billboard is reversible and preserves the supplied art, but extreme-angle grip quality needs human review.

Rebuild into a fresh candidate label from the repository root:

```text
node tools/build-retro-cup.mjs review-02
node tools/retro-cup-check.mjs .local-review/retro-cup/review-02
node tools/retro-cup-review.mjs .local-review/retro-cup/review-02 review-02
```

The builder refuses to overwrite candidates. The renderer is self-contained; the supplied standalone prototype is used for inspection/hash provenance when present, not as a runtime dependency. All work remains uncommitted for manual review.
