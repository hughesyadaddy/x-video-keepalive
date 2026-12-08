#!/bin/bash
# Builds dist/playframe-<version>.zip containing only what Chrome needs.
set -e
cd "$(dirname "$0")/.."
V=$(node -p "require('./manifest.json').version")
OUT="dist/playframe-$V.zip"
mkdir -p dist
rm -f "$OUT"
zip -q -r "$OUT" manifest.json content.js bridge.js popup.html popup.js options.html options.js icons LICENSE -x '*.DS_Store'
echo "$OUT"
