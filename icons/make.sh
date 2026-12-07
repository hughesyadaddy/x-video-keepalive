#!/bin/sh
# Builds the Showrunner icons from art.png (generated art, see gen.py + prompt-b.txt). Run from this folder.
# Crops the art's baked-in margin, applies a rounded-square mask, exports all sizes.
convert art.png -gravity center -crop 960x960+0+0 +repage -resize 1024x1024 crop.png
convert -size 1024x1024 xc:black -fill white -draw "roundrectangle 0,0 1023,1023 225,225" mask.png
convert crop.png mask.png -alpha off -compose CopyOpacity -composite icon-1024.png
for s in 16 32 48 128; do convert icon-1024.png -filter Lanczos -resize ${s}x${s} icon-${s}.png; done
rm -f crop.png mask.png
