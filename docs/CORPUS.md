[Strum Lab](../README.md) / PDF corpus

# Turn a PDF collection into playable studies

Your PDF collection can become a private, searchable song library. The converter works on your device. It never uploads a PDF, extracted page or arrangement.

## Convert the folder

If you have Python 3 and Poppler installed, open [`scripts/corpus-import.command`](../scripts/corpus-import.command) from Finder. It looks for `~/Downloads/Guitar Tabs Corpus`.

Or run the converter in Terminal from the repository root.

```sh
python3 scripts/corpus.py "$HOME/Downloads/Guitar Tabs Corpus"
```

Install Poppler with `brew install poppler` if needed. Use `--help` for output and optional local OCR settings. The original PDFs stay untouched. The default output is a sibling folder named **Guitar Tabs Corpus - Strum Lab Import**. Specify a fresh `--output` directory for a second run.

## Review and import

1. Open `report.json` to see the count of converted sketches, duplicates and files requiring review. The extracted text for every successfully extracted unique PDF is retained in `extracted/`.
2. Compare the sketches with the original PDFs. Check the title, frets, chords, tuning, capo, tempo, sections and repeat order.
3. Open [Strum Lab](https://revaan-mishra.github.io/strum-lab/) in your usual browser. Consider exporting your existing backup first to preserve it.
4. Choose **Settings → Merge backup** and select `Strum-Lab-Corpus.json`. Search Home or Songs by title. Existing saved songs remain in place and IDs prevent repeated imports from duplicating entries.

For a large library, use the local app (see [Setup](SETUP.md#run-the-optional-local-server)). Home and Songs search the converted corpus directly on disk, loading one arrangement when selected. The server finds the default converter output automatically. For a custom folder, point `STRUM_CORPUS` at its full `Strum-Lab-Corpus.json` file before starting the server.

For the online player, the numbered part files allow selective imports. The total browser storage limit still applies. If an import cannot fit, your existing songs stay intact.

## What the converter can read

| Source | Result |
| --- | --- |
| Text chord sheets and bracketed chords | Editable chord sequence |
| Complete, aligned six-string text tabs | Editable fretting/note sequence |
| Repeated PDFs and matching charts | Duplicate report |
| Scanned text with optional local OCR | Candidate sketch requiring close review |
| Staff notation, chord diagrams, complex tab symbols or ambiguous multi-song books | Retained text and review entry when a reliable chart cannot be produced |

All PDF-derived sequences carry the **Chord sketch** label. Existing BPM and capo metadata can be read when unambiguous. Timing and attack directions cannot be determined reliably from arbitrary PDF layout. Strum Lab uses editable practice beat lengths and a tempo placeholder when unspecified. The converter does not invent the original picking or strumming pattern.

For accurately timed parts, import a MusicXML or Guitar Pro file with written rhythm. For a sketch, use the song editor to enter the correct tempo and rhythm, compare it with your source, and practise in Studio.

Keep the source PDFs and all generated files private. [Privacy](../PRIVACY.md) · [Local setup](SETUP.md) · [Player’s guide](PRACTICE.md)
