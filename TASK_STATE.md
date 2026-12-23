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

## Browser-first Learning Library

The Library displays eight sequenced, playable lessons and eleven rhythm exercises with practical goals. Guided drills start with the metronome; the final complete song uses Play Along. Lesson checkmarks are manual, not an assessment of technique; they persist in the browser and are included in chart backup export and merge. Personal media is shown only when the optional local server actually returns files; the public player does not depend on that server. Personal song-library connection belongs in Settings, with no default repository tied to the site owner.

## Public song collection

The supplied curated library contains 2,053 arrangements across 921 distinct title-and-artist pairs and 1,008 source groups. Public files use a compressed search index and 20 compressed chart shards. All 2,053 charts are parsed by the score engine; 2,026 guitar arrangements are eligible for playback. The 27 bass parts are listed but disabled while their original register is unverified.

The library includes 1,946 timed-score records and 107 chord sketches. Some printed rhythms were fitted during PDF conversion. The parser validates timing, score shape and tuning; it cannot establish that a source transcription matches the recording. Artist and part names are preserved. Source filenames, import notes, private backups and PDF attachments are excluded from the public bundle.

The private PDF converter and private file import remain available for other collections.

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

The 23 December learning-library build passed 164 automated tests, four PDF corpus tests, four local-server tests, three packaging tests, and the privacy scan. Catalog validation parsed 1,418,051 events across all 2,053 arrangements and compiled their timing. Dedicated Chromium checks verify local search, grouped parts, bounded storage, lazy chart loading, reload, and download-failure recovery, including the actual catalog served under `/play/`. A dedicated hosted-browser regression also checks all 19 practice activities, keyboard playback, a 320 px layout, manual progress and backup merge, and real public catalog search. The learning flow makes no private or off-origin requests. Hardware frame rate, microphone accuracy and audio-to-display latency remain unverified.

Next priorities are barre contact, remaining finger collisions and measurements on real devices.
