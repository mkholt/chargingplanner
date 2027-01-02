# Install Charging Planner on Linux

The combined release runs the web app and the Škoda API proxy in one Node.js process. It serves the app at `/` and the API at `/api/vehicle/` on the same origin. The app automatically discovers vehicle access at `/api/vehicle/capabilities`. Users only need to link their cars in **Settings → Cars**. The server does not need npm, Docker, or a separate frontend deployment.

## Install or update

On a Linux host with a running **systemd 250+** system manager, install **Node.js 24 LTS or newer** system-wide, plus `curl`, `flock` (util-linux), and the standard GNU `tar` and coreutils. A Node installation under a user's home directory won't work with the service's sandbox.

Download the installer separately from the latest stable GitHub release, review it, then run it:

```bash
curl -fL -o install-linux.sh \
  https://github.com/mkholt/chargingplanner/releases/latest/download/install-linux.sh
# Review install-linux.sh before running it as root.
sudo bash install-linux.sh
```

These assets are available starting with the first stable release that includes the combined build. By default the installer selects the latest stable release. To install or update to the most recently published GitHub prerelease instead, use a current copy of the installer (also available as a release asset on prereleases that ship this feature):

```bash
sudo bash install-linux.sh --prerelease
```

If no published prerelease exists, the command stops rather than installing a stable release. The choice applies only to that run: pass `--prerelease` again for prerelease updates, or omit it to install the latest stable release.

The installer verifies the selected archive against the release's SHA-256 checksum, and stages it under `/opt/chargingplanner/releases/`. It switches `/opt/chargingplanner/current` to the staged release, updates the managed `chargingplanner.service` unit, and starts and enables it. If the new service fails to start, the installer restores the previous release and unit (if present). Old release directories are kept for recovery; you can delete unused ones after verifying the upgrade, but keep the release pointed to by `current`.

To update, download and review the current installer and run it again. It does not overwrite `/etc/chargingplanner/env`, `/etc/chargingplanner/token-secrets`, or systemd drop-ins. Use `sudo systemctl edit chargingplanner` for overrides instead of editing the managed unit. Keep a secure backup of the token secrets: losing them invalidates existing vehicle links.

## Check the service and set up HTTPS

```bash
systemctl status chargingplanner.service
curl -fsS http://127.0.0.1:8080/api/vehicle/capabilities
sudo journalctl -u chargingplanner.service -n 50 --no-pager
```

With default settings the capabilities endpoint returns `{"providers":["skoda"]}`. See [Volvo setup](volvo-setup.md) to configure Volvo ID and the persistent session database. The service listens on `127.0.0.1:8080` by default; edit `/etc/chargingplanner/env` and restart the service to change its settings. For a public deployment, use an HTTPS reverse proxy, for example:

```caddyfile
ev.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Forward **all** paths unchanged, including `/api/vehicle/`. The combined server routes that prefix itself. If a trusted local reverse proxy sets `X-Forwarded-For`, enable `TRUSTED_PROXIES=loopback` in the env file so API rate limits use the real client IP. The installer does not configure your reverse proxy, DNS, or TLS certificates.

### Moving from the separate Škoda proxy

If upgrading from a deployment that used `/api/skoda`, re-link any cars under **Settings → Cars**. Their profiles remain; only the saved Škoda credentials are tied to the previous proxy URL. If the proxy URL is unchanged, preserve the previous `TOKEN_ISSUER` (default `skoda-proxy`) and token secrets to keep those credentials working. Before running the installer for the first time, create `/etc/chargingplanner/` and copy the existing secrets to `/etc/chargingplanner/token-secrets` with root ownership and mode `0600`. Also copy any proxy settings you still need to `/etc/chargingplanner/env`; remove any `TOKEN_SECRETS_FILE` setting if you want to use the new unit's systemd credential. Stop and disable `skoda-proxy.service` if it uses the same port. Update the HTTPS reverse proxy to forward the whole site, with no API prefix rewrite.

The original frontend and proxy ZIPs are still available for [split deployments](skoda-proxy-deployment.md).
