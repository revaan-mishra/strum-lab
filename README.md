![Strum Lab — Golden Hour, a guitar study at 84 BPM](docs/social.png)

# Strum Lab

**A guitar practice studio for the space between chords.**

A clean G and a clean D can still leave a gap in the music. Strum Lab lets you replay the change at half speed, trace each note on a 3D fretboard and hear whether the next chord lands on the beat.

[**Download the portable studio**](https://github.com/revaan-mishra/strum-lab/releases/download/studio/Strum-Lab.zip) · [Practice guide](docs/PRACTICE.md) · [Local setup](#run-locally) · [Release notes](CHANGELOG.md)

Unzip the download, keep the files together and open **index.html** in a desktop browser. The starter songs work offline without an account.

## Golden Hour · G → D → Em → C

Open **Golden Hour** from **Today**. Let the progression play once. On the second pass, listen for the lowest note of each chord.

**The first change starts in the picking hand.** G uses all six strings. For D, the downstroke starts two strings later, on the open D. Even with every fingertip in place, catching the low E can muddy the change.

![Studio paused on D major. The low E and A strings are marked Skip. The four sounding notes are D, A, F sharp and D.](docs/chord.png)

*The small numbers beside the notes identify fingers. The highlighted tab column shows frets. On the G string, finger 1 presses fret 2 to sound A.*

### A three-pass exercise

| Pass | In Studio | Listen for |
| --- | --- | --- |
| **Find the bass** | Choose **Follow**. In **Loop & backing**, repeat events **1–2**. Play only the lowest note of each chord. | Low G alternating with open D, with no pause between them. |
| **Bring in the chord** | Keep the loop running. Strum all six strings for G and the top four for D. | A clear F♯ on the thinnest string. A dull click can mean a neighbouring finger is touching it. |
| **Leave the loop** | Restore the whole song. Switch to **Perform** and record a pass. | Does the beat stay steady through D and into Em? |

**Progress** keeps takes of the same song together. Compare the first change in two recordings at the same tempo. A shorter silence before D is a useful sign of progress even when the speed hasn’t changed.

## Build a practice set

**Songs** accepts chord sheets, six-line tabs, Guitar Pro and MusicXML. Import a verse, check the timing and save the passage as a chart. The [import guide](docs/PRACTICE.md#bring-your-own-music) explains which details need a second look.

With the local server running, **Learn** indexes lessons and worksheets where they already live. **Jam** brings a backing track into the session. Try the same change against a drum groove, then return to **Today** for another session.

## Inside the instrument

[The timeline](engine.ts) divides each quarter note into 960 ticks. The [player](app.tsx) follows the same position for audio, moving tab and fretboard cues. Slowing the exercise gives the player more time between notes while keeping the pitches intact.

[The listening coach](web/coach.js) estimates pitch and timing. The same A can sound on the second fret of the G string or the seventh fret of the D string. The diagram shows a suggested fingering. Audio alone cannot confirm the position used.

The optional [hand demonstration](web/guitar-motion.js) uses a rigged scan and procedural movement. Private performance captures, lessons and recordings are excluded from this release.

## Run locally

Use Node 24, npm, Python 3.11 or newer and a current WebGL 2 browser. Run these commands from the repository root on macOS or Linux.

```sh
npm ci
npm run build
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 server.py --open
```

The server listens on [127.0.0.1:47821](http://127.0.0.1:47821/). Stop it with Ctrl+C. If another Strum Lab build is running, use a different port to keep your browser data separate.

```sh
STRUM_PORT=47829 GUITAR_FOLDER="$PWD/my-lessons" STRUM_DATA="$PWD/.local" python3 server.py --open
```

For a quick offline demo open **web/index.html** after building. Folder access, online chart lookup and the optional Mac text recognition helper need the server. Browser microphone support varies.

## Development

```sh
npm test
npm run check:privacy
npm run test:ui
```

The UI suite uses local Chrome. For bundled Chromium run `npx playwright install chromium` and set `BUNDLED_BROWSER=1`. Rebuild after editing TypeScript. No account or API key is required.

For optional macOS text recognition, run `swiftc Recognize.swift -o Recognize` with Xcode command line tools installed.

[Practice guide](docs/PRACTICE.md) · [Design review](docs/UX-REVIEW.md) · [Privacy](PRIVACY.md) · [Attribution](THIRD_PARTY.md) · [Contributing](CONTRIBUTING.md)

### Credits

The hands use [aduke’s photogrammetry scan](https://sketchfab.com/3d-models/hand-captured-with-diy-hand-scanner-a1893bc753ed4af4a18a3a5fedb20e43), cropped, mirrored, rigged and animated under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Full credits](web/CREDITS.txt) include the skeletal reference, guitar samples and wood texture.
