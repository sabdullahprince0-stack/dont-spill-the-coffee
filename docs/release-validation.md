# Lateral turning branch release validation

Final review date: 2026-11-29. The user manually playtested and approved the latest implementation, then authorized descriptive commits, a branch push and a pull request into `main`. Finalization added regression coverage and documentation; all production JavaScript, HTML and CSS remain byte-identical to the manually approved snapshot. No additional gameplay, physics tuning, controls, artwork or scenery changes were introduced during finalization.

## Reviewed scope

- Independent X/Z liquid and cup state; longitudinal acceleration/braking; independently scheduled signed-curvature turns; shared circular-rim overflow; normalized four-directional keyboard/pointer input.
- Directional liquid boundary, exposed opposite wall, meniscus/ripples and front/back spill layering, using the existing images and cup mask.
- Predictive faded preparation and bright active corrections from scheduled forces and current liquid/cup state, with diagonal advice, benefit/spill gates, equilibrium hiding, stability and a saved opt-out.
- Monitor units, both accelerations/slosh angles, effective radius and yaw; existing sound events follow the longitudinal axis and independent bump overlay.

Reviewed the full tracked diff and all new source/test/documentation files against the branch base `c3bca23`. Original route durations and driving parameters, G/W/H/fill, input response, speed bounds, scoring/endings and existing save formats are preserved. New turning/circular-cup behavior is the approved branch scope rather than an equality claim against the old one-axis physics. All 24 artwork/data files match the base checksums, including the custom Route 01 panorama. No dependencies, bundler, module launch requirement or local JSON fetch was added.

## Checks run and results

All eight applicable suites passed on Node 24 and installed headless Chrome. All JavaScript files also passed `node --check`, entry paths exist, and `git diff --check` passed.

| Command | Result |
| --- | --- |
| `node tools/turning-check.mjs` | Correct axis/force signs, original longitudinal formulas, circular-rim symmetry and deep capacity, sustained-tilt risk, deterministic routes/motion equivalence, 20/30/60/120/144 FPS plus jitter, numerical stability, artwork and saves. |
| `node tools/slosh-readability-check.mjs` | Finite directional geometry, opposite-wall exposure, read-only drawing and 12 paired full routes with 62,652 identical steps. |
| `node tools/counterbalance-check.mjs --baseline <approved-snapshot>` | 1,152 isolated angular comparisons, preference/stability tests, successful simulated short-tap play, and 12 paired full routes with 62,652 identical steps versus approved guide/renderer/UI/main snapshots. |
| `node tools/predictive-guide-check.mjs` | 1,206 scheduled forecasts match real integration within 1e-11; 247 active tap checks improve oscillation without extra forecast spill, including 101 diagonal checks. Eleven controlled schedules provide 650 ms onset notice; shorter-notice limits are measured separately. |
| `node tools/release-check.mjs --baseline <approved-snapshot>` | Every production source hash matches the approved snapshot. Grade/pass boundaries, all four ending dialogues, precise campaign scores, failed-best preservation, old saves/migration, Continue/Start, reduced motion and 0.1 s monitor refresh pass. Twelve natural full-route pairs produce 62,652 identical steps, all four driving events, both turns, 62 chains, overlaps/recovery and 6,077 beneficial active-guide evaluations, with unchanged gameplay RNG despite guide/audio processing. |
| `node tools/scenery-event-check.mjs` | 36 natural route runs across two seeds and three motion settings retain throttle/brake visual speed ratios, comfort caps and Still behavior. The test input policy now uses both approved axes instead of the obsolete one-axis state. |
| `node tools/turning-review.mjs` | Offline production startup; Chrome accessibility names, keyboard entry, forward/reverse dialog focus trap and Escape restoration; named canvas/four controls; toggle semantics; blur/pause/restart; sound/motion controls and real audio fades. Native animation-loop natural driving/turning and both predictive phases observed. All six routes render on desktop/mobile emulation, including portrait/landscape, two-finger diagonals and independent release, 44 px targets, eight faded/bright key pairs, eight liquid directions, cavity mask clipping, monitor, scenery wrapping with turn pan and Still freeze. No console/resource errors. The temporary demo's native controls and timing reset also pass, with 650 ms measured notice. |
| `node tools/render-smoke-check.mjs` | Visible native menu/start/gameplay and all route images over offline `file://` and a temporary localhost server. Correct head/title parsing; no console errors or failed resources. |

The snapshot arguments refer to a temporary copy made before finalization; nothing from that copy is required to play or committed. Each command also runs without the optional snapshot argument on a normal checkout. Historical `refactor-check`, `browser-check`, `panorama-check` and `scenery-check` entry points retain old one-axis state or exact old-render comparisons; they are not current feature regression oracles. Their reusable VM harness remains used by the current suites. No historical equality failure is represented as a passing feature test.

The accessibility checks cover browser-exposed names/semantics, keyboard focus and controls, reduced motion and touch target sizing. Mobile results use Chrome device/touch emulation. These automated checks supplement the user's separate manual playtest; they are not claims of a physical-device or screen-reader certification.

## Forecast limits and repository hygiene

The guide cannot show 500–700 ms of notice for events not yet revealed by the scheduler. Ordinary driving notices are 345–720 ms across the current routes, and natural chains can provide approximately 242–452 ms. Existing useful corrections can take priority over a new preview. The guide never changes schedules or samples unrevealed random events; its short known-force forecast is not a guarantee against every future spill. See [counterbalance timing and limits](counterbalance-review.md).

Only production source, reusable test tools and documentation are included. Generated review copies, screenshots, browser profiles, measurements and baseline snapshots remain in OS temporary directories. No assets or raw font files are added, regenerated or replaced. Git staging uses an explicit file list so local review artifacts cannot be included accidentally. `main` is not modified or merged, and no force-push is used.
