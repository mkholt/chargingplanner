#!/usr/bin/env bash
# Install or update the combined Charging Planner release on a systemd host.
repo=mkholt/chargingplanner
archive=chargecalculator-linux.tar.gz
app_dir=/opt/chargingplanner
config_dir=/etc/chargingplanner
service=chargingplanner.service
unit=/etc/systemd/system/$service
marker='# Managed by the Charging Planner installer; use systemctl edit for overrides.'

fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }

usage() { printf 'Usage: sudo bash install-linux.sh [--prerelease]\n'; }

curl_https() {
  curl -q -fsSL --proto '=https' --proto-redir '=https' --connect-timeout 10 --max-time 180 --retry 2 "$@"
}

list_release_pages() {
  local page=1 response
  while :; do
    response=$(curl_https -D "$stage/releases.headers" \
      "https://api.github.com/repos/$repo/releases?per_page=100&page=$page") || return 1
    # A raw NUL cannot occur in JSON, even when the response spans multiple lines.
    printf '\0%s' "$response"
    grep -Eiq '^link:.*; rel="next"' "$stage/releases.headers" || break
    ((page += 1))
  done
}

resolve_release_tag() {
  local channel=$1 tag version='^v[0-9]+\.[0-9]+\.[0-9]+' suffix='' build='(\+[0-9A-Za-z.-]+)?$'
  if [[ $channel == prerelease ]]; then
    # Compare publication dates across all pages rather than relying on list order.
    tag=$(list_release_pages | "$node_bin" -e '
      let latest, newest = -Infinity;
      for (const page of require("node:fs").readFileSync(0, "utf8").split("\0").slice(1)) {
        const releases = JSON.parse(page);
        if (!Array.isArray(releases)) process.exit(1);
        for (const release of releases) {
          if (release.draft !== false || release.prerelease !== true) continue;
          const published = Date.parse(release.published_at);
          if (published > newest) {
            latest = release;
            newest = published;
          }
        }
      }
      if (latest) {
        if (typeof latest.tag_name !== "string" || !latest.tag_name) process.exit(1);
        console.log(latest.tag_name);
      }
    ') || fail 'Could not resolve the latest GitHub prerelease.'
    [[ -n $tag ]] || fail 'No published GitHub prerelease found.'
    suffix='(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?'
  else
    tag=$(curl_https "https://api.github.com/repos/$repo/releases/latest" | "$node_bin" -e '
      const release = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
      if (typeof release.tag_name !== "string" || release.draft || release.prerelease) process.exit(1);
      console.log(release.tag_name);
    ') || fail 'Could not resolve the latest stable GitHub release.'
  fi
  [[ $tag =~ $version$suffix$build ]] || fail "Unexpected release tag: $tag"
  printf '%s\n' "$tag"
}

# Let tests source the release resolver without running the installer.
[[ ${BASH_SOURCE[0]} == "$0" ]] || return 0
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
umask 022

channel=stable
case "$#:${1-}" in
  0:) ;;
  1:--prerelease) channel=prerelease ;;
  1:-h|1:--help) usage; exit 0 ;;
  *) usage >&2; exit 1 ;;
esac
[[ $EUID == 0 ]] || fail 'Run as root (sudo bash install-linux.sh).'
for tool in curl flock node sha256sum systemctl systemd-notify tar; do
  command -v "$tool" >/dev/null || fail "Required command not found: $tool"
done
node_bin=$(command -v node)
"$node_bin" -e 'process.exit(Number(process.versions.node.split(".")[0]) < 24 ? 1 : 0)' || fail 'Install Node.js 24 or newer system-wide.'
[[ -d /run/systemd/system ]] || fail 'This installer requires a running systemd system manager.'

mkdir -p -- "$app_dir/releases"
exec 9>"$app_dir/.install.lock"
flock -n 9 || fail 'Another installation is running.'

previous=$(readlink "$app_dir/current" || true)
if [[ -e "$app_dir/current" && ! -L "$app_dir/current" ]]; then
  fail "$app_dir/current is not a symlink; refusing to replace it."
fi
if [[ -L "$unit" || ( -e "$unit" && ! -f "$unit" ) ]]; then
  fail "$unit is not a regular file; refusing to replace it."
fi
if [[ -f "$unit" ]] && ! grep -Fxq -- "$marker" "$unit"; then
  fail "$unit was not created by this installer; refusing to overwrite it."
fi

