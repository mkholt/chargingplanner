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

The combined GitHub release serves the web app and Škoda proxy on a single port. The separately downloadable installer fetches the latest stable release and manages the systemd service while preserving your settings and token keys. See the [Linux installation and upgrade guide](docs/linux-deployment.md).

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

The proxy currently supports read-only Škoda access. It hands out encrypted tokens, each locked to one VIN, and forwards only the vehicle reads the app needs.

```bash
npm run proxy:dev     # Run the proxy locally with reload
npm run proxy:test    # Run the proxy tests (also part of npm run test)
npm run proxy:build   # Bundle to proxy/dist/index.js for deployment
npm run proxy:secret  # Generate a token secrets file
```

See [docs/skoda-proxy-spec.md](docs/skoda-proxy-spec.md) for the design and [docs/skoda-proxy-deployment.md](docs/skoda-proxy-deployment.md) for systemd, Apache, nginx, Caddy and Docker setup.

## License

MIT
