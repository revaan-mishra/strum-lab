# Privacy and storage

Songs, bookmarks and practice history stay in the browser profile for the app's address. Takes use IndexedDB. The private online app and a local copy normally have separate stores. Back up charts and practice results in Settings and download recordings individually from Home before switching addresses or clearing browser data.

Recording and microphone analysis happen in the browser. The static app has no account sync or recording upload. Backups can contain chart text and practice results. Audio downloads contain the captured take.

The optional local server indexes files under `GUITAR_FOLDER`, which defaults to `~/Downloads/Guitar`. The SQLite index may contain filenames, subtitles and PDF text. The default location is `~/Library/Application Support/Strum Lab`. Set `STRUM_DATA` to use a different index location. Stop the server before removing an index and keep it bound to localhost.

Integrated chart lookup from the local server sends a submitted query or requested chart to chords-and-tabs.net. Opening an external search link sends the query to the selected provider. Those providers apply their own privacy policies.

Playable arrangement search and related practice suggestions run locally in the browser. Online song lookup sends the title or artist you submit to the public iTunes Search API for metadata. Chart sites receive your search terms when you open their links. The lookup does not attach local charts, recordings or practice data.

Importing a direct score link requests the file from its host in your browser. The host may see the requested URL and normal connection information such as your IP address. The request omits browser credentials and the referring page URL. It sends no chart text, recordings or practice data. Cross-origin access depends on the host. You can also download the score and import the file from your device.
