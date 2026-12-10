# Retro cup: hand contact and spill readability

Historical candidate: the root game now uses a [handless Retro 3D cup](handless-retro-cup.md). The hand layering below is retained only in the earlier isolated candidate. The root keeps this revision's cup proportions and spill cues unchanged.

The new manual-review candidate is `.local-review/retro-cup/contact-depth-ready/index.html`. Retro 3D is selected initially; **Cup: Retro 3D / Original 2D** switches views without restarting the route. The earlier candidate at `.local-review/retro-cup/playtest/index.html` is preserved for comparison. Nothing is committed, pushed or merged.

## Hand integration

The previous implementation drew the entire clipped hand after the 3D cup. That gave every hand pixel foreground priority, irrespective of the cup wall or opening. At steep pitch, projecting the whole illustration as a rigid plane could also flatten or invert it.

The revised order is:

1. Painted rear palm/wrist behind the cup.
2. Opaque 3D cup, liquid and rim.
3. A small contact shadow, followed by the painted front thumb/fingers, clipped to visible exterior cup faces.

The front clip is built from the projected front-facing frustum walls, not a rectangle over the opening. It excludes the visible liquid opening. Skin that belongs behind the cup stays behind it, while the narrow foreground mask crosses the front wall to suggest a wrapping grip. Both masks reuse the original illustration in memory; no hand asset was edited or replaced.

A shared grip point attaches the two painted layers to the actual projected cup wall. Roll follows the cup, while wrist pitch eases toward ±0.48 radians using `0.48*tanh(pitch/0.48)`. This is deliberate visual articulation: the cup still renders its full authoritative pitch, but the flat hand painting does not turn inside out. The anchor compensates for the difference so the grip remains joined. The shadow stays on the cup wall, under the fingers, rather than floating over the background or coffee.

This remains an illustration-based grip, not a fully modeled anatomical hand. Top-down views naturally hide most of the fingers behind the cup. Its anatomical appearance and the mask edges still need human approval, especially during large diagonal corrections.

## Depth and spill cues

Only presentation proportions and shading changed:

| Display measurement | Previous Retro 3D | Revised |
| --- | ---: | ---: |
| Outer body height | 1.92 | 1.76 |
| Inner well depth | 1.85 | 1.48 |
| Rolled lip width | 0.083 | 0.118 |
| Full-cup display fraction | 0.87 | 0.915 |
| Upright full-cup gap below rim, at 900 × 506 | 21.27 px | 11.24 px |

Lengths are renderer units, not metres or new physical cup dimensions. The interior looks 20% shallower, the rolled lip is about 42% thicker, and the projected full-cup gap is about 47% smaller. Display fill is linear in the real amount: `amount * min(0.94, fill0 + 0.045)`. Empty remains empty; low and half amounts still display proportionally less coffee. The slosh angles and surface direction remain the engine's values.

An attached coffee-colored meniscus makes the surface/wall contact easier to see. It grows slightly toward the wave crest as the authoritative rim clearance decreases. The original isolated amber reflection was removed to keep attention on this connected contact edge.

The adapter reads the existing capacity calculation using the same surface slopes and vertical/momentum splash allowance as physics:

```text
splash = abs(ay)*3.2 + hypot(sloshVX, sloshVZ)*4
clearance = rimCapacity(tan(sloshX), tan(sloshZ), splash)
            - H*fill0*amount
danger = clamp(1 - clearance/16, 0, 1)
```

`danger` drives drawing only. A narrow coffee-colored contact patch appears at the high side of the rim as clearance runs out. A small exterior runnel appears only when the engine has actually spawned a recent spill. The existing chunky droplets now start visually at the outer lip; their stored positions, velocities, lives and random calls are unchanged. The zero-slope direction also matches the engine's forward-rim fallback.

These are restrained wetting/contact cues, without new artificial shaking, flashing warnings or additional spill particles. Vertical bumps can still cause real spills through the existing splash allowance. The display does not redefine cup capacity, coffee quantity or the spilling threshold.

## Scope and reviewability

The runtime revision is confined to `js/cup3d.js` and `js/cup3d-bridge.js`. The builder continues to generate an isolated candidate with the original 2D fallback. The normal game entry point and all authoritative gameplay files are unchanged by this pass.

