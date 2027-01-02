# EV Charging Planner

A React application that helps users find the cheapest time window to charge their electric vehicle based on hourly electricity prices from Danish energy suppliers.

![Desktop view](docs/screenshot-desktop.png)

![Mobile view](docs/screenshot-mobile.png)

## Features

- Calculate optimal charging windows based on real-time electricity prices
- Save and manage multiple car profiles (battery size, charging speed)
- GPS or postal code lookup for grid operator detection
- Searchable electricity supplier selection
- QR code and sync code sharing for car profiles
- PWA support for offline access

## Tech Stack

- **React 19** with TypeScript
- **Vite** for development and building
- **Fluent UI React** components
- **TanStack Query** for data fetching and caching
- **Vitest** for unit testing
- **Playwright** for E2E testing

## Install on Linux

The combined GitHub release serves the web app and Škoda proxy on a single port. The separately downloadable installer fetches the latest stable release by default (or the latest prerelease with `--prerelease`) and manages the systemd service while preserving your settings and token keys. See the [Linux installation and upgrade guide](docs/linux-deployment.md).

### Sharing between devices

The combined deployment can create an encrypted share link and a compact QR code under **Settings → Sync → Export**. The receiving device must be able to reach the same app origin over HTTPS (or localhost for testing). Shares expire after 10 minutes and are also lost if the server restarts. The server stores only ciphertext in memory. For a multi-instance deployment, use a single instance for this API or provide a shared temporary store.

For ordinary exports, the decryption key is in the link fragment: anyone with the full link can import. If you include Škoda access, the export code encrypts the whole hosted export and is **not** in the link. Send the code separately. Use a sync code if the temporary service is unavailable or either device is offline; the existing text formats still work and do not expire.

## Development

```bash
npm install      # Install dependencies
npm run dev      # Start development server
npm run build    # Build for production (runs tests first)
npm run test     # Run unit tests
npm run test:e2e # Run E2E tests
npm run lint     # Run ESLint
```

## API

Price data is fetched from [stromligning.dk](https://stromligning.dk).

```bash
npm run codegen:api  # Regenerate API types from swagger
```

## Vehicle proxy (optional)

The app automatically enables vehicle connections when it detects a proxy on its own origin. There is no proxy URL to enter. Run the combined Linux release or self-host the proxy separately behind the app’s reverse proxy. Without a proxy, the planner still works with manually configured cars.

The proxy supports read-only Škoda access and optional [Volvo ID integration](docs/volvo-setup.md). It only forwards the vehicle reads the planner needs.

```bash
npm run proxy:dev     # Run the proxy locally with reload
npm run proxy:test    # Run the proxy tests (also part of npm run test)
npm run proxy:build   # Bundle to proxy/dist/index.js for deployment
npm run proxy:secret  # Generate a token secrets file
```

See [docs/skoda-proxy-spec.md](docs/skoda-proxy-spec.md) for the design and [docs/skoda-proxy-deployment.md](docs/skoda-proxy-deployment.md) for systemd, Apache, nginx, Caddy and Docker setup.

## License

MIT
