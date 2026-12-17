# Strum Lab

**I had 45 GB of guitar lessons on my Mac. What I wanted to practise was the half-second between G and D.**

![Strum Lab’s acoustic guitar with both hands in playing position](docs/instrument.png)

I’m [Revaan Mishra](https://github.com/revaan-mishra). I like the way a good game lets me replay a tricky stretch from a checkpoint. I wanted that same short trip from “I missed it” to “let me try again” with a guitar in my hands.

My guitar folder had 233 videos, 84 PDFs and a stack of backing tracks. When a chord change broke the rhythm, I wanted to hear those two chords again, see where my fingers needed to land and play the change until I could stay in time.

That’s the loop I built Strum Lab around.

**[Download the portable studio](https://github.com/revaan-mishra/strum-lab/releases/download/studio/Strum-Lab.zip)** · [First practice session](#play-the-change) · [Run locally](#run-locally) · [Practice guide](docs/PRACTICE.md) · [Design notes](docs/UX-REVIEW.md)

Unzip the download and open **index.html** in a desktop browser. Keep the folder together. You can play the starter songs without an account or installation.

## Play the change

1. On **Today**, open **Golden Hour**. The first four chords are **G → D → Em → C**.
2. Choose **Follow** to hear them at half speed. In **Loop & backing**, set the first event to **1** and the last to **2**.
3. Play G and D until the first strum of D lands on the beat. Turn off **Notes**, then **Hands**. Can you still make the change?
4. Bring back the whole progression. **Record** a pass and save it for comparison in **Progress**.

![Studio on D major, with lines from each sounding string to its pitch and a highlighted column of tablature](docs/chord.png)

## The smallest design decision took three attempts

I put numbers on the fingertips. They covered the exact contact point I was trying to teach. I took them away. Now I could see the hand, but I couldn’t tell what it was playing.

Look at the **G string** in the screenshot. One small movement has three different answers.

| What am I looking for? | Answer | Where to look |
| --- | --- | --- |
| Which finger? | **1** · index | Small circle beside the pitch |
| Where does it land? | **2** · second fret | Highlighted tab column |
| What should I hear? | **A** | Follow the line from the string |

The open D string gets a hollow ring. Low E and A say **Skip**. That leaves the fingertips visible while I’m learning the shape, and gives me a way to check the notes one at a time.

## What happens between practice sessions

![Today in Strum Lab](docs/today.png)

I built [PROS](https://github.com/revaan-mishra/pros-app) to track progress across skills. For guitar, the most useful record of progress is often something I can hear. **Progress** lets me put two takes of the same song side by side. **Today** gives me a place to start again.

**Songs** accepts written chords, tabs, Guitar Pro and MusicXML. With the local server running, **Learn** can search a folder of lessons and **Jam** can bring a backing track into practice. The [practice guide](docs/PRACTICE.md) covers imports, microphone setup and the limits of recognition.

## Inside the instrument

- [The timeline](engine.ts) uses 960 ticks per quarter note. The [player](app.tsx) uses musical position to coordinate sound, the highlighted tab and the guitar.
- [The hand animation](web/guitar-motion.js) poses a rigged, textured hand scan. The public build generates the movements procedurally. Private guitarist captures and course footage stay out of the repository.
- [The listening coach](web/coach.js) estimates pitch and timing. A microphone can hear an A in several places on the neck. The finger shown is a suggested way to play it. The app cannot verify which finger you used.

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
