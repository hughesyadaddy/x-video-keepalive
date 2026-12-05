#!/bin/sh
# Builds the Showrunner icons from scratch with ImageMagick. Run from this folder.
convert -size 1024x1024 gradient:'#6D28FF-#FF2E88' -rotate 35 -gravity center -crop 1024x1024+0+0 +repage grad.png
convert -size 1024x1024 xc:black -fill white -draw "roundrectangle 0,0 1023,1023 230,230" mask.png
convert grad.png mask.png -alpha off -compose CopyOpacity -composite bg.png
convert bg.png -fill none -stroke white -strokewidth 56 \
  -draw "stroke-linecap round stroke-linejoin round polyline 250,400 250,250 400,250" -draw "stroke-linecap round stroke-linejoin round polyline 624,250 774,250 774,400" \
  -draw "stroke-linecap round stroke-linejoin round polyline 774,624 774,774 624,774" -draw "stroke-linecap round stroke-linejoin round polyline 400,774 250,774 250,624" \
  -fill white -stroke white -strokewidth 40 -draw "polygon 435,385 435,639 665,512" icon-1024.png
for s in 16 32 48 128; do convert icon-1024.png -resize ${s}x${s} icon-${s}.png; done
rm -f grad.png mask.png bg.png
