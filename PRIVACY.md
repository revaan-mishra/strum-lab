# Privacy and storage

Songs and practice history live in browser storage. Recordings use IndexedDB. Clearing site data can remove them. Download your recordings separately from chart backups.

The optional server indexes files under GUITAR_FOLDER, defaulting to ~/Downloads/Guitar. The SQLite index can include filenames, subtitles and PDF text. Its default location is ~/Library/Application Support/Strum Lab. Set STRUM_DATA to isolate a separate installation. Stop the server before removing an unwanted index. Do not expose this server to a public network.

Microphone analysis runs locally. Online chart lookup passes a submitted query or selected chart to chords-and-tabs.net. External links open third-party sites. Shared feedback files can contain a recording and chart. Send only content you can share. Recipients retain downloaded copies.

The repository excludes private clips, captures and account configuration. The optional community schema requires an independent access-control review before deployment.
