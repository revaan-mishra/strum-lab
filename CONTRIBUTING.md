[Strum Lab](README.md) / Contributing

# Contributing to Strum Lab

Work from the [main repository](https://github.com/revaan-mishra/strum-lab). Start with a specific practice problem and include a short example using a built-in study or a synthetic chart.

| Area | Start with |
| --- | --- |
| Navigation and songs | [Home](app.tsx), [search](Search.tsx), [matching](discovery.ts) |
| Timing and playback | [Score](engine.ts), [scheduler](performance.ts), [playback tests](tests/performance.cjs) |
| Chord coaching | [Studio](Studio.tsx), [hand motion](web/guitar-motion.js), [3D view](web/neck.js) |
| PDF corpus conversion | [Converter](scripts/corpus.py), [tests](tests/corpus.py) |
| Optional local features | [Server](server.py), [local tests](tests/local.py) |

Run the [build and checks](docs/SETUP.md#check-changes). For a visible change, follow the [practice session review](docs/UX-REVIEW.md). For hand changes, include [before and after measurements](docs/RIG_AUDIT.md).

Keep the offline player usable. Exclude generated bundles, private charts, recordings, course files, converted PDF libraries and local paths. Product screenshots must use bundled studies or synthetic data. Report security concerns [privately](SECURITY.md).

[Publication checklist](docs/RELEASE.md) · [Credits](THIRD_PARTY.md)
