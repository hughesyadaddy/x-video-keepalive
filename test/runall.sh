#!/bin/bash
# Runs the headless suites that cover content.js / bridge.js and prints one line each.
cd "$(dirname "$0")"
CH=${CHROME:-/usr/bin/chromium}
for t in rules xguard media standalone youtube inputs xremount embed embedlink scrollkeep xform settings dsd bridge-orphan feed scrollbar; do
  case $t in
    embed|feed|scrollbar) args="../content.js $CH" ;;
    *) args="$CH" ;;
  esac
  out=$(timeout 150 node $t.js $args 2>&1 | tail -3 | tr '\n' ' ')
  echo "$t: ${out:0:180}"
done
