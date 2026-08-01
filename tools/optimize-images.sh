#!/bin/sh
# Regenerate the web-ready images in images/ from full-resolution masters.
#
#   ./tools/optimize-images.sh <masters-dir>
#
# Screenshots are captured at 2992px wide; the widest they ever render is the
# 1200px container on a 2x display (~2080px), so 2400px is the useful ceiling.
# Each screenshot ships as a quantised PNG (fallback) plus a WebP (what every
# current browser actually downloads). The app icon renders at 96px at most,
# so it ships at 192px for @2x.
#
# Requires: sips (macOS), cwebp + pngquant (brew install webp pngquant).

set -eu

SRC="${1:?usage: optimize-images.sh <masters-dir>}"
OUT="$(dirname "$0")/../images"

SHOT_WIDTH=2400
ICON_WIDTH=192
WEBP_QUALITY=85

SHOTS="hero parsee-home services-menu lldb-xcode search filter focus-mode insights compare ask-ai"

for name in $SHOTS; do
  src="$SRC/$name.png"
  [ -f "$src" ] || { echo "missing master: $src" >&2; exit 1; }
  sips -Z "$SHOT_WIDTH" "$src" --out "$OUT/$name.png" >/dev/null
  pngquant --quality=65-90 --speed 1 --strip --force --output "$OUT/$name.png" "$OUT/$name.png"
  cwebp -quiet -q "$WEBP_QUALITY" -m 6 "$OUT/$name.png" -o "$OUT/$name.webp"
  printf '%-14s %s\n' "$name" "$(sips -g pixelWidth -g pixelHeight "$OUT/$name.png" | tr -s ' \n' ' ')"
done

# The icon is left unquantised — it is the brand mark, it is full of gradients
# that palette-band, and 192px of it is only ~30 KB anyway.
sips -Z "$ICON_WIDTH" "$SRC/parsee-icon.png" --out "$OUT/parsee-icon.png" >/dev/null

du -sh "$OUT"
