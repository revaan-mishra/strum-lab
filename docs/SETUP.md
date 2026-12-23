[Strum Lab](../README.md) / Setup

# Run Strum Lab locally

For a quick session, [open the browser player](https://revaan-mishra.github.io/strum-lab/play/). To keep an offline copy or work on the code, use the steps below.

## Build the app

Use Node.js 24, npm and Git. If you already have the repository, start with `npm ci` in its root.

```sh
git clone https://github.com/revaan-mishra/strum-lab.git
cd strum-lab
npm ci
npm run build
```

Open **web/index.html** in a current desktop browser for basic offline practice. To search the public collection locally, serve the directory over HTTP using the local server below or run `python3 -m http.server 8080 --directory web` and open http://127.0.0.1:8080/. Keep the whole `web/` directory together, including the scripts, assets and license files. WebGL availability affects the 3D display, and browser permissions affect microphone access.

Browser storage is separate across addresses and profiles. [Move your songs and results](PRACTICE.md#take-your-practice-with-you) before changing where you play.

## Run the optional local server

The hosted Learning Library and public song collection require no local server. The optional server adds personal media indexing, integrated online chart lookup and optional macOS text recognition. Personal media appears in Library only when the local server actually has resources. From the repository root on macOS or Linux, use Python 3.11 or newer.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 server.py --open
```

The server listens at [127.0.0.1:47821](http://127.0.0.1:47821/). Stop it with Ctrl+C. Set a different port or lesson folder with the following environment variables. A new port uses a separate browser store.

```sh
STRUM_PORT=47829 GUITAR_FOLDER="$PWD/my-lessons" STRUM_DATA="$PWD/.local" python3 server.py --open
```

For macOS text recognition, install the Xcode command line tools and run `swiftc Recognize.swift -o Recognize`.

## Convert a private PDF collection

Double-click [corpus-import.command](../scripts/corpus-import.command) in Finder, or run the converter from a terminal. It reads `~/Downloads/Guitar Tabs Corpus` by default.

```sh
python3 -m pip install pymupdf
python3 scripts/corpus.py
# Or specify another folder
python3 scripts/corpus.py "$HOME/Documents/My tabs" --output "$HOME/Documents/Strum Lab Import"
```

The PDFs stay as they are. The local server then finds the library by itself. For a different output folder, launch with `STRUM_CORPUS="$HOME/Documents/Strum Lab Import/Strum-Lab-Library.json.gz" python3 server.py --open`.

See the [PDF collection guide](CORPUS.md) for what can be converted and how to use the library in the online player.

## Check changes

```sh
npm run build
npm test
npm run check:privacy
npm run test:ui
npm run test:local
npm run test:corpus
npm run test:catalog
```

The UI suite uses local Chrome. For bundled Chromium run `npx playwright install chromium`, then use `BUNDLED_BROWSER=1 npm run test:ui`.

[Practice guide](PRACTICE.md) · [Privacy](../PRIVACY.md) · [Attribution](../THIRD_PARTY.md) · [Contributing](../CONTRIBUTING.md)
