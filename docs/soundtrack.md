# Soundtrack: local listening preview

Redistribution rights are **unconfirmed for all six recordings**. Filenames and
provider branding are not proof of a license. No recordings are included in Git;
do not force-add them, publish them, or include them in release archives until
the team has recorded approval for each recording below.

Place lawfully obtained preview copies in `assets/audio/jeepney/` with these exact names:

| Scene | Artist / exact filename | Source to verify | Rights status |
| --- | --- | --- | --- |
| Menu | massobeats - gingersweet (freetouse.com).mp3 | Free To Use; exact track page needed | Pending |
| Route 01 | tatamusic-classical-violin-strings-music-409393.mp3 | Exact original track page needed | Pending |
| Route 02 | pineapplemusic-new-vision-classical-171297.mp3 | Exact original track page needed | Pending |
| Route 03 | nickpanek-flamenco-meets-classical-252486.mp3 | Exact original track page needed | Pending |
| Route 04 | alex-morgan-flamenco-fire-537445.mp3 | Exact original track page needed | Pending |
| Campus / endings | Dagored - Still We Rise (freetouse.com).mp3 | Free To Use; exact track page needed | Pending |

For each recording, retain the source URL, download date, license text/version,
required attribution, permission for downloadable offline game redistribution,
commercial/public use conditions, and any permission for looping/fades. Replace
the provisional in-game credits with the required wording after review. No
license claims or author contributions are inferred from filenames.

The classic `js/music.js` script uses relative HTML media URLs and no network
services, fetch, modules, or new dependencies. Missing/unsupported files remain
silent without blocking gameplay. A fresh checkout is therefore silent until
approved local files are supplied. Menu, route and ending beds loop. Scene
crossfades last 1.2 seconds; retries restart the route track. Still We Rise starts
at the campus reveal and retains the same media element through results/dialogue.
Pause, hidden tabs and window blur preserve playback position. Browser autoplay
denials retry on the next pointer/key gesture. Music volume is independent of
effects volume, but the existing Sound off preference mutes both. The new
`coffee-bgm-volume-v1` key stores 0–100 (default 35); existing saves are unchanged.

Before merge, manually listen with headphones and speakers: menu loop seam;
each route start/retry; rapid navigation; warnings versus music; pause/resume;
campus reveal into results and all ending dialogue; both volume sliders including
0%; Sound off/on; mobile gesture unlock. Check quiet and loud passages at 100%
and adjust only music gain if warning clarity needs improvement. Automated media
playback checks cannot approve the subjective mix or the recording loop seams.

## Implementation checks

Focused Chromium automation (`node tools/background-music-review.mjs`) passed
with network disabled and `file://` launch: initial silence before interaction,
gesture-enabled playback of all six local recordings, scene fade cleanup,
pause/resume position, campus reveal and ending continuity, zero-volume mute,
saved volume after reload, synchronized Settings inputs, master Sound mute,
rapid scene/retry cleanup, and a deliberately missing file. Syntax checks passed
for all changed scripts, and `git diff --check` passed. No MP3 is Git tracked.
This is automated playback validation, not a human listening approval; full
gameplay regression suites were intentionally not run for this audio-only change.
