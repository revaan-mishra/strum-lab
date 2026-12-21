![Strum Lab Studio — illustrated cover of a guitarist picking an acoustic guitar against a rising sun](docs/social.png)

<p align="center">
  <a href="https://revaan-mishra.github.io/strum-lab/"><img alt="Open Strum Lab" src="https://img.shields.io/badge/%E2%96%B6%20Open%20Strum%20Lab-f7ca92?style=for-the-badge&labelColor=1b201e&color=f7ca92" /></a>
  <a href="docs/PRACTICE.md"><img alt="Player's guide" src="https://img.shields.io/badge/Player's%20guide-2c423a?style=for-the-badge&labelColor=1b201e" /></a>
  <a href="docs/SETUP.md"><img alt="Run locally" src="https://img.shields.io/badge/Run%20locally-2c423a?style=for-the-badge&labelColor=1b201e" /></a>
</p>
<p align="center">
  <a href="CHANGELOG.md"><img alt="Release notes" src="https://img.shields.io/badge/Release%20notes-555?style=flat-square&labelColor=1b201e" /></a>
  <a href="TASK_STATE.md"><img alt="Project status" src="https://img.shields.io/badge/Project%20status-555?style=flat-square&labelColor=1b201e" /></a>
  <a href="THIRD_PARTY.md"><img alt="Credits" src="https://img.shields.io/badge/Credits-555?style=flat-square&labelColor=1b201e" /></a>
  <img alt="Runs in the browser" src="https://img.shields.io/badge/runs%20in-the%20browser-8fd3ff?style=flat-square&labelColor=1b201e" />
  <img alt="Three.js 3D" src="https://img.shields.io/badge/3D-Three.js-b6e7cf?style=flat-square&labelColor=1b201e" />
</p>

**Strum Lab Studio is a guitar practice studio built around the songs you want to play.** A 3D fretboard shows where the notes live. Moving tablature keeps time with the sound. Animated fretting and picking hands show how a change is played, and a recording of tonight’s performance can become the starting point for tomorrow’s practice.

