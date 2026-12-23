[Strum Lab](../README.md) / Publishing

# Publishing Strum Lab

The [public player](https://revaan-mishra.github.io/strum-lab/play/) follows the `main` branch of [revaan-mishra/strum-lab](https://github.com/revaan-mishra/strum-lab). The [Pages workflow](../.github/workflows/pages.yml) installs dependencies, builds the application, checks privacy and deploys the contents of `web/`.

## Before merging

1. Run the [local checks](SETUP.md#check-changes) from a clean checkout. For hand motion changes, compare the [rig audit](RIG_AUDIT.md) with the previous commit.
2. Review the staged file list. Exclude private lessons, recordings, personal charts, raw PDF corpora and backups, private indexes, configuration and raw personal captures. The explicitly approved public catalog is packaged under `web/catalog/` and verified with `npm run test:catalog`. Product screenshots may show bundled studies and synthetic practice data. Check [credits](../THIRD_PARTY.md) for new assets.
3. Open a bundled song, check a loop and confirm a backup can be merged. Use synthetic data.
4. Update the [release notes](../CHANGELOG.md) and [known limits](../TASK_STATE.md).

## After merging

Check the [deployment run](https://github.com/revaan-mishra/strum-lab/actions/workflows/pages.yml). Verify Home, search, Studio and playback at the public address. If the build regresses, revert the offending commit and verify the replacement deployment. Preserve browser storage keys across releases.
