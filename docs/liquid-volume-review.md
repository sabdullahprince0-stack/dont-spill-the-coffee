# Contained coffee volume rendering

This is a presentation-only refinement of the approved two-axis game. The previous coffee outline changed its radial reach, which could leave the impression of a separate oval floating inside the opening. The new renderer combines a sloped surface, wall contact and connected dark fill underneath it. The user has manually playtested and approved this visual refinement and authorized its commit, branch push and pull request.

## Geometry and appearance

`liquidGeometry()` reads the existing `sloshX`, `sloshZ`, velocities and `amount`. The tangent slosh vector determines plane direction. A bounded visual gain makes it legible without feeding any value back into simulation. Resting depth follows `1 - fill0 * amount`. Each point intersects the plane with a tapered interior; projected top/bottom sections are calibrated to the existing painted opening. The center stays fixed at matched fill. This is an art projection of a filled cup, not a second physical volume solver or a claim of calibrated fluid geometry.

The far contact curve defines where the original dry inner wall ends. A darker body continues below it to the occluding front wall; it is not a thin extrusion beneath a detached ellipse. The lighter free surface blends toward the dark foreground. The near inner lip exposes a small additional strip when the coffee retreats forward, making fore/aft direction distinguishable. Left/right and diagonal states use the same combined slosh vector.

The original coffee bitmap contributes low-opacity brush grain, transformed with the projected plane rather than used as a bright pasted oval. Subtle reflection, broken high-side meniscus and low-contrast ripples retain the painterly palette. Gentle/Minimal/Still retain reduced decorative ripple strength; Still stops decorative phase. All surface, body, texture and highlights remain under the original cavity clip. The hand, cup, rim and all image files are untouched.

Actual recent spills bring the high contact line to the existing rim point. The wet-rim cue is conditional on real spill state, not an event label. Particle generation, positions, velocities, life, size, layering and the physical `cupPoint()` projection are preserved.

## Review files and checks

`node tools/liquid-volume-review.mjs [--baseline previous-render.js]` creates a temporary offline review page with neutral, left, right, forward, backward and four diagonal poses side by side. It includes fill and slosh controls, all six route palettes, before/after comparison, and links to a playable game copy and nine in-game captures. Still poses are explicitly synthetic rendering diagnostics at matched magnitude/fill; the in-game screenshots integrate real driving/turn forces before freezing the resulting state. The comparison uses one document so `file://` works without iframe-origin flags, fetches, dependencies or a server.

The geometry check covers a fixed plane origin, low-fill depth, connected body, opposite-wall exposure, eight high-rim spill contacts, finite coordinates and read-only drawing. Twelve full paired routes against the saved renderer produced 62,652 identical simulation steps, including amount, events, random calls, spills, particle trajectories, completion and progression. Physics, configuration, controls, initialization, audio, endings and predictive-guide source files are byte-identical to the pre-refinement snapshot.

The turning/browser review checks native keyboard and touch controls, all six routes, desktop/mobile layouts, eight actual slosh directions, clipping against sprite-only pixels, natural driving and turning, predictive guidance, monitor, scenery loops, motion settings and sound fades. The startup smoke check covers native menus/gameplay and assets over offline `file://` and localhost. The physics suite also verifies original artwork checksums, frame-rate independence, direction signs, circular-rim capacity and sustained-tilt risk. These automated checks are distinct from the requested manual visual review.

Changed production code is limited to the liquid rendering functions in `js/render.js`. Tests, the temporary review generator and documentation describe and verify the change. Generated pages, screenshots, browser profiles and the baseline snapshot are kept in OS temporary directories.
