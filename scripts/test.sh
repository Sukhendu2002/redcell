#!/bin/sh
# Builds Red Cell and runs every check. Exits non-zero if anything fails.
# REDCELL_TARGET builds for another target, such as x86_64-unknown-linux-musl.
set -eu
cd "$(dirname "$0")/.."

if [ -z "${REDCELL_CHROME:-}" ]; then
  case "$(uname -s)" in
    Darwin) REDCELL_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ;;
    *) REDCELL_CHROME=$(command -v google-chrome || command -v chromium || true) ;;
  esac
fi
[ -x "$REDCELL_CHROME" ] || { echo "Chrome not found. Set REDCELL_CHROME to its path." >&2; exit 1; }
export REDCELL_CHROME

servers=""
out=$(mktemp)
trap 'kill $servers 2>/dev/null || true; rm -f "$out"' EXIT
trap 'exit 130' INT TERM

serve() {
  # curl exits with 7 only when nothing is listening.
  code=0
  curl -s -o /dev/null --max-time 2 "http://$2:$1/" || code=$?
  [ "$code" -eq 7 ] || { echo "Port $1 is already in use." >&2; exit 1; }
  python3 -m http.server "$1" --bind "$2" --directory tests/site >/dev/null 2>&1 &
  servers="$servers $!"
  tries=0
  until curl -fs -o /dev/null "http://$2:$1/nav.html"; do
    tries=$((tries + 1))
    [ "$tries" -lt 50 ] || { echo "The test server on $2:$1 didn't start." >&2; exit 1; }
    sleep 0.1
  done
}

blood pkg fetch
blood check
blood test
blood build redcell.main ${REDCELL_TARGET:+--target "$REDCELL_TARGET"} -o ./redcell

serve 8123 127.0.0.1
serve 8124 localhost
./redcell features http://127.0.0.1:8123 localhost:8124 >"$out"
cat "$out"
[ "$(grep -c '^PASS' "$out")" -eq 8 ]
node tests/mcp.mjs
node tests/login.mjs
node tests/exit.mjs
node tests/node.mjs
node tests/react.mjs
node tests/package.mjs
./redcell bench 1 >/dev/null
echo "PASS speed cases"
./redcell tabs 25 1 >"$out"
grep -q '"failed":0,' "$out" || { cat "$out"; exit 1; }
echo "PASS 25 tabs at once"
echo "All checks passed."
