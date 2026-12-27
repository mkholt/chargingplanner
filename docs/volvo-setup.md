# Connect Volvo to Charging Planner

Volvo is optional and read-only. It uses [Connected Vehicle v2](https://developer.volvocars.com/apis/connected-vehicle/v2/overview/) to list cars and [Energy API v2](https://developer.volvocars.com/apis/energy/v2/overview/) to read the battery percentage, charge target, and plug-in status. What Volvo reports varies by car. The planner does not send vehicle commands.

## Set up the deployment

1. Create an application in the Volvo Cars Developer Portal using the [new Volvo ID authorization service](https://developer.volvocars.com/apis/docs/authorisation/). Get its OAuth client ID, client secret, and VCC API key. Use Volvo’s developer testing or demo options before making the app available to other owners. Check Volvo’s application publishing and API terms for your intended use.
2. Register the exact callback for your public app origin, including any port: `https://charging.example.com/api/vehicle/v1/volvo/callback`. Use HTTPS in production. The planner requests only `openid`, `conve:vehicle_relation`, and `energy:state:read`.
3. Set these values **on the proxy process**, never in `VITE_*`, browser settings, or a checked-in file. For the bundled Linux service use `/etc/chargingplanner/env` and run `sudo systemctl restart chargingplanner`:

   ```sh
   VOLVO_CLIENT_ID=...
   VOLVO_CLIENT_SECRET=...
   VOLVO_API_KEY=...
   VOLVO_REDIRECT_URI=https://charging.example.com/api/vehicle/v1/volvo/callback
   ```

   The bundled service uses `chargingplanner.sqlite` in its systemd state directory. Volvo sessions are stored in the `auth_sessions` table. For a standalone proxy or a container, set `APP_STATE_DB` to an absolute file path in a private, writable, persistent directory **outside the web root**. The proxy uses one process and local storage; it does not coordinate refreshes across replicas. Keep the database and token secrets on upgrades. Losing either requires owners to sign in again.
4. Keep the existing same-origin `/api/vehicle/` mount for all requests, including the callback. Forward the callback query unchanged to the app, but do not record it in reverse-proxy access logs: it temporarily contains an OAuth authorization code. Forward Cookie and Set-Cookie headers normally. For split hosting, strip `/api/vehicle` when forwarding to the standalone proxy, just as for Škoda.
5. Check that `/api/vehicle/capabilities` now lists `volvo`. Without Volvo settings, only the existing providers are advertised. Incomplete settings are a startup configuration error.

## Experimental preview

On a shared environment, set `VOLVO_PREVIEW=true` **on the proxy** alongside the Volvo credentials and restart it. Volvo won’t appear in Settings or Cars by default.

Send testers `https://charging.example.com/?preview=volvo`. Opening the link enables Volvo in that browser, including after the Volvo sign-in redirect. Open `/?preview=off` to hide it again. There’s no invite code: the preview only controls what the app shows, and testers still need to sign in with their own Volvo ID.

Unset `VOLVO_PREVIEW` to show Volvo to everyone, or remove the Volvo configuration to disable the integration altogether.

## Connect a car

1. In **Settings → App → Vehicle Connections**, choose **Sign in with Volvo ID**. The browser goes to Volvo to sign in and grant read access.
2. When you return, open **Settings → Cars** and choose **Add Volvo car**, or edit an existing profile and choose **Link Volvo**. Pick the VIN from the list. Verify the profile’s usable battery capacity and charging power; these are entered as planner settings.
3. Open that car in the planner. The first fresh reading can prefill the plan. Later readings do not override manual edits; choose **Use Volvo values in plan** to apply them.

The local car profile only saves the chosen VIN and profile settings; no Volvo VIN or access is included in sync exports. The browser session cookie is opaque and HTTP-only. OAuth credentials and tokens stay on the proxy, with tokens encrypted in the application database. **Disconnect Volvo account** removes this browser’s session from the proxy; it leaves local car profiles intact. To withdraw the app’s grant at Volvo, revoke it through Volvo.

There is no scheduled polling. The proxy caches vehicle lists for five minutes and energy readings for two minutes, combines concurrent reads for the same session, and honors Volvo’s `Retry-After`. If throttled, the planner may show a recent cached reading with its timestamp instead of silently applying it. Owners sign in individually, but deployment operators should still budget for the app’s API quota.
