#!/bin/bash
# Runs every headless suite that covers content.js / bridge.js, one line each, and exits non-zero on any failure.
# CHROME=/path/to/chrome overrides the browser. Needs node on PATH and `npm install` in test/.
cd "$(dirname "$0")"
CH=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
bad=0
node unit/conference.mjs >/dev/null && node unit/sites.mjs >/dev/null && unit_ok=ok || unit_ok=FAIL
echo "$unit_ok unit-conference"
[ "$unit_ok" = ok ] || bad=1
for t in features controls rules masteroff xguard media standalone youtube conference livemedia inputs xremount embed embedlink scrollkeep xform settings dsd bridge-orphan feed scrollbar mute embedpause embedptr multiframe embedkey autoplay embedscroll watchlayout embedexpand embedfocus regress; do
  case $t in
    embed|feed|scrollbar) out=$(timeout 150 node $t.js ../content.js "$CH" 2>&1 | tail -3 | tr '\n' ' ') ;;
    *) out=$(timeout 150 node $t.js "$CH" 2>&1 | tail -3 | tr '\n' ' ') ;;
  esac
  case "$out" in *FAIL*|*Error*|*threw*) bad=1; mark=FAIL ;; *) mark=ok ;; esac
  echo "$mark $t: ${out:0:160}"
done
exit $bad
