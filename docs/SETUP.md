# Strum Lab Studio setup

## Build the app

From the repository root, use Node 24 and npm.

```sh
npm ci
npm run build
```

Open **web/index.html** in a current desktop browser for offline use. Keep the whole `web/` directory together, including the scripts, assets and license files. WebGL availability affects the 3D display, and browser permissions affect microphone access.

For private online access, serve the same `web/` directory over HTTPS on an access-controlled static host. Browser storage belongs to that address. Export and import a backup when moving a chart collection between local and online copies.

## Run the optional local server

The server adds folder indexing, integrated online chart lookup and optional macOS text recognition. From the repository root on macOS or Linux, use Python 3.11 or newer.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 server.py --open
```

The server listens at [127.0.0.1:47821](http://127.0.0.1:47821/). Stop it with Ctrl+C. Use a separate port to run another checkout at the same time. A new port uses a separate browser store.

```sh
STRUM_PORT=47829 GUITAR_FOLDER="$PWD/my-lessons" STRUM_DATA="$PWD/.local" python3 server.py --open
```

For macOS text recognition, install the Xcode command line tools and run `swiftc Recognize.swift -o Recognize`.

## Check changes

```sh
npm run build
npm test
npm run check:privacy
npm run test:ui
npm run test:local
```

The UI suite uses local Chrome. For bundled Chromium run `npx playwright install chromium`, then use `BUNDLED_BROWSER=1 npm run test:ui`.

[Practice guide](PRACTICE.md) · [Privacy](../PRIVACY.md) · [Attribution](../THIRD_PARTY.md) · [Contributing](../CONTRIBUTING.md)
