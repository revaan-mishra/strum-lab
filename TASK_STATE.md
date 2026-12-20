# Strum Lab Studio project status

This workspace starts from verified upstream source [revaan-mishra/strum-lab at 27df97c](https://github.com/revaan-mishra/strum-lab/tree/27df97c).

## Current workflow

- Home provides the current study, shortcuts for change practice, rhythm and warm-ups, and recent practice history.
- Songs lists arrangements and opens the chart editor. Studio offers **Learn** and **Play Along** with a common score, transport and loop controls. Library contains the optional local file index.
- One timeline drives the attacks, picking order, mutes, guide guitar, clicks, count and tab. Playback speed and rhythm simplification are independent.
- Songs, bookmarks and practice results are stored per browser origin. Settings can merge backups from a previous copy. Download takes separately before switching origins.

## Build and access

The [private online Studio](https://strum-lab-studio.codenamehunterr.chatgpt.site) is deployed with owner-only access. The original Git remote was used only to fetch the upstream source.

Run `npm ci` and `npm run build` to generate `web/app.js`. Use the complete `web/` directory for offline or private static use. The optional Python server runs locally and handles folder indexing, integrated chart lookup and macOS text recognition. See [Setup](docs/SETUP.md) for commands.

## Limits

Bundled arrangements are teaching studies. A recording comparison requires a specific reference recording and guitar part. A local backing file uses a separate media clock and can drift. Score imports may need corrections for repeats, tuning and articulation.

Real-device microphone performance, frame rate and physical audio alignment remain unverified. The 60 FPS and 50 ms alignment targets require measurements on actual hardware. Geometric hand checks sample a subset of poses, so finger surfaces can still intersect or float.
