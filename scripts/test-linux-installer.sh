#!/usr/bin/env bash
set -euo pipefail

installer="$(dirname -- "${BASH_SOURCE[0]}")/install-linux.sh"
bash -n "$installer"
source "$installer"
node_bin=$(command -v node)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT

curl_https() {
  case "${*: -1}" in
    */releases/latest)
      printf '%s\n' '{"tag_name":"v2.0.0","draft":false,"prerelease":false}'
      ;;
    */releases\?per_page=100\&page=1)
      : > "$2"
      case "$fixture" in
        none) printf '%s\n' '[{"tag_name":"v2.0.0","draft":false,"prerelease":false}]' ;;
        unsafe) printf '%s\n' '[{"tag_name":"v2.1.0-rc/unsafe","draft":false,"prerelease":true,"published_at":"2026-09-01T00:00:00Z"}]' ;;
        *)
          printf 'Link: <https://api.github.com/repos/%s/releases?per_page=100&page=2>; rel="next"\r\n' "$repo" > "$2"
          cat <<'JSON'
[
  {"tag_name":"v3.0.0", "draft":false, "prerelease":false, "published_at":"2026-09-10T00:00:00Z"},
  {"tag_name":"v4.0.0-rc.1", "draft":true, "prerelease":true, "published_at":"2026-09-09T00:00:00Z"},
  {"tag_name":"v3.1.0-rc.1", "draft":false, "prerelease":true, "published_at":"2026-09-01T00:00:00Z"}
]
JSON
          ;;
      esac
      ;;
    */releases\?per_page=100\&page=2)
      [[ $fixture != api_error ]] || return 22
      : > "$2"
      printf '%s\n' '[{"tag_name":"v2.1.0-rc.2+build.7","draft":false,"prerelease":true,"published_at":"2026-09-08T00:00:00Z"}]'
      ;;
    *) return 1 ;;
  esac
}

expect_failure() {
  local message=$1 output
  shift
  if output=$("$@" 2>&1) || [[ $output != *"$message"* ]]; then
    printf 'Expected failure containing %s, got: %s\n' "$message" "$output" >&2
    exit 1
  fi
}

[[ $(bash "$installer" --help) == *--prerelease* ]]
expect_failure 'Usage:' bash "$installer" --unknown
expect_failure 'Usage:' bash "$installer" --prerelease extra
[[ $(resolve_release_tag stable) == v2.0.0 ]]
fixture=multiple
[[ $(resolve_release_tag prerelease) == v2.1.0-rc.2+build.7 ]]
fixture=none
expect_failure 'No published GitHub prerelease found.' resolve_release_tag prerelease
fixture=api_error
expect_failure 'Could not resolve the latest GitHub prerelease.' resolve_release_tag prerelease
fixture=unsafe
expect_failure 'Unexpected release tag:' resolve_release_tag prerelease
printf 'Linux installer release selection tests passed.\n'
