# Four-route campaign validation

The campaign follows The Neighborhood → City Traffic → Highway Madness → The Final Delivery. The feature branch starts at fetched main `3f03310`. The user approved the four-route campaign following manual playtesting. Branching routes are not implemented.

## Mapping and preserved behavior

| New slot | Original slot | Duration | Driving intensity | Bump intensity |
| --- | --- | ---: | ---: | ---: |
| 1 — The Neighborhood | 1 | 32 s | 2.8 | 0.45 |
| 2 — City Traffic | 2 | 38 s | 4.2 | 0.7 |
| 3 — Highway Madness | 5 | 48 s | 7 | 1.0 |
| 4 — The Final Delivery | 6 | 55 s | 8.2 | 2.1 |

`config.campaignSources` retains original zero-based IDs `[0, 1, 4, 5]`. Physics uses these IDs for the existing warning, event-gap and chaining formulas. Turn configuration, turn notice and random call order also remain equivalent. Reindexing the last two routes therefore does not make them easier. Potholes and rough-road events remain enabled.

All 25 tracked artwork/data files match the pre-change SHA-256 checksums, including archived Province and Mountain assets. The first two custom panoramas, later route images, tints and fallbacks retain their original mappings. No assets were regenerated, renamed or removed. The fixed timestep, liquid geometry, counterbalance code, controls, main loop, audio and scenery mechanics are preserved. The renderer's only source change is the accessible route-count label.

Route selection and Continue use four slots; results unlock only the next available slot on success. The fourth route triggers the campus arrival flow. Overall score averages four best successful deliveries with the original precision and S/A/B/C boundaries. All four approved dialogues are unchanged; F remains a failed route attempt. Start and failed attempts preserve successful records.

## Save migration

The new build writes `{unlocked, best}` to `coffee-delivery-v04`, avoiding ambiguity between short/incomplete six-route saves and new saves. The original `coffee-delivery-v03` and `coffee-delivery-v1` keys are never overwritten or removed.

| Original unlocked index | New unlocked index |
| ---: | ---: |
| 0 | 0 |
| 1 | 1 |
| 2 (Province) | 2 (Highway) |
| 3 (Mountain) | 2 (Highway) |
| 4 (Highway) | 2 (Highway) |
| 5 (Campus) | 3 (Final Delivery) |

Best results map from original slots `[0, 1, 4, 5]` without rounding. Removed-route scores never contribute to the ending. A valid four-route save takes precedence on reload. Incompatible v1 scores remain excluded as in the old migration, while its unlocks still carry over. Malformed JSON, invalid score values and unavailable storage are handled without stopping play.

Progress is local to the browser and launch location, as before. The new build imports old progress on first load; later progress earned separately in the six-route build does not replace an existing four-route save.

## Files changed

- Runtime: `js/config.js`, `js/routes.js`, `js/state.js`, `js/physics.js`, `js/endings.js`, `js/ui.js`, `js/render.js`.
- Documentation: `README.md`, `AGENTS.md`, this report. `.gitignore` excludes generated local review artifacts.
- New regression/review tools: `tools/four-route-check.mjs`, `tools/four-route-review.mjs`.
- Updated test harness and current checks: `tools/refactor-check.mjs`, `tools/turning-check.mjs`, `tools/slosh-readability-check.mjs`, `tools/counterbalance-check.mjs`, `tools/release-check.mjs`, `tools/scenery-event-check.mjs`, `tools/turning-review.mjs`, `tools/liquid-volume-review.mjs`.
- Generated evidence: `.local-review/four-route-campaign/` contains eight desktop/mobile gameplay screenshots, four ending screenshots, `gallery.html` and `observations.json`. These development artifacts remain local and are excluded from the commit and pull request.

## Checks run

| Command | Result |
| --- | --- |
| `node --check` for every script in `js/` and `tools/` | Passed |
| `git diff --check` | Passed |
| `node tools/four-route-check.mjs` | Passed migration, precedence/reload, malformed/blocked storage, v1, all unlocks, Start/Continue, retry, four-score average and preserved source/art checksums. 48 full baseline replay pairs, 249,168 identical fixed steps, two seeds, three motion modes, neutral/corrective inputs. Compares velocity, acceleration, time, tilt, slosh, spill, particles, events, RNG, guidance and scenery. |
| `node tools/release-check.mjs` | Passed grade boundaries, four exact dialogues, precise scores, save behavior and 0.1 s monitor refresh. Eight natural route pairs, 41,528 identical steps, all four event types, both turn directions, 43 chains and 3,920 beneficial active-guide evaluations. |
| `node tools/turning-check.mjs` | Passed axis signs, circular rim/diagonal overflow, pothole formulas, simultaneous controls, blur/pause, sustained tilt risk, stability and seeded correction passes on all routes. Fixed-step behavior matches at 20/30/60/120/144 FPS and jitter. |
| `node tools/slosh-readability-check.mjs` | Passed geometry and read-only drawing; eight complete replay pairs, 41,528 identical steps. |
| `node tools/counterbalance-check.mjs` | Passed 792 forecasts against real integration, cue stability/preferences, beneficial brief taps on all routes and 41,528 paired steps with guide toggles. |
| `node tools/predictive-guide-check.mjs` | Passed 1,206 scheduled forecasts and 247 beneficial recommendations, including diagonals, bumps and warning timing; no RNG use. |
| `node tools/scenery-event-check.mjs` | Passed natural event speed ratios, comfort caps and Still mode on four routes, two seeds and all motion settings. |
| `node tools/render-smoke-check.mjs` | Passed actual menu clicks and native gameplay over offline `file://` and localhost. All images/styles/scripts loaded, no console/resource errors. |
| `node tools/four-route-review.mjs` | Passed native desktop/mobile gameplay on every route, keyboard/multitouch, pause/retry, migration through reload, Start preservation, four ending flows, settings and monitor. No offline console/resource errors. |
| `node tools/turning-review.mjs` | Passed production controls/accessibility, Web Audio fades, native event/guide phases, eight displacement directions and cup clipping, all routes on desktop/mobile, landscape, loop boundaries with turning pan, Still mode and measured 650 ms preparation notice in the review fixture. No browser errors. |
| `node tools/liquid-volume-review.mjs` | Passed nine diagnostic directions and nine actual-force gameplay captures, low fill, route palettes and responsive comparison; no console/resource errors. |

The gameplay screenshots use the real offline game and native animation loop. Existing progress was seeded only in an isolated browser profile to make all routes selectable. Ending screenshots use fixed-score fixtures to exercise each approved dialogue. Desktop Route 1/2/3/4, mobile Route 4 and the S ending were visually inspected. Automated checks and image inspections are separate from the user's subsequent manual playtesting and approval of the four-route campaign.

Earlier six-route refactor/panorama checkpoint tools remain historical comparisons. The new campaign check pins its oracle to pre-change main rather than comparing against a changing working tree. No dependencies, build step or server requirement were added; direct `file://` launch remains supported.
