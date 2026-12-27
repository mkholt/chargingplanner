#!/usr/bin/env bash
# Smoke-test the extracted archive, without npm dependencies or a systemd host.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
archive=chargecalculator-linux.tar.gz
sha256sum -c "$archive.sha256"
stage=$(mktemp -d)
pid=
cleanup() {
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  rm -rf -- "$stage"
}
trap cleanup EXIT

tar -xzf "$archive" -C "$stage"
node -e 'console.log(JSON.stringify({current:"test",keys:{test:require("node:crypto").randomBytes(32).toString("base64")}}))' > "$stage/secrets"
port=${CHARGINGPLANNER_TEST_PORT:-18080}
HOST=127.0.0.1 PORT="$port" TOKEN_SECRETS_FILE="$stage/secrets" node "$stage/dist/index.js" --with-frontend > "$stage/server.log" 2>&1 &
pid=$!
base="http://127.0.0.1:$port"
for ((attempt=0; attempt<50; attempt++)); do
  if grep -q 'chargingplanner listening' "$stage/server.log"; then break; fi
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  sleep 0.1
done
if ! grep -q 'chargingplanner listening' "$stage/server.log"; then
  cat "$stage/server.log" >&2
  exit 1
fi
[[ $(curl -fsS "$base/api/vehicle/healthz") == '{"status":"ok"}' ]]
curl -fsS "$base/" > "$stage/served.html"
cmp "$stage/served.html" "$stage/web/index.html"
curl -fsSI "$base/sw.js" >/dev/null
