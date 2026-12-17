# Strum Lab · Setup and development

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

[Practice guide](PRACTICE.md) · [Design review](UX-REVIEW.md) · [Privacy](../PRIVACY.md) · [Attribution](../THIRD_PARTY.md) · [Contributing](../CONTRIBUTING.md)

### Credits

The hands use [aduke’s photogrammetry scan](https://sketchfab.com/3d-models/hand-captured-with-diy-hand-scanner-a1893bc753ed4af4a18a3a5fedb20e43), cropped, mirrored, rigged and animated under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Full credits](../web/CREDITS.txt) include the skeletal reference, guitar samples and wood texture.

## Regenerate the showcase

After building, run `node scripts/showcase.cjs` with Chrome installed, then `python3 scripts/encode-showcase.py` with Pillow installed. The capture selects the bundled traditional study and Beethoven melody through Songs. It uses a fresh profile. The encoder times each frame to the score and creates static alternatives for reduced motion. The illustrated cover is a separate asset.
