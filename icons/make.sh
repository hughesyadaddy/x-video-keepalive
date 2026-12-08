#!/bin/sh
# Redraws the small icons from icon-1024.png (rounded tile, opaque) with ImageMagick.
# icon-1024.png itself is the rendered logo.svg; keep it fully opaque or Chrome shows a broken box.
set -e
cd "$(dirname "$0")"
convert -size 1024x1024 xc:none -fill white -draw "roundrectangle 0,0 1023,1023 228,228" /tmp/pf-mask.png
convert icon-1024.png /tmp/pf-mask.png -alpha off -compose CopyOpacity -composite /tmp/pf-round.png
for n in 16 32 48 128; do convert /tmp/pf-round.png -filter Lanczos -resize ${n}x${n} PNG32:icon-$n.png; done