An explicit patch against the preserved previous 3D candidate is at [renderer.patch](../experiments/retro-cup-contact-depth/renderer.patch). [Display measurements](../experiments/retro-cup-contact-depth/display-measurements.json) record the old/new values. The patch passes a read-only apply check against the old candidate; it has not been applied there.

Supporting changes are the expanded geometry/occlusion/browser checks, updated candidate defaults and `tools/retro-cup-contact-study.mjs` for measurements, patch and comparison-gallery generation. No dependency, external texture, font, server requirement, storage key, input binding, audio change or gameplay tuning was added. All approved assets remain byte-identical.

## Validation

- Syntax checks and `git diff --check` pass.
- 144 finite geometry/volume cases pass, including both axes, diagonals and low fill. The raised display mapping is monotonic and proportional to actual amount.
- 25 hand poses through ±1.05 radians pass: the painted-hand transform stays finite and never mirrors, its grip point stays attached, and the foreground clip excludes the visible opening.
- Physical-clearance sampling is read-only. Neutral full coffee does not signal danger; a near-rim wave does; low fill does not falsely show a full-cup hazard.
- Protected gameplay-source hashes, all 29 current asset/data hashes and the original standalone prototype hash match their baselines.
- Eight complete Node replay pairs / 41,528 fixed steps match the original game exactly, including particles, RNG calls, input, event state, completion, scores and unlocks.
- Eight complete real WebGL browser 2D/3D replay pairs / 41,528 fixed steps also match exactly, with guidance and actual rendering enabled.
- Offline desktop/mobile emulation covers ordinary and steep pitch/roll/diagonal poses, full/low fill, near-rim danger, real-engine spill onset, solid/upcoming ghost targets, the real mouse/touch comparison button and read-only rendering. No console exceptions or missing resources were observed.
- Software 3D, recovery from a lost WebGL context, and forced fallback to Original 2D pass. The software renderer measured about 11 ms per uncached draw on the development machine, not a promise for phone hardware.
- The existing release regression passes, covering natural events, grades/endings, progress migration, Continue/Start, monitor refresh and guide/RNG isolation. The existing four-route offline desktop/mobile browser review also passes against the final candidate, including native keyboard/multitouch, pause/retry, monitor/settings, migration/reload and ending fixtures, with no resource or console errors.

Real-device Safari/Android performance, subjective contact quality and spill tension still require manual playtesting. Automated geometry checks do not establish anatomical believability.

## Manual review

Open the candidate directly and compare it with the preserved previous 3D build in separate browser profiles if you want independent saves. Inspect the grip upright, in both tilt directions, on diagonals, and during continuous changes of direction. Check that the rear palm stays behind the cup, the thumb reads as wrapping the wall, and no skin appears on the coffee surface. Watch for seams at the front-mask boundary and abrupt wrist motion.

Compare full, half and low coffee. Look for clearer wall climb and a readable high-side lip contact before spilling. A real spill should visibly leave the rim without an early cosmetic drip being mistaken for lost coffee. Confirm the HUD amount changes at exactly the same point when switching to Original 2D.

Try potholes, braking/turn combinations, pause/retry, all routes and all camera motion/assistance settings. The ghost remains the same authoritative target projected through the new cup geometry. Check the real mobile viewport and touch controls, not just emulation.

The full gallery is `.local-review/retro-cup/review-contact-depth-ready/index.html`; the side-by-side old/new gallery is `comparison.html` in that directory. Observations and replay results are saved in its `observations.json`. Native route captures are under the candidate's own `.local-review/four-route-campaign/`.

Reproduce with a fresh candidate label:

```text
node tools/build-retro-cup.mjs contact-review-02
node tools/retro-cup-check.mjs .local-review/retro-cup/contact-review-02
node tools/retro-cup-review.mjs .local-review/retro-cup/contact-review-02 contact-review-02
node tools/retro-cup-contact-study.mjs .local-review/retro-cup/contact-review-02
```

The builder refuses to overwrite earlier candidates. Renderer changes remain separate from the previous sustained-balancing proposal; no physics or controls from that proposal were adopted here.
