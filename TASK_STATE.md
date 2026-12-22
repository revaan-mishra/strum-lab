[Strum Lab](README.md) / Project status

# What’s working

**[Play in the browser](https://revaan-mishra.github.io/strum-lab/play/)** · [Player’s guide](docs/PRACTICE.md) · [Implementation notes](docs/RIG_AUDIT.md)

The [Strum Lab repository](https://github.com/revaan-mishra/strum-lab) is the maintained source. The Pages workflow builds the player from `main`. Studio is the practice screen inside Strum Lab.

## Practice

| Area | What you can rely on | Where to check by ear |
| --- | --- | --- |
| Timing | One timeline drives the guide, tab and hand cues. Slowing down preserves written attacks. | Chord sketches use estimated timing. Backing tracks can drift. |
| Discovery | Title and artist search finds saved and included parts. Online results can lead to chart providers. | A matching recording title cannot establish a matching arrangement. |
| Hands | Suggested grips, finger numbers, change cues and a diagram guide the next move. | Some finger surfaces still overlap. Barre pressure and real technique need a player’s judgement. |
| Storage | Local charts, bookmarks and results can be exported and merged. | Audio needs a separate download. Browser storage is tied to the site and profile. |

## Private song corpus

The local PDF converter accepts recursive folders, extracts page text, groups compatible charts and reports duplicates, ambiguous notation and other items needing review. The actual Downloads corpus has not been accessible in the development workspace. Conversion yield, source accuracy, and the size of the resulting library remain to be measured with those files. The public repository contains only the tools and synthetic tests.

## Motion review · 22 December 2026

Comparison against the previous public build, `867821c`. We sampled every directed change among G, D, Em, C and F at 41 points each. Lower values indicate fewer intersections or smaller movements.

| Measurement | Previous | Current |
| --- | ---: | ---: |
| Samples with intersecting fingers | 381 / 820 | 135 / 820 |
| Settled chords with intersecting fingers | 31 / 58 | 22 / 58 |
| Largest joint step, scene units | 0.221 | 0.161 |
| Largest change between joint steps, scene units | 0.177 | 0.109 |
| 95th percentile change between steps | 0.0378 | 0.0392 |

The hand reaches 200 of 209 intended chord contacts and all 144 single-note positions within the rendered string radius. Nine barre contacts still fall short. The index briefly releases the B string during C to F. The hand uses a procedurally animated scan. [Reproduce the measurements](docs/RIG_AUDIT.md).

## Verification

The release build passed 152 automated tests, seven PDF corpus tests, four local-server checks, the privacy scan and Chromium layout and workflow checks, including chord instructions and quick chart import at 320 px. The corpus tests use synthetic PDFs and actual score parsing. The browser checks cover search, one-song corpus loading, backup merge and storage quota rollback. Hardware frame rate, microphone accuracy and audio-to-display latency remain unverified.

Next priorities are barre contact, remaining finger collisions and measurements on real devices.
