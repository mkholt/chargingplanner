#!/usr/bin/env bash
# Run after building the frontend and proxy. Output the stable GitHub asset names.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

archive=chargecalculator-linux.tar.gz
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT

test -s dist/index.html
test -s proxy/dist/index.js
mkdir "$stage/dist" "$stage/web"
cp proxy/dist/index.js "$stage/dist/"
cp -R dist/. "$stage/web/"
cp LICENSE "$stage/"
printf '%s\n' '{"type":"module"}' > "$stage/package.json"
tar -czf "$archive" -C "$stage" dist web package.json LICENSE
sha256sum "$archive" > "$archive.sha256"
