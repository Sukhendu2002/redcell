#!/bin/sh
# Puts the npm package and the downloads in dist/. Give it a folder of programs named like
# redcell-linux-x64, or nothing to package only ./redcell for this computer.
set -eu
cd "$(dirname "$0")/.."

rm -rf dist
mkdir -p dist/package/bin
if [ $# -gt 0 ]; then
  cp "$1"/redcell-* dist/package/bin/
else
  cp redcell "dist/package/bin/redcell-$(node -p 'process.platform + "-" + process.arch')"
fi
chmod 755 dist/package/bin/*
cp node/package.json node/*.mjs README.md LICENSE THIRD-PARTY-NOTICES.md dist/package/

version=$(node -p 'require("./node/package.json").version')
for program in dist/package/bin/*; do
  name="redcell-$version-$(basename "$program" | cut -d- -f2-)"
  mkdir "dist/$name"
  cp "$program" "dist/$name/redcell"
  cp LICENSE THIRD-PARTY-NOTICES.md "dist/$name/"
  tar -czf "dist/$name.tar.gz" -C dist "$name"
  rm -r "dist/$name"
done
(cd dist && npm pack --silent ./package >/dev/null && mv "redcell-$version.tgz" "redcell-$version-npm.tgz" && rm -r package)
(cd dist && { sha256sum -- * 2>/dev/null || shasum -a 256 -- *; } >../SHA256SUMS && mv ../SHA256SUMS .)
ls -l dist
