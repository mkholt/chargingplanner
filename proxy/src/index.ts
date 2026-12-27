import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { serve } from '@hono/node-server';

import { createApp } from '@proxy/app';
import { createCombinedApp } from '@proxy/combinedApp';
import { ConfigError, loadConfig, type ProxyConfig } from '@proxy/config';
import { createLogger } from '@proxy/logger';

const REQUEST_TIMEOUT_MS = 30_000;
const SHUTDOWN_GRACE_MS = 10_000;

let config: ProxyConfig;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`skoda-proxy: ${error.message}`);
    process.exit(1);
  }
  throw error;
}

const logger = createLogger(config.logLevel);
const proxy = createApp({ config, logger });
const combined = process.argv.includes('--with-frontend');
const app = combined
  ? createCombinedApp(proxy, fileURLToPath(new URL('../web/', import.meta.url)), config.trustedProxies)
  : proxy;

const server = serve(
  {
    fetch: app.fetch,
    hostname: config.host,
    port: config.port,
    serverOptions: { requestTimeout: REQUEST_TIMEOUT_MS },
  },
  (info) => {
    logger.info({ address: info.address, port: info.port }, combined ? 'chargingplanner listening' : 'skoda-proxy listening');
    if (combined && process.env.NOTIFY_SOCKET) {
      // The installer waits for Type=notify startup, including configuration and a successful bind.
      execFile('/usr/bin/systemd-notify', ['--ready'], (error) => {
        if (!error) return;
        logger.error({ err: error }, 'could not notify systemd of readiness');
        server.close(() => process.exit(1));
      });
    }
  }
);

const shutdown = (signal: NodeJS.Signals) => {
  logger.info({ signal }, 'shutting down');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