**[Open it in your browser →](https://revaan-mishra.github.io/strum-lab/)** It runs entirely in the page, without an account, and keeps your practice history in that browser. An optional local server adds a searchable lesson library, backing tracks from your collection and online chart lookup.

## First session

1. In **Home**, open the featured study or choose another arrangement in **Songs**. Try *Golden Hour* for chord changes or *House of the Rising Sun* for 6/8 picking.
2. In **Studio**, choose **Learn** and press Play. Follow the tab, picking row and count. Adjust **Speed** or choose **Loop this change** for a short practice loop.
3. Switch to **Play Along** when you can keep time. Use **Record** to save a take, then play it back from **Practice history** on Home.

The included arrangements are teaching studies. Written parts follow their score, and chord sketches use estimated timing. Slowing down preserves the attacks. **Simplify** changes the part until you choose **Restore original**.

## House of the Rising Sun

*Traditional  ·  Chord arrangement  ·  92 BPM  ·  Steel string*

There’s a small piece of choreography in the first two chords. From A minor to C major, the index and middle fingers can stay exactly where they are. Only the ring finger needs to move. A moment later, the jump from D to F asks for a completely different grip.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/studio-still.png">
  <img src="docs/studio.gif" width="100%" alt="Studio plays Am, C, D and F. The fretboard marks each sounding string while the highlighted tab moves through the opening four bars.">
</picture>

*Four bars from the included study. [Still frame](docs/studio-still.png). The capture predates the latest hand and lighting revisions.*

Studio can loop just the D–F change, down to a fraction of the passage. A slower tempo leaves the guitar in tune. A hold-and-place checklist and a static diagram of the destination grip keep the next chord visible until it’s time to play from memory.

The playing view rotates from the player’s perspective to a front view or a full instrument. Left-handed orientation, optional animated hands, a flat string view and reduced motion let the same arrangement work at different levels of detail.

## A melody moves differently

*Ode to Joy  ·  Ludwig van Beethoven  ·  84 BPM*

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/melody-still.png">
  <img src="docs/melody.gif" width="100%" alt="The opening ten notes of Ode to Joy move along the high E string and cross to the B string.">
</picture>

The first two notes are both E. The finger position stays the same, but the string sounds twice. The moving column gives each attack its own place in time. A few beats later the melody crosses to a different string. [Still frame](docs/melody-still.png)

**One position, three pieces of information.** On the B string, the third fret sounds D. The tab carries the fret number, a fine line points to the pitch, and a separate marker suggests a finger. Pitch labels, contact points, finger numbers and a persistent Notes toggle keep the point of contact visible.

## Find a song

Search by title or artist from Home or Songs. Playable matches open built-in studies and saved arrangements in Studio. Recommendations suggest related arrangements based on shared chords, playing format and tempo.

**Search online** uses iTunes for title and artist metadata. Choose a match to refine searches on external chord and tab sites, or open any playable arrangement with the same title and artist. These matches use metadata alone and do not verify alignment to a recording. The optional local server also supports integrated Chords & Tabs lookup when the provider is reachable.

- **Written music** starts with chord names, ChordPro, six-line tabs, Guitar Pro or MusicXML. In **Paste or import a chart**, select **Save & play**, or use **Open score link** for a direct public HTTPS file. If the host blocks the request, download the score and use **Choose a file**. Audio is optional.
- **A recording** can become a backing track or an editable musical sketch. On an empty chart, Strum Lab estimates a pulse and suggests chords or melody from up to 90 seconds of audio.
- **A printed sheet** can become a private exercise. The optional Mac text reader extracts chord text from an image or selected PDF region. The player reviews the result before saving.

[Supported formats and import limits](docs/PRACTICE.md#bring-your-own-music)

## Two ways to practise

| Mode | What it does |
| --- | --- |
| **Learn** | Follows the tab, picking row and count, with speed and loop controls for a single change. |
| **Play Along** | Keeps the music moving, even through a missed note. |

Steel and nylon sounds, a metronome, adjustable loops and strum patterns give each arrangement a different feel. A chord can last three beats while the picking hand plays several strokes across it.

## A take worth coming back to

Four clicks count the player in. The guide guitar drops out. After the pass, **Progress** puts a recording beside its timing and pitch estimates. **Practise this part** brings a difficult passage straight back into Studio.

The most useful comparison is often two takes of the same song at the same tempo. Recordings from different songs are never compared. Microphone analysis runs locally. It can estimate what sounded and when. It cannot tell which finger played a note, and room noise or an audible backing track can affect the result.

![Today with House of the Rising Sun selected and the opening four chords visible](docs/today.png)

**Today** builds a 5, 15, 30 or 60-minute session around the current song. Recent misses and timing offsets help select a short loop. A warm-up leads into the change, the full arrangement, a rhythm pass and a fresh take.

## A library that plays along

Strum Lab grew out of a collection of **233 videos, 84 PDFs and 102 audio tracks**. A lesson on syncopation, its worksheet and a drum groove often belonged to the same practice session. They rarely lived in the same place.

**Learn** indexes a folder in place with the optional local server. A subtitle match can lead straight to the relevant moment in a video. PDF bookmarks preserve a useful diagram, and resume positions keep long courses manageable.

## Where the hands are going

The hands are a skinned 3D scan driven by a procedural fretting solver. They are the next big area of work: fingertip contact against the strings, neck clearance, anatomical joint limits and better skin deformation around the knuckles and thumb. See [Project status](TASK_STATE.md) for the current state and known limits.

## Private by default

Charts and practice history live in browser storage. Audio takes can be downloaded separately. Personal lessons, recordings and private motion captures stay out of the repository. Online accounts and hosted sharing are not part of this build. The cover is an illustration, and the previews use frames captured from Studio during playback.

---

**Strum Lab** · A guitar project by [Revaan Mishra](https://github.com/revaan-mishra)

[Setup and development](docs/SETUP.md) · [Design decisions](docs/UX-REVIEW.md) · [Privacy](PRIVACY.md) · [Asset credits](THIRD_PARTY.md) · [Contributing](CONTRIBUTING.md)
