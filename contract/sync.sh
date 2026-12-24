#!/bin/sh
# Copie le contrat dans une app : sh contract/sync.sh modules/pricing
set -e
here=$(dirname "$0")
for app in "$@"; do
  mkdir -p "$app/atrium"
  cp "$here/frame.js" "$here/config.mjs" "$here/version.mjs" "$app/atrium/"
  cp "$here/pnpmfile.cjs" "$app/.pnpmfile.cjs"
done
