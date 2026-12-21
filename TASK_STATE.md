# Strum Lab Studio status

Studio is a separate repository with the original Strum Lab as its fetch-only upstream. The baseline is upstream commit `27df97c`. [Studio source](https://github.com/revaan-mishra/strum-lab-studio)

## Review against the enhancement plan

| Area | Implemented and checked in the previous build | Remaining |
| --- | --- | --- |
| Song timing | One score drives attacks, clicks, tab and hand cues. Tests cover the House 6/8 picked part, the full D–A pickup study, Ode to Joy at three speeds, 100 loop cycles, rests, ties and a MusicXML pickup with a tempo change. | Bundled arrangements are studies. Recording-level matching, comprehensive import fidelity and backing-track sync on physical hardware remain unverified. |
| Chord changes | Automated tests cover 58 named shapes, all 144 fretted single-note positions, F and B barres, Am–C anchors and selected continuous transitions. | A reachable pose does not establish comfort or anatomical realism. Evaluate the persistent instructions in practice at a range of tempos and on smaller displays. |
| Picking and visuals | The existing guitar and skinned hands are rendered in Three.js. Tests verify stroke direction and starting string for D, with sampled mesh contact checks for selected shapes. | Physical string contact and on-device motion quality still need real-world verification. The hands use procedural motion. |
| Finding songs | The deployed build offers iTunes title and artist lookup and links to external chart providers. The optional Python server offers integrated chart lookup and local library indexing. | The work in progress below adds playable search, related practice suggestions and direct score links. |
| Practice and data | Learn and Play Along share a score, transport and loop controls. Browser tests covered responsive layout, playback and rests, same-title arrangement export, backup restore and search recovery. Privacy and local server checks passed. | Test playback from a clean downloadable build. Backups remain per browser origin. Download recordings separately. |
| Hardware | Automated timing and pitch checks use the score and software clocks. | Measure the 60 FPS target and 50 ms audio–visual alignment on actual hardware. String noise, clipping and microphone performance need real recordings. Microphone input cannot identify finger placement. |

## Deployed baseline

- Chord changes now use a steady hold-and-place checklist and a static destination grip diagram. Continuous picking motion was checked with an automated regression.
- Lighting, the pickguard and picking inset were refined with the existing procedural hand rig. A rendered check showed the G shape and all six strings. Fingers still look stiff and the inset crops part of the wrist.
- Hosted song search uses iTunes title and artist metadata. The official endpoint returned HTTP 200 with cross-origin access. From a match, players can open an external chart provider or paste or import a score without an MP3. Integrated Chords & Tabs lookup uses the optional local server.
- The integrated build passed 106 automated tests, three local server checks, the privacy scan and the full Chromium UI suite, including chord and search regressions. Private deployment of this revision succeeded on 21 December 2026 (IST).

## Current private release

- Home and Songs now surface playable built-in and saved arrangements with title and artist search that tolerates accent differences and single-character edits in longer words. Related practice suggestions use shared chords, playing format and tempo. An iTunes match can lead to a playable arrangement by title and artist or to a chart provider search. iTunes supplies metadata only. Audio, timing and recording-level fidelity are unverified.
- Direct score links use the browser's score importer. They require a public HTTPS file URL and permission from the file host for cross-origin requests (CORS). Use a downloaded file when direct fetching is blocked.
- The 3D guitar has a radiused fretboard, crowned frets, slotted nut, inset markers, a compensated saddle and bridge pins. The fretting rig keeps the current wrist and finger pose when a chord change is interrupted, and the thumb opposes the fingers from behind the neck. Real-device performance, physical string contact and anatomical realism still require verification.
- Added traditional studies for Greensleeves, Amazing Grace and When the Saints Go Marching In, plus a capo-five chord sketch for Apocalypse with a suggested strum.
- The automated suite passed 115 tests, including direct score links, score timing and the hand rig. The three local server checks and the privacy scan passed. The browser workflow passed for typo-tolerant search, online result matching, chart import and practice. Private deployment succeeded. The standalone Chromium 3D review passed after removing redundant reduced-motion redraws. Earlier runs timed out at Pause.

Build with `npm ci` and `npm run build`. The optional Python server supports local indexing, integrated chart lookup and macOS text recognition. [Setup](docs/SETUP.md)

## Fretting rig refinement — 21 December 2026

- Kept the existing credited hand scan and instrument. Reworked fretting contact planning around the actual weighted fingertip surface, with more consistent positions within each fret and improved palm clearance from the neck. The animation preserves common finger placements when moving between chords, rather than lifting every finger.
- Measured the same G, D, Em, C and F grips against the previous Studio source (`9d5d9f6`). Across 17 intended fretted contacts, the count reaching the nominal rendered string radius improved from 8 to 17. One F-barre B-string centerline crossing remains. No settled palm/thumb neck-interior intrusion was detected by the sampled neck proxy. These are geometric estimates, not a measurement of string tension, audible notes or correct hand technique.
- The B-string contact during C ↔ F changes from a fingertip press to the side of the index finger. That handoff still momentarily releases, so this is not yet a fully planted barre transition. The scanned mesh retains its surface imperfections; no new anatomical model or motion capture was introduced. The next priority is a dedicated barre/side-contact solve and real-device visual and rhythm validation.
- Added automatic checks for assigned-finger contact, shared-finger transitions, neck clearance and severe surface deformation. The existing score, picking and practice workflow are unchanged by this revision.
- The all-144-position single-note diagnostic improved from 61/144 to 144/144 assigned skin surfaces within nominal string radius. The 41-frame transition samples reduced shared-tip drift from 0.572 to 0.003 scene units for G ↔ Em and from 0.542 to 0.005 for C ↔ F. The C ↔ F B1 handoff still has a maximum gap of approximately 0.295 scene units. Finger-axis proximity in G ↔ Em worsened, and the share of extremely compressed or stretched mesh edges rose slightly (0.699% to 0.741%, within the 1.25% regression guard). These checks do not establish absence of all skin-on-skin collisions.
- Final Node and TypeScript checks passed 126 tests. The three local-server tests and privacy scan passed.
- The largest sampled 1/40-phase joint step increased from 0.175 to 0.221 scene units. On the test host, median CPU grip preparation rose from 7.0 to 10.3 ms and moving one frame from 0.236 to 0.415 ms. These are software-only microbenchmarks. The existing 60 FPS goal is not yet verified on the Mac. The full Chromium layout and seven workflow scenarios passed on the final solver source after a clean build.

## Render and cue pass — 21 December 2026

- Added a procedural studio environment, filmic tone mapping, a higher-resolution shadow map and glossier skin shading. The picking-hand inset now frames the forearm, wrist, hand, pick and sound hole.
- Chord changes now show coloured finger dots, stay and move marks, and a diagram with arrows from each finger's current position. Strum direction and picked strings are icons. The original sentences remain for screen readers.
- Checked visually on G in desktop and 375 px views, and through the Node tests (126) and the Chromium suites. Frame rate, other chords' camera framing and the Home, Songs, Library and Progress screens are unchecked or unchanged.
