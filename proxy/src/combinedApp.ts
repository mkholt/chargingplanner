import { accessSync, constants } from 'node:fs';
import { extname, join } from 'node:path';

import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';

import type { createApp } from '@proxy/app';
import type { AppEnv } from '@proxy/env';
import { problem } from '@proxy/problem';
import { syncShareRoutes } from '@proxy/routes/syncShares';

import { VEHICLE_API_PATH } from '../../shared/vehicleRoutes';

export const createCombinedApp = (proxy: ReturnType<typeof createApp>, webRoot: string, trustedProxies: string[] = []) => {
  accessSync(join(webRoot, 'index.html'), constants.R_OK);

  const app = new Hono<AppEnv>();
  app.route(VEHICLE_API_PATH, proxy);
  app.route('/api/sync', syncShareRoutes(trustedProxies));

  // Reserve the API namespace even when a route or method is not recognized.
  app.all('/api', (c) => problem(c, 404, 'not-found', 'Not found', { 'Cache-Control': 'no-store' }));
  app.all('/api/*', (c) => problem(c, 404, 'not-found', 'Not found', { 'Cache-Control': 'no-store' }));

  app.use('*', async (c, next) => {
    await next();
    if (c.res.ok) {
      // Revalidate HTML and service-worker files so deployments can be picked up promptly.
      c.header('Cache-Control', 'no-cache');
      c.header('X-Content-Type-Options', 'nosniff');
    }
  });
  app.use('*', serveStatic<AppEnv>({ root: webRoot }));
  const index = serveStatic<AppEnv>({ root: webRoot, path: 'index.html' });
  app.use('*', (c, next) => {
    // A missing asset should get a 404, not HTML pretending to be JS/CSS/etc.
    const path = c.req.path.replace(/\/+$/, '');
    if (path === '/assets' || path.startsWith('/assets/') || extname(path)) return next();
    return index(c, next);
  });

  return app;
};
