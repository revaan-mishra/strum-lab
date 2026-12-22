#!/bin/bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
destination="https://github.com/revaan-mishra/strum-lab.git"
if [[ -e .git ]] && origin="$(git remote get-url origin 2>/dev/null)" && [[ "$origin" == "$destination" || "$origin" == "git@github.com:revaan-mishra/strum-lab.git" ]]; then
    printf 'Already connected to Strum Lab in %s\n' "$(pwd -P)"
    exit 0
fi
target="$(dirname -- "$(pwd -P)")/Strum-Lab"
if [[ -e "$target" || -L "$target" ]]; then
    printf 'Existing folder left untouched: %s\n' "$target" >&2
    exit 1
fi
git clone "$destination" "$target"
printf 'Cloned Strum Lab into %s\n' "$target"
