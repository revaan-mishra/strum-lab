[Strum Lab](../README.md) / PDF collection

# Turn a folder of PDFs into a searchable song library

One command reads every PDF in a folder and writes a single library file. The app searches that library as you type, filters it, and opens any part in Studio. Everything happens on your device: no PDF, page or arrangement is uploaded.

## Convert the folder

You need Python 3 and PyMuPDF (`python3 -m pip install pymupdf`). Then open [`scripts/corpus-import.command`](../scripts/corpus-import.command) from Finder, or run the converter from the repository root.

```sh
python3 scripts/corpus.py
```

It reads `~/Downloads/Guitar Tabs Corpus` unless you name another folder, and takes about three minutes for 1,000 PDFs. The PDFs are never changed. The result is a sibling folder named **Guitar Tabs Corpus - Strum Lab Import** with two files:

- `Strum-Lab-Library.json.gz` holds the songs. Running the converter again replaces it.
- `report.json` lists every PDF: what was read, what was a repeat, and why anything was left out.

## Open the library

**On your computer.** Run `python3 server.py --open`. The app finds the library by itself. For another location, set `STRUM_CORPUS` to the full path of the `.json.gz` file.

**In the online player.** Open [Strum Lab](https://revaan-mishra.github.io/strum-lab/), go to **Settings → Choose library** and pick the `.json.gz` file. It is kept in that browser on that device. It is not uploaded, and it is not part of the chart backup. Repeat this once in each browser you use.

Then search on Home or Songs. Songs also has filters for type, level, tuning and source, each showing how many songs it would leave. A song with several guitars lists each one as its own button.

## What it can read

| Source | Result |
| --- | --- |
| Typeset tab with rhythm marks | Frets, note lengths, bars, repeats, tuning, capo, tempo, chord names, bends, slides, legato, palm mutes. Each guitar becomes a part |
| Rhythm slashes with chord diagrams | A strummed rhythm part that uses the printed shapes |
| Chord names typed over lyrics | Chord order and sections with a suggested strum. Lyrics are not copied |
| Scanned chord songbook (macOS) | One chord chart per song page, with a suggested strum and tempo |
| Guitar Pro and PowerTab files | Not PDFs, so not converted. Open Guitar Pro files one at a time from **Add song** |

A bar is exact when its printed note lengths add up to the time signature. Other bars are fitted to the bar, and the song’s notes say how many. Scanned songbooks and chord sheets print no rhythm, so treat their strum and tempo as a starting point. Read a chart beside its PDF before relying on it.

To check a library with the app’s own parser:

```sh
node scripts/check-library.cjs "$HOME/Downloads/Guitar Tabs Corpus - Strum Lab Import/Strum-Lab-Library.json.gz"
```

Keep the PDFs and the library private. Most published tabs are copyrighted, so the repository ignores these files and `npm run check:privacy` rejects them. [Privacy](../PRIVACY.md) · [Local setup](SETUP.md) · [Player’s guide](PRACTICE.md)
