[Strum Lab](../README.md) / PDF collection

# Turn a folder of PDFs into a searchable song library

One command reads every PDF in a folder and writes a single library file. The app searches that library as you type, filters it, and opens any part in Studio. Conversion happens on your device. Conversion never uploads anything. Keep your own library private unless you explicitly choose to publish a curated collection.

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

**In the online player.** Open [Strum Lab](https://revaan-mishra.github.io/strum-lab/play/), go to **Settings → Choose library** and pick the `.json.gz` file. It is kept in that browser on that device. It is not uploaded, and it is not part of the chart backup. This is only for additional personal songs. The public songs and learning lessons do not require a library file or a private repository. To use a personal library on multiple browsers, you can optionally set up a private repository.

### Use it on any device

The website is public and has no login, so the library never goes on it. Keep the library in a **private** GitHub repository that only you can read, and let the player fetch it.

1. Upload the library with the [GitHub CLI](https://cli.github.com). `--create` makes a new repository private. The script sends the library only, not the PDFs or the report.

   ```sh
   python3 scripts/library-upload.py YOUR-NAME/strum-lab-library --create
   ```

2. Make a [fine-grained access token](https://github.com/settings/personal-access-tokens/new). Under **Repository access** choose **Only select repositories** and pick that one repository. Under **Permissions** add **Contents: Read-only**. Save the token in your password manager.
3. In the online player open **Settings → Connect a private GitHub library (optional)**, enter the token and choose **Connect library**.

That is needed once in each browser. From then on your songs are there whenever you open the player, and a new upload arrives on the next visit. The browser remembers the token, so connect only on devices you trust. **Settings → Remove library** clears the songs and the token from a browser. Deleting the token on GitHub stops every browser from fetching again, but not the copies they already hold.

## Public curated collection

The online player also includes Revaan Mishra’s curated public collection. It searches the 2,053 indexed arrangements automatically, without a file import or private repository connection. The public bundle contains only the selected chart data and discovery metadata. Source PDFs, original backup files and private data are excluded.

The public catalog can be rebuilt from an explicitly selected library with `python3 scripts/build-library.py <file>`. Run `npm run test:catalog` to validate every published chart and the shard hashes. Review the exact release scope before packaging any new data.

## Find a song

Search on Home or Songs. Songs also has filters for type, level, tuning and source, each showing how many songs it would leave. A song with several guitars lists each one as its own button.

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

Keep your source PDFs and personal library backups private. The repository rejects raw backup files; only the explicitly selected public collection is distributed as reviewed catalog assets. [Privacy](../PRIVACY.md) · [Local setup](SETUP.md) · [Player’s guide](PRACTICE.md)
