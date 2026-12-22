#!/bin/sh
# Re-create the PNG app icons from the SVG sources (macOS `sips`).
set -e
cd "$(dirname "$0")/.."
sips -s format png -z 192 192 scripts/icon-src/icon.svg --out public/icons/icon-192.png >/dev/null
sips -s format png -z 512 512 scripts/icon-src/icon.svg --out public/icons/icon-512.png >/dev/null
sips -s format png -z 180 180 scripts/icon-src/icon.svg --out public/icons/apple-touch-icon.png >/dev/null
sips -s format png -z 512 512 scripts/icon-src/maskable.svg --out public/icons/icon-maskable-512.png >/dev/null
sips -s format png -z 96 96 scripts/icon-src/badge.svg --out public/icons/badge-96.png >/dev/null
cp scripts/icon-src/icon.svg public/favicon.svg
echo "Icons written to public/icons"
