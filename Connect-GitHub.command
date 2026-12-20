#!/bin/bash
set -euo pipefail

cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export GH_HOST=github.com

destination="https://github.com/revaan-mishra/strum-lab-studio.git"
upstream="https://github.com/revaan-mishra/strum-lab.git"
target="$(dirname -- "$(pwd -P)")/Strum-Lab-Studio-GitHub"

if [[ -e "$target" || -L "$target" ]]; then
    printf 'The destination already exists: %s\n' "$target" >&2
    exit 1
fi

if command -v gh >/dev/null && gh auth status --hostname github.com >/dev/null 2>&1; then
    gh repo clone "$destination" "$target"
else
    git clone "$destination" "$target"
fi

git -C "$target" remote set-url origin "$destination"
git -C "$target" remote set-url --push origin "$destination"
if git -C "$target" remote get-url upstream >/dev/null 2>&1; then
    git -C "$target" remote set-url upstream "$upstream"
else
    git -C "$target" remote add upstream "$upstream"
fi
git -C "$target" remote set-url --push upstream disabled://upstream-push
printf '\nCloned Strum-Lab Studio into %s\n' "$target"
