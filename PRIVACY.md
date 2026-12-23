[Strum Lab](README.md) / Privacy

# Your practice data

Your saved songs, bookmarks, self-reported lesson checks and practice history stay in the browser profile for the app's address. The Learning Library uses bundled original exercises and requires no local media, credentials or network service beyond loading the player. The site also serves an explicitly curated public song catalog. Takes use IndexedDB. The public player, a local copy and any previous address have separate stores. [Move your data](docs/PRACTICE.md#take-your-practice-with-you) before switching.

Recording and microphone analysis happen in the browser. The static app has no account sync or recording upload. The showcase page at the site root loads its two typefaces from Google Fonts, which sees your IP address; the player does not. Backups can contain chart text and practice results. Audio downloads contain the captured take.

The optional local server indexes files under `GUITAR_FOLDER`, which defaults to `~/Downloads/Guitar`. The SQLite index may contain filenames, subtitles and PDF text. The default location is `~/Library/Application Support/Strum Lab`. Set `STRUM_DATA` to use a different index location. Stop the server before removing an index and keep it bound to localhost.

Integrated chart lookup from the local server sends a submitted query or requested chart to chords-and-tabs.net. Opening an external search link sends the query to the selected provider. Those providers apply their own privacy policies.

Playable arrangement search and related practice suggestions run locally in the browser. Online song lookup sends the title or artist you submit to the public iTunes Search API for metadata. Chart sites receive your search terms when you open their links. The lookup does not attach local charts, recordings or practice data.

Importing a direct score link requests the file from its host in your browser. The host may see the requested URL and normal connection information such as your IP address. The request omits browser credentials and the referring page URL. It sends no chart text, recordings or practice data. Cross-origin access depends on the host. You can also download the score and import the file from your device.

## PDF song collections

The batch converter reads the selected PDF folder locally. It writes extracted text, generated song backups and a review report to a separate local directory. Optional OCR runs on the device. These private files remain separate from the public app, and the converter makes no network requests. The separately approved public collection is distributed as sanitized chart shards and searchable title/artist metadata. Searching those titles runs in the browser. Selecting a chart requests its shard from the same host; no personal library or search history is sent.

You can choose to keep the converted library in your own private GitHub repository. `scripts/library-upload.py` sends it there. The online player requests it from GitHub with the read-only access key you enter once. That key is stored unencrypted in the browser, like the library itself, so that later visits load without another step. It is sent only to GitHub and is left out of backups. **Remove library** deletes both.

The local player can read a converted backup over its private same-origin loopback server. Importing a personal library stores it in browser IndexedDB. Treat the backup and review folder as private.

Product screenshots published in the repository use bundled studies and synthetic data.
