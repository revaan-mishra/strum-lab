#!/bin/bash
# Keep conversion output private, outside the application folder.
cd -- "$(dirname -- "$0")/.." || exit 1
python3 scripts/corpus.py "$@"
result=$?
printf '\nPress Return to close.\n'
read -r _
exit "$result"
