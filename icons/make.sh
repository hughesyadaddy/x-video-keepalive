#!/bin/sh
# Redraws every icon size from logo.svg with headless Chrome and sips (macOS).
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 \
  --screenshot="$PWD/icon-1024.png" --window-size=1024,1024 "file://$PWD/logo.svg" >/dev/null 2>&1
for n in 16 32 48 128; do sips -z $n $n icon-1024.png --out icon-$n.png >/dev/null; done