stage=$(mktemp -d "$app_dir/.install.XXXXXXXX")
unit_tmp=
changed=false
was_active=false
attempted_enable=false
was_enabled=false
cleanup() {
  local status=$?
  trap - EXIT
  set +e
  if (( status != 0 )) && $changed; then
    printf 'Activation failed; restoring the previous service and release.\n' >&2
    systemctl stop "$service"
    if $attempted_enable && ! $was_enabled; then systemctl disable "$service"; fi
    if [[ -f "$stage/old.service" ]]; then
      replace_unit "$stage/old.service"
    else
      rm -f -- "$unit"
    fi
    if [[ -n "$previous" ]]; then
      ln -s -- "$previous" "$stage/previous"
      mv -Tf -- "$stage/previous" "$app_dir/current"
    else
      rm -f -- "$app_dir/current"
    fi
    systemctl daemon-reload
    if $was_active; then
      systemctl reset-failed "$service" || true
      systemctl start "$service"
    fi
    printf 'Check: journalctl -u %s -n 50 --no-pager\n' "$service" >&2
  fi
  if [[ -n "$unit_tmp" ]]; then rm -f -- "$unit_tmp"; fi
  rm -rf -- "$stage"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Resolve the tag once so both downloads come from the same release.
tag=$(resolve_release_tag "$channel")
printf 'Downloading Charging Planner %s…\n' "$tag"
base="https://github.com/$repo/releases/download/$tag"
curl_https "$base/$archive" -o "$stage/$archive" || fail "The latest release ($tag) does not provide a downloadable combined Linux archive."
curl_https "$base/$archive.sha256" -o "$stage/$archive.sha256" || fail "Could not download the checksum for $tag."
read -r expected _ < "$stage/$archive.sha256" || fail 'Could not read the release checksum.'
[[ $expected =~ ^[[:xdigit:]]{64}$ ]] || fail 'Invalid release checksum.'
printf '%s  %s\n' "$expected" "$stage/$archive" | sha256sum --check --status || fail 'Release checksum mismatch.'

mkdir "$stage/unpacked"
tar --extract --gzip --file "$stage/$archive" --directory "$stage/unpacked" --no-same-owner --no-same-permissions
for file in dist/index.js web/index.html package.json; do
  [[ -s "$stage/unpacked/$file" ]] || fail "Release is missing $file."
done

mkdir -p -- "$config_dir"
# Environment, keys and systemd drop-ins belong to the administrator; never replace them.
if [[ ! -e "$config_dir/env" ]]; then
  cat > "$stage/env" <<'ENV'
HOST=127.0.0.1
PORT=8080
# Enable only if a trusted reverse proxy on this host sets X-Forwarded-For.
#TRUSTED_PROXIES=loopback
ENV
  install -m 0600 "$stage/env" "$config_dir/env"
fi
if [[ ! -e "$config_dir/token-secrets" ]]; then
  "$node_bin" -e '
    const { randomBytes } = require("node:crypto");
    console.log(JSON.stringify({ current: "k1", keys: { k1: randomBytes(32).toString("base64") } }));
  ' > "$stage/token-secrets"
  install -m 0600 "$stage/token-secrets" "$config_dir/token-secrets"
fi

cat > "$stage/new.service" <<UNIT
$marker
[Unit]
Description=EV Charging Planner (web and vehicle proxy)
Wants=network-online.target
After=network-online.target

[Service]
Type=notify
NotifyAccess=all
ExecStart=$node_bin $app_dir/current/dist/index.js --with-frontend
EnvironmentFile=$config_dir/env
LoadCredential=token-secrets:$config_dir/token-secrets
Restart=on-failure
RestartSec=5
TimeoutStartSec=20
DynamicUser=yes
StateDirectory=chargingplanner
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
NoNewPrivileges=yes
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
RestrictSUIDSGID=yes
CapabilityBoundingSet=
UMask=0077

[Install]
WantedBy=multi-user.target
UNIT

# Keep the unit write atomic even if /opt and /etc use different filesystems.
replace_unit() {
  unit_tmp=$(mktemp "$unit.XXXXXXXX") &&
    install -m 0644 "$1" "$unit_tmp" &&
    mv -Tf -- "$unit_tmp" "$unit" &&
    unit_tmp=
}

# Stage the next release before replacing the symlink. Keep old releases for recovery.
release="$app_dir/releases/$tag-${stage##*.}"
mv -T -- "$stage/unpacked" "$release"
ln -s -- "$release" "$stage/next"
if [[ -f "$unit" ]]; then cp -- "$unit" "$stage/old.service"; fi
if systemctl is-active --quiet "$service"; then was_active=true; fi
if systemctl is-enabled --quiet "$service"; then was_enabled=true; fi
changed=true
replace_unit "$stage/new.service"
mv -Tf -- "$stage/next" "$app_dir/current"
systemctl daemon-reload
systemctl restart "$service"
attempted_enable=true
systemctl enable "$service"
changed=false
printf 'Charging Planner %s is installed and running (%s).\n' "$tag" "$service"
