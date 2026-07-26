#!/usr/bin/env bash
# Guards against _archive/ (never-pushed prior drafts) leaking into the deployed site.
set -uo pipefail

cd "$(dirname "$0")/.."

fail=0

echo "Checking for _archive/ references in deployed pages..."
for page in index.html privacy.html; do
  if grep -inE '(href|src)[[:space:]]*=[[:space:]]*["'"'"'][^"'"'"']*_archive/' "$page"; then
    echo "FAIL: $page links into _archive/"
    fail=1
  fi
done
if [ "$fail" -eq 0 ]; then
  echo "OK: no _archive/ references in index.html or privacy.html"
fi

echo
echo "Checking that GitHub Pages won't serve _archive/..."
if [ -f .nojekyll ]; then
  echo "FAIL: .nojekyll is present. That disables GitHub Pages' default Jekyll build,"
  echo "      which is what excludes underscore-prefixed directories like _archive/ ---"
  echo "      without it, _archive/ would be served as-is."
  fail=1
else
  echo "OK: no .nojekyll file present, so GitHub Pages' default Jekyll build applies and"
  echo "    ignores underscore-prefixed directories (_archive/ is excluded from deploy)."
fi

exit "$fail"
